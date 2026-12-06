import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spaceLaunchProfile } from '../client/expedition-orbit.ts';
import { profileForToken } from '../server/accounts.ts';
import { Expedition } from '../server/expedition.ts';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import { PLAYER_HEIGHT, PLAYER_RADIUS } from '../shared/catalog.ts';
import {
  EXPEDITION_BOARDING,
  EXPEDITION_CAPACITY,
  EXPEDITION_DEPARTURE_MS,
  EXPEDITION_DIVE_MS,
  EXPEDITION_HATCH,
  EXPEDITION_HULL_CLEARANCE,
  EXPEDITION_PILOT,
  EXPEDITION_RETURN_MS,
  EXPEDITION_SEATS,
  EXPEDITION_SPACE_BODIES,
  EXPEDITION_SURFACE_MS,
  EXPEDITION_TRAVEL,
  expeditionDiveMinimum,
  expeditionSeafloor,
  expeditionSpacePathClear,
  type ExpeditionClientMessage,
} from '../shared/expedition.ts';
import { BLOCKS } from '../shared/map.ts';
import { overlaps } from '../shared/movement.ts';
import { applyDelta, makeDelta } from '../shared/replication.ts';
import type { Player, Vec3 } from '../shared/types.ts';

function fixture() {
  let now = 120_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const admin = game.join('Permanent pilot');
  profileForToken(game, admin.token)!.account = {
    username: 'permanent_pilot',
    passwordHash: 'scrypt$32768$8$3$' + 'a'.repeat(32) + '$' + 'b'.repeat(64),
  };
  game.options.adminProfileId = admin.player.id;
  const view = () => game.snapshot().expedition!;
  const move = (p: Player, point: Vec3) => Object.assign(p, point, { grounded: true });
  const step = (ms: number) => {
    now += ms;
    game.step(ms / 1000);
  };
  const send = (p: Player, message: ExpeditionClientMessage) => {
    now += 100;
    game.handle(p.id, message);
  };
  const control = (p: Player, action: 'board' | 'open-console' | 'sit-pilot' | 'dive' | 'leave' | 'return' | 'home') =>
    send(p, { type: 'expedition', action });
  return { game, admin, view, move, step, send, control };
}

test('the orbital launch seals the dome, spools the boosters, climbs, then passes the planets', () => {
  assert.equal(spaceLaunchProfile(0).shield, 0);
  assert.ok(spaceLaunchProfile(0.14).shield > 0);
  assert.equal(spaceLaunchProfile(0.14).boosters, 0);
  const ignition = spaceLaunchProfile(0.29);
  assert.equal(ignition.shield, 1);
  assert.ok(ignition.boosters > 0);
  assert.equal(ignition.ascent, 0);

  const climb = spaceLaunchProfile(0.51);
  assert.ok(climb.ascent > 0 && climb.wind > 0);
  assert.equal(climb.flyby, 0);

  const flight = spaceLaunchProfile(0.78);
  assert.equal(flight.ascent, 1);
  assert.equal(flight.wind, 0);
  assert.ok(flight.flyby > 0);
  assert.equal(flight.handoff, 0);
  assert.equal(spaceLaunchProfile(1).handoff, 1);
});

test('the standing console runs the sea trip and releases the admin in place before boarding the submarine', () => {
  const { game, admin, view, move, step, send, control } = fixture();
  const pilot = admin.player;
  const guest = game.join('Guest pilot').player;
  guest.admin = true;
  move(guest, EXPEDITION_PILOT);
  control(guest, 'open-console');
  assert.equal(view().controller, null);
  send(guest, { type: 'expedition', action: 'launch', destination: 'sea' });
  move(pilot, { ...EXPEDITION_PILOT, y: 6 });
  control(pilot, 'open-console');
  assert.equal(view().controller, null);
  move(pilot, EXPEDITION_PILOT);
  control(pilot, 'open-console');
  assert.equal(view().controller, pilot.id);

  const before = structuredClone(game.snapshot());
  send(pilot, { type: 'expedition', action: 'launch', destination: 'sea' });
  assert.equal(view().phase, 'departing');
  assert.equal(view().mode, 'home');
  step(EXPEDITION_DEPARTURE_MS.sea);
  assert.equal(view().phase, 'sea-docked');
  assert.equal(view().mode, 'sea');
  assert.equal(view().controller, pilot.id);
  assert.deepEqual(applyDelta(before, makeDelta(before, game.snapshot())).expedition, view());

  control(pilot, 'dive');
  assert.equal(view().phase, 'sea-docked');
  control(pilot, 'leave');
  assert.equal(view().controller, null);
  assert.deepEqual({ x: pilot.x, y: pilot.y, z: pilot.z }, EXPEDITION_PILOT);
  assert.ok(BLOCKS.every((box) => !overlaps(pilot, box, PLAYER_HEIGHT, PLAYER_RADIUS)));
  move(pilot, EXPEDITION_HATCH);
  control(pilot, 'open-console');
  assert.equal(view().crew.length, 0);
  control(pilot, 'sit-pilot');
  assert.deepEqual(view().crew, [{ id: pilot.id, seat: 0 }]);
  move(guest, EXPEDITION_HATCH);
  control(guest, 'board');
  control(guest, 'dive');
  assert.equal(view().phase, 'sea-docked');
  control(pilot, 'dive');
  assert.equal(view().phase, 'submerging');
  step(EXPEDITION_DIVE_MS);
  assert.equal(view().phase, 'exploring');
  assert.equal(view().vessel.y, EXPEDITION_TRAVEL.sea.y);
  send(pilot, { type: 'expedition', action: 'steer', forward: 1, turn: 0, vertical: -1 });
  step(100);
  assert.ok(view().vessel.z > 0);
  assert.ok(view().vessel.y < EXPEDITION_TRAVEL.sea.y);
  assert.deepEqual({ x: guest.x, y: guest.y, z: guest.z }, EXPEDITION_HATCH);
  control(guest, 'leave');
  assert.equal(view().crew.length, 2);

  for (let tick = 0; tick < 37; tick++) {
    send(pilot, { type: 'expedition', action: 'steer', forward: 0, turn: 0, vertical: -1 });
    step(100);
  }
  const shelf = view().vessel;
  assert.equal(shelf.y, expeditionDiveMinimum(shelf.x, shelf.z));
  assert.ok(shelf.y > expeditionSeafloor(shelf.x, shelf.z) + 6);
  assert.equal(shelf.verticalSpeed, 0);

  control(pilot, 'return');
  assert.equal(view().phase, 'surfacing');
  step(EXPEDITION_SURFACE_MS);
  assert.equal(view().phase, 'sea-docked');
  assert.equal(view().mode, 'sea');
  assert.deepEqual(view().crew, []);
  assert.ok(BLOCKS.every((box) => !overlaps(pilot, box, PLAYER_HEIGHT, PLAYER_RADIUS)));
  assert.ok(BLOCKS.every((box) => !overlaps(guest, box, PLAYER_HEIGHT, PLAYER_RADIUS)));
  move(pilot, EXPEDITION_PILOT);
  control(pilot, 'open-console');
  control(pilot, 'home');
  assert.equal(view().phase, 'returning');
  assert.equal(view().crew.length, 0);
  assert.ok(BLOCKS.every((box) => !overlaps(guest, box, PLAYER_HEIGHT, PLAYER_RADIUS)));
  step(EXPEDITION_RETURN_MS);
  assert.equal(view().phase, 'docked');
  assert.equal(view().mode, 'home');
  assert.equal(view().controller, pilot.id);
});

test('the submarine has 50 unique seats and pilot disconnect surfaces it without stranding passengers', () => {
  const { game, admin, view, move, step, send, control } = fixture();
  const pilot = admin.player;
  move(pilot, EXPEDITION_PILOT);
  control(pilot, 'open-console');
  send(pilot, { type: 'expedition', action: 'launch', destination: 'sea' });
  step(EXPEDITION_DEPARTURE_MS.sea);
  control(pilot, 'leave');
  move(pilot, EXPEDITION_HATCH);
  control(pilot, 'sit-pilot');
  const passengers = Array.from(
    { length: EXPEDITION_CAPACITY },
    (_, i) => game.join(`Passenger ${i}`).player,
  );
  for (const passenger of passengers) {
    move(passenger, EXPEDITION_HATCH);
    control(passenger, 'board');
  }
  assert.equal(new Set(EXPEDITION_SEATS.map((seat) => JSON.stringify(seat))).size, EXPEDITION_CAPACITY);
  assert.deepEqual(
    view().crew.map(({ seat }) => seat),
    Array.from({ length: EXPEDITION_CAPACITY }, (_, i) => i),
  );
  assert.equal(
    view().crew.some(({ id }) => id === passengers.at(-1)?.id),
    false,
  );
  control(pilot, 'dive');
  step(EXPEDITION_DIVE_MS);
  const world = parseWorld(serializeWorld(game.exportWorld()));
  assert.equal(world.profiles.find(({ id }) => id === pilot.id)?.character?.z, EXPEDITION_HATCH.z);
  game.disconnect(pilot.id);
  assert.equal(view().phase, 'surfacing');
  step(EXPEDITION_SURFACE_MS);
  assert.equal(view().phase, 'sea-docked');
  assert.deepEqual(view().crew, []);
  assert.ok(Math.hypot(passengers[0].x - passengers[1].x, passengers[0].z - passengers[1].z) >= 0.85);
  assert.equal(
    view().crew.some(({ id }) => id === passengers[0].id),
    false,
  );
  assert.equal(
    view().crew.some(({ id }) => id === passengers[1].id),
    false,
  );
});

test('space travel cannot enter planet hull bounds and returns safely to the local district', () => {
  const { game, admin, view, move, step, send, control } = fixture();
  const pilot = admin.player;
  const passenger = game.join('Astronaut').player;
  move(passenger, EXPEDITION_BOARDING);
  control(passenger, 'board');
  move(pilot, EXPEDITION_PILOT);
  control(pilot, 'open-console');
  send(pilot, { type: 'expedition', action: 'launch', destination: 'space' });
  step(EXPEDITION_DEPARTURE_MS.space);
  assert.equal(view().phase, 'exploring');
  assert.equal(view().mode, 'space');
  assert.equal(view().crew.length, 2);

  const steer = (p: Player, forward: number, vertical: number) => {
    send(p, { type: 'expedition', action: 'steer', forward, turn: 0, vertical });
    step(100);
  };
  steer(passenger, 1, -1);
  assert.equal(view().vessel.z, 0);
  assert.equal(view().vessel.y, EXPEDITION_TRAVEL.space.y);
  for (let i = 0; i < 38; i++) steer(pilot, 0, -1);
  for (let i = 0; i < 60; i++) steer(pilot, 1, 0);
  const earth = EXPEDITION_SPACE_BODIES.find(({ id }) => id === 'earth')!;
  const { vessel } = view();
  assert.ok(vessel.z > 100 && vessel.z < earth.z);
  assert.ok(
    Math.hypot(vessel.x - earth.x, vessel.y - earth.y, vessel.z - earth.z) >=
      earth.radius + EXPEDITION_HULL_CLEARANCE,
  );
  assert.equal(vessel.speed, 0);
  for (const body of EXPEDITION_SPACE_BODIES) {
    const offset = body.radius + 10;
    assert.equal(
      expeditionSpacePathClear({ ...body, x: body.x - offset }, { ...body, x: body.x + offset }),
      false,
    );
  }
  control(pilot, 'return');
  step(EXPEDITION_RETURN_MS);
  assert.equal(view().mode, 'home');
  assert.equal(view().phase, 'docked');
  assert.deepEqual(view().crew, []);
  assert.ok(Math.hypot(pilot.x - passenger.x, pilot.z - passenger.z) >= 0.85);
  assert.ok(BLOCKS.every((box) => !overlaps(passenger, box, PLAYER_HEIGHT, PLAYER_RADIUS)));
  assert.equal(game.snapshot().players.find(({ id }) => id === passenger.id)?.y, 0.08);
});

test('a blocked return exit retains safe seats for explicit disembarkation after clearing', () => {
  const { game, admin, move } = fixture();
  const pilot = admin.player;
  const passenger = game.join('Return passenger').player;
  let now = 1000;
  const arena = new Expedition(now);
  const command = (player: Player, message: ExpeditionClientMessage) =>
    arena.handle(player, message, player.id === pilot.id, now, BLOCKS, game.players);
  move(pilot, EXPEDITION_PILOT);
  move(passenger, EXPEDITION_BOARDING);
  command(pilot, { type: 'expedition', action: 'sit-pilot' });
  command(passenger, { type: 'expedition', action: 'board' });
  command(pilot, { type: 'expedition', action: 'launch', destination: 'space' });
  now += EXPEDITION_DEPARTURE_MS.space;
  arena.step(1 / 30, now, BLOCKS, game.players);
  command(pilot, { type: 'expedition', action: 'return' });
  const blocked = [...BLOCKS, { x: 5.45, y: 1.5, z: 3.55, w: 30, h: 3, d: 30 }];
  now += EXPEDITION_RETURN_MS;
  arena.step(1 / 30, now, blocked, game.players);
  assert.equal(arena.view().phase, 'docked');
  assert.equal(arena.view().crew.length, 2);
  assert.deepEqual(arena.safePosition(passenger.id), EXPEDITION_BOARDING);
  assert.match(
    arena.handle(passenger, { type: 'expedition', action: 'leave' }, false, now, blocked, game.players) ?? '',
    /blocked/,
  );
  assert.equal(command(passenger, { type: 'expedition', action: 'leave' }), undefined);
  assert.equal(arena.aboard(passenger.id), false);
  assert.ok(BLOCKS.every((box) => !overlaps(passenger, box, PLAYER_HEIGHT, PLAYER_RADIUS)));
});
