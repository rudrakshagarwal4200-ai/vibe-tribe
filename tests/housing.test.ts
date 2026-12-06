import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import { BLOCKS, FOUNTAIN, HOUSES } from '../shared/map.ts';
import { idleInput, movePlayer } from '../shared/movement.ts';

test('housing claims require proximity, belong to one resident, and restore offline owner names', () => {
  let time = 100_000;
  const game = new Game({ vibeTribe: true, now: () => time });
  const a = game.join('Avery').player;
  const b = game.join('Bailey').player;
  const house = HOUSES[0];
  const second = HOUSES[1];
  let checkpoint = '';
  const claim = (id: string, target: string) => {
    time += 100;
    game.handle(id, { type: 'action', action: 'claim-house', target });
  };
  const owner = (id: string) => game.snapshot().doors.find((d) => d.id === id)?.owner;
  game.onHouseClaim = () => {
    checkpoint = serializeWorld(game.exportWorld());
  };
  claim(a.id, house.id);
  assert.equal(owner(house.id), null);
  Object.assign(a, house.entrance);
  Object.assign(b, house.entrance);
  claim(a.id, house.id);
  claim(b.id, house.id);
  assert.equal(owner(house.id), a.id);
  Object.assign(a, second.entrance);
  claim(a.id, second.id);
  assert.equal(owner(second.id), null);
  Object.assign(b, second.entrance);
  game.onHouseClaim = () => {
    throw new Error('Test storage failure');
  };
  claim(b.id, second.id);
  assert.equal(owner(second.id), null);
  const restored = new Game({ vibeTribe: true, world: parseWorld(checkpoint), now: () => time });
  const restoredDoor = restored.snapshot().doors.find((d) => d.id === house.id);
  assert.equal(restoredDoor?.owner, a.id);
  assert.equal(restoredDoor?.ownerName, 'Avery');
  assert.equal(restoredDoor?.name, house.name);
});

test('the fountain basin can be entered and exited on foot', () => {
  const resident = { x: -1.65, y: 0, z: 14.7, grounded: true, vy: 0, vx: 0, vz: 0 };
  const walk = { ...idleInput(), forward: 1 };
  for (let step = 0; step < 42; step++) movePlayer(resident, walk, 1 / 30, BLOCKS);
  assert.ok(Math.hypot(resident.x, resident.z - FOUNTAIN.z) < FOUNTAIN.radius);
  assert.ok(resident.y > 0 && resident.y <= FOUNTAIN.floor + 0.02);
  for (let step = 0; step < 60; step++) movePlayer(resident, { ...walk, yaw: Math.PI }, 1 / 30, BLOCKS);
  assert.ok(resident.z > FOUNTAIN.z + FOUNTAIN.radius);
  assert.equal(resident.y, 0);
});
