import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isRoadArrow, movementAxes } from '../client/movement-keys.ts';
import { driveVehicle, type RoadVehicle } from '../shared/road-vehicle.ts';

test('driving aliases combine once, cancel opposites and leave walking and menus their arrows', () => {
  const keys = new Set(['ArrowUp', 'ArrowLeft']);
  assert.deepEqual(movementAxes(keys, false), { forward: 0, right: 0 });
  assert.deepEqual(movementAxes(keys, true), { forward: 1, right: -1 });
  keys.add('KeyW'); keys.add('KeyA');
  assert.deepEqual(movementAxes(keys, true), { forward: 1, right: -1 });
  keys.add('ArrowRight'); keys.add('KeyS');
  assert.deepEqual(movementAxes(keys, true), { forward: 0, right: 0 });
  assert.ok(['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].every(isRoadArrow));
  assert.equal(isRoadArrow('Enter'), false);
});

test('a car, bicycle and scooter accelerate, steer both ways, brake and reverse from arrow inputs', () => {
  for (const kind of ['car', 'bike', 'scooter'] as const) {
    const vehicle: RoadVehicle = { car: kind, kind, lights: true, heading: 0, speed: 0 };
    const p = { x: 0, y: 0, z: 25, vy: 0, grounded: true };
    const drive = (codes: string[], ticks: number) => {
      const keys = new Set(codes);
      for (let i = 0; i < ticks; i++) driveVehicle(p, vehicle, { ...movementAxes(keys, true), jump: keys.has('Space') }, 1 / 30, []);
    };
    drive(['ArrowUp'], 18);
    assert.ok(vehicle.speed > 0 && p.z > 25, kind);
    drive(['ArrowUp', 'ArrowRight'], 7);
    const right = vehicle.heading;
    assert.ok(right < 0, kind);
    const rightLock = vehicle.steer!;
    drive(['ArrowUp', 'ArrowLeft'], 1);
    assert.ok(vehicle.steer! > rightLock && vehicle.heading < right, kind + ' unwinds before turning left');
    drive(['ArrowUp', 'ArrowLeft'], 21);
    assert.ok(vehicle.steer! > 0, kind);
    assert.ok(vehicle.heading > right, kind);
    drive(['Space'], 30);
    assert.equal(vehicle.speed, 0, kind);
    drive(['ArrowDown'], 18);
    assert.ok(vehicle.speed < 0, kind);
  }
});
