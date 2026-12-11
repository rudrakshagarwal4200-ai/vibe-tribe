import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShowcaseShuttle } from '../server/showcase-shuttle.ts';
import { Game } from '../server/game.ts';
import { SHOWCASE_STOPS } from '../shared/showcase.ts';
import { SHUTTLE_SPEED } from '../shared/shuttle.ts';
import {
  LIFT_ALIGHT_MS,
  LIFT_BOARD_MS,
  LIFT_SEATS,
  LIFT_TRAVEL_MS,
  legProgress,
  liftSeat,
  privateLeg,
  sampleLeg,
} from '../shared/shuttle-flight.ts';

test('the private route eases to and from rest without exceeding its speed cap', () => {
  const from = { x: 2, y: 4, z: -1 };
  for (const distance of [0.13, 4, 94]) {
    const to = { ...from, z: from.z + distance };
    const leg = privateLeg(from, to, 390, SHUTTLE_SPEED);
    const pos = { ...from };
    assert.deepEqual(sampleLeg(leg, -300, pos), from);
    assert.deepEqual(sampleLeg(leg, leg.start + leg.duration + 1, pos), to);
    const nearEnd = Math.min(1, leg.ramp / 256);
    assert.ok(legProgress(leg, leg.start + nearEnd) < (nearEnd / leg.duration) * 0.001);
    assert.ok(1 - legProgress(leg, leg.start + leg.duration - nearEnd) < (nearEnd / leg.duration) * 0.001);
    let previous = 0;
    for (let i = 1; i <= 1000; i++) {
      const p = legProgress(leg, leg.start + (i * leg.duration) / 1000);
      assert.ok(p >= previous && ((p - previous) * distance) / (leg.duration / 1e6) <= SHUTTLE_SPEED + 1e-6);
      previous = p;
    }
  }
});

test('eight stable passenger places follow the same sub-tick height and leave onto the north apron', () => {
  const shuttle = new ShowcaseShuttle(),
    game = new Game({ vibeTribe: true });
  const passengers = Array.from({ length: LIFT_SEATS + 1 }, (_, i) => game.join('Visitor ' + i).player);
  const start = 100_000;
  for (const p of passengers) Object.assign(p, SHOWCASE_STOPS[0], { grounded: true });
  for (const p of passengers.slice(0, LIFT_SEATS)) assert.equal(shuttle.use(p, start), undefined);
  assert.match(shuttle.use(passengers[LIFT_SEATS], start) ?? '', /full/);
  const assigned = shuttle.state().seats!;
  assert.equal(new Set(assigned).size, LIFT_SEATS);
  shuttle.riders.delete(passengers[2].id); // Disconnection does not reshuffle the cabin.
  assert.equal(shuttle.use(passengers[LIFT_SEATS], start + 300), undefined);
  const boarding = shuttle.state();
  assert.equal(boarding.seats!.at(-1), assigned[2]);
  const leg = boarding.leg!;
  const pos = { x: 0, y: 0, z: 0 };
  const carried = new Set<string>();
  for (let i = 0; i < 160; i++) {
    const now = start + LIFT_BOARD_MS + i * 44.37;
    shuttle.step(now, carried);
    const view = shuttle.state(),
      sample = sampleLeg(leg, now, pos);
    assert.equal(view.y, sample.y);
    assert.equal(view.x, SHOWCASE_STOPS[0].x);
    assert.equal(view.z, SHOWCASE_STOPS[0].z);
    assert.equal(passengers[0].y, sample.y);
  }
  assert.deepEqual(shuttle.safePosition(), { x: 10, y: 0, z: 54.6 });
  const touchdown = start + LIFT_BOARD_MS + LIFT_TRAVEL_MS;
  shuttle.step(touchdown + LIFT_ALIGHT_MS / 2, carried);
  assert.deepEqual(liftSeat(SHOWCASE_STOPS[1], 0, 0.5, pos), {
    x: passengers[0].x,
    y: passengers[0].y,
    z: passengers[0].z,
  });
  shuttle.step(touchdown + LIFT_ALIGHT_MS, carried);
  assert.equal(shuttle.state().phase, 'ready');
  assert.equal(shuttle.state().leg, undefined);
  assert.ok(passengers[0].z <= 54.6 && passengers[0].y === 72 && passengers[0].grounded);
  assert.equal(shuttle.riders.size, 0);
  assert.deepEqual(shuttle.safePosition(), { x: 10, y: 72, z: 54.6 });
});
