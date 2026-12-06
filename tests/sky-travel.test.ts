import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { ShuttleFleet } from '../server/shuttle.ts';
import { BLOCKS, HOUSES, insideBuilding } from '../shared/map.ts';
import { idleInput } from '../shared/movement.ts';
import { applyDelta, makeDelta } from '../shared/replication.ts';
import { driveVehicle, vehicleFits } from '../shared/road-vehicle.ts';
import { worldDeckContains } from '../shared/sky-district.ts';
import { findLanding, SHUTTLE_SPEED, SHUTTLE_STOPS, shuttleHome } from '../shared/shuttle.ts';
import { SHOWCASE_SHUTTLE } from '../shared/showcase.ts';

test('purchased shuttle travels continuously and lands its real rider outside', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const { player } = game.join('Passenger');
  const { player: bystander } = game.join('Bystander');
  const fleet = new ShuttleFleet();
  const house = HOUSES[0].id;
  assert.match(fleet.handle(player, { type: 'shuttle', action: 'call' }, BLOCKS) ?? '', /Buy a launch pad/);
  fleet.sync([{ house, owner: player.id }]);
  assert.equal(fleet.views()[0].y, shuttleHome(house)?.hover.y);
  const pickup = { x: -112, y: 0, z: 22 };
  Object.assign(player, pickup, { grounded: false });
  assert.match(fleet.handle(player, { type: 'shuttle', action: 'call' }, BLOCKS) ?? '', /Step outside/);
  player.grounded = true;
  assert.equal(fleet.handle(player, { type: 'shuttle', action: 'call' }, BLOCKS), undefined);
  assert.match(fleet.handle(player, { type: 'shuttle', action: 'board' }, BLOCKS) ?? '', /Walk onto/);
  const tick = () => {
    now += 1000 / 30;
    fleet.step(1 / 30, now, BLOCKS);
  };
  for (let i = 0; i < 6500 && fleet.views()[0].phase === 'calling'; i++) tick();
  assert.equal(fleet.views()[0].phase, 'ready');
  assert.equal(player.y, 0);
  assert.match(
    fleet.handle(bystander, { type: 'shuttle', action: 'board' }, BLOCKS) ?? '',
    /Buy a launch pad/,
  );
  const parked = fleet.views()[0];
  Object.assign(player, { x: parked.x + 0.67, y: parked.y, z: parked.z });
  const start = { x: player.x, y: player.y, z: player.z };
  assert.equal(fleet.handle(player, { type: 'shuttle', action: 'board' }, BLOCKS), undefined);
  assert.deepEqual({ x: player.x, y: player.y, z: player.z }, start);
  assert.match(
    fleet.handle(player, { type: 'shuttle', action: 'choose', destination: 'xyz' }, BLOCKS) ?? '',
    /listed destination/,
  );
  assert.equal(
    fleet.handle(player, { type: 'shuttle', action: 'choose', destination: 'island:garden' }, BLOCKS),
    undefined,
  );
  let airborne = false;
  for (let i = 0; i < 6500 && fleet.aboard(player.id); i++) {
    const [x, y, z] = [player.x, player.y, player.z];
    assert.deepEqual(fleet.safePosition(player.id), start);
    tick();
    assert.ok(Math.hypot(player.x - x, player.y - y, player.z - z) <= SHUTTLE_SPEED / 30 + 1e-7);
    airborne ||= player.y > 30;
  }
  assert.ok(airborne);
  assert.equal(fleet.aboard(player.id), false);
  assert.equal(player.grounded, true);
  assert.ok(player.x > 200 && worldDeckContains(player.x, player.z));
  assert.equal(insideBuilding(player), false);
});

test('every listed house, landmark and island has a clear outdoor landing', () => {
  for (const stop of SHUTTLE_STOPS) {
    const landing = findLanding(stop.anchor, BLOCKS, 36);
    assert.ok(landing, stop.name);
    assert.equal(insideBuilding(landing), false);
  }
});

test('public replication separates installed pads from usable shuttles and saves the departure while airborne', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const { player, token } = game.join('Resident');
  const house = HOUSES[0].id;
  game.doors.find((door) => door.id === house)!.owner = player.id;
  game.economy.export().residents.push({
    id: player.id,
    revision: 0,
    products: ['launch-pad'],
    padHouse: house,
    loan: null,
  });
  const tick = () => {
    now += 1000 / 30;
    game.step(1 / 30);
  };
  tick();
  assert.deepEqual(game.snapshot().launchPads, [{ house, owner: player.id }]);
  assert.deepEqual(game.snapshot().shuttles?.filter(({ house }) => house !== SHOWCASE_SHUTTLE), []);

  game.economy.export().residents[0].products.push('shuttle');
  Object.assign(player, { x: -112, y: 0, z: 22, grounded: true });
  const phase = () => game.snapshot().shuttles?.[0]?.phase;
  const action = (action: 'call' | 'board') => {
    now += 100;
    game.handle(player.id, { type: 'shuttle', action });
  };
  action('call');
  for (let i = 0; i < 6500 && phase() === 'calling'; i++) tick();
  assert.equal(phase(), 'ready');
  const ready = game.snapshot().shuttles![0];
  Object.assign(player, { x: ready.x, y: 0, z: ready.z, grounded: true });
  action('board');
  assert.equal(phase(), 'boarded');
  const baseline = structuredClone(game.snapshot());
  now += 100;
  game.handle(player.id, { type: 'shuttle', action: 'choose', destination: 'island:garden' });
  for (let i = 0; i < 60; i++) tick();
  assert.equal(phase(), 'flying');
  const broadcast = applyDelta(baseline, makeDelta(baseline, game.snapshot()));
  assert.equal(broadcast.shuttles?.[0]?.phase, 'flying');
  assert.ok(broadcast.players.some((resident) => resident.id === player.id && resident.y > 8));
  const profile = game.exportWorld().profiles.find((entry) => entry.id === player.id)?.character;
  assert.deepEqual({ x: profile?.x, y: profile?.y, z: profile?.z }, { x: ready.x, y: 0, z: ready.z });
  game.disconnect(player.id);
  const returning = game.join('Resident', token).player;
  assert.equal(returning.id, player.id);
  assert.deepEqual({ x: returning.x, y: returning.y, z: returning.z }, { x: ready.x, y: 0, z: ready.z });
});

test('crafted car ownership gates driving and lights and allows exit after braking', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const { player } = game.join('Driver');
  const vehicle = () => player.vehicle;
  const car = { id: 'test-runabout', name: 'Runabout' };
  Object.assign(player, { x: -113, y: 0, z: 23, yaw: 0, grounded: true });
  const action = (action: string, target?: string) => {
    now += 100;
    game.handle(player.id, { type: 'action', action, target });
  };
  action('vehicle-summon', car.id);
  assert.equal(vehicle(), undefined);
  const inventory = {
    resident: player.id,
    parts: { chassis: 0, engine: 0, transmission: 0, wheels: 0 },
    cars: [car],
  };
  game.studio.export().inventory.push(inventory);
  action('vehicle-summon', car.id);
  assert.equal(vehicle()?.car, car.id);
  action('vehicle-lights');
  assert.equal(vehicle()?.lights, false);
  for (let seq = 1; seq <= 10; seq++) {
    now += 34;
    game.handle(player.id, { type: 'input', input: { ...idleInput(), seq, forward: 1 } });
    game.step();
  }
  assert.ok(player.z < 23 && vehicle()!.speed > 0.8);
  action('vehicle-exit');
  assert.equal(vehicle()?.car, car.id);
  for (let seq = 11; seq <= 30; seq++) {
    now += 34;
    game.handle(player.id, { type: 'input', input: { ...idleInput(), seq, jump: true } });
    game.step();
  }
  action('vehicle-exit');
  assert.equal(vehicle(), null);
  action('vehicle-summon', car.id);
  assert.equal(vehicle()?.car, car.id);
  inventory.cars.length = 0;
  game.step();
  assert.equal(vehicle(), null);
});

test('vehicle acceleration is capped and its footprint cannot cross walls or the deck edge', () => {
  const car = { car: 'test', heading: Math.PI / 2, speed: 0, lights: true };
  const position = { x: 0, y: 0, z: 0, grounded: true, vx: 0, vy: 0, vz: 0 };
  const wall = { x: 30, y: 1, z: 0, w: 1, h: 2, d: 5 };
  for (let i = 0; i < 240; i++) {
    driveVehicle(position, car, { forward: 1, right: 0, jump: false }, 1 / 30, [wall]);
    assert.ok(car.speed <= 14);
  }
  assert.ok(position.x > 26 && position.x < 29);
  assert.equal(car.speed, 0);
  assert.equal(vehicleFits(134, 12, Math.PI / 2, []), false);
});
