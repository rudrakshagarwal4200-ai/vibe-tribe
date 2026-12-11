import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER_HEIGHT, TICK_RATE } from '../shared/catalog.ts';
import { BUILDINGS, HOUSES, toWorld } from '../shared/map.ts';
import { idleInput, movePlayer, TRIBE_MOVEMENT } from '../shared/movement.ts';
import { studioLayoutBoxes, studioLayoutFits } from '../shared/vibe-studio.ts';
import type { Input, Motion } from '../shared/types.ts';
import { Game } from '../server/game.ts';

test('Vibe Tribe movement accelerates, sprints diagonally at a bounded speed and comes to rest', () => {
  const resident: Motion = { x: 0, y: 0, z: 36, vy: 0, vx: 0, vz: 0, grounded: true };
  const walk = { ...idleInput(), forward: 1 };
  const speed = () => Math.hypot(resident.vx!, resident.vz!);
  movePlayer(resident, walk, 1 / 30, []);
  assert.ok(speed() > 0 && speed() < TRIBE_MOVEMENT.walk);
  for (let step = 0; step < 16; step++) movePlayer(resident, walk, 1 / 30, []);
  assert.ok(Math.abs(speed() - TRIBE_MOVEMENT.walk) < 0.001);
  const sprint = { ...walk, right: 1, sprint: true };
  for (let step = 0; step < 25; step++) movePlayer(resident, sprint, 1 / 30, []);
  assert.ok(Math.abs(speed() - TRIBE_MOVEMENT.sprint) < 0.001);
  assert.ok(resident.x > 0 && resident.z < 36 && resident.grounded);
  movePlayer(resident, idleInput(), 1 / 30, []);
  assert.ok(speed() < TRIBE_MOVEMENT.sprint && speed() > 0);
  for (let step = 0; step < 15; step++) movePlayer(resident, idleInput(), 1 / 30, []);
  assert.equal(speed(), 0);
});

test('releasing crouch under an overhead Room Studio piece keeps moving at crouch height', () => {
  const house = HOUSES[0].id;
  const building = BUILDINGS.find(({ id }) => id === house)!;
  const layout = [{ x: 0, y: 1.63, z: 0, w: 3, h: 0.16, d: 1, color: '#99bbdd' }];
  assert.ok(studioLayoutFits(house, layout));
  let now = 100_000;
  let seq = 0;
  const game = new Game({ now: () => now, vibeTribe: true });
  const { player: resident } = game.join('Crouch fixture');
  game.setStudioLayout(studioLayoutBoxes(house, layout));
  const position = toWorld(building, 0, 0.08, 1.6);
  Object.assign(resident, position, { vy: 0, vx: 0, vz: 0, grounded: true });
  const walk = { ...idleInput(), forward: 1, yaw: building.rotation };
  const progress = () => Math.hypot(resident.x - position.x, resident.z - position.z);
  const step = (input: Partial<Input> = {}) => {
    now += 34;
    game.handle(resident.id, { type: 'input', input: { ...walk, ...input, seq: ++seq } });
    game.step();
  };
  for (let tick = 0; tick < 24; tick++) step();
  assert.ok(progress() < 0.8, 'a standing resident must stop at the piece');
  for (let tick = 0; tick < 18; tick++) step({ crouch: true });
  const beforeRelease = progress();
  assert.ok(beforeRelease > 1.5 && beforeRelease < 2.1, 'the resident must be under the piece');
  step({ sprint: true });
  assert.ok(
    Math.abs(progress() - beforeRelease - 2.15 / TICK_RATE) < 1e-5,
    'release must not snap the resident backward',
  );
  assert.equal(game.snapshot().players[0].crouch, true);
  for (let tick = 0; tick < 20; tick++) step({ sprint: true });
  assert.equal(game.snapshot().players[0].crouch, false);
  assert.ok(progress() > 2.8 && resident.grounded);
});

test('a jump hits an overhead surface and lands back on its platform', () => {
  const resident: Motion = { x: 0, y: 0.2, z: 36, vy: 0, vx: 0, vz: 0, grounded: true };
  const platform = { x: 0, y: 0.1, z: 36, w: 4, h: 0.2, d: 4 };
  const ceiling = { x: 0, y: 2.5, z: 36, w: 4, h: 0.2, d: 4 };
  const boxes = [platform, ceiling];
  const idle = idleInput();
  movePlayer(resident, { ...idle, jump: true }, 1 / TICK_RATE, boxes, true);
  assert.ok(resident.y > 0.2 && !resident.grounded);
  let peak = resident.y;
  for (let step = 0; step < TICK_RATE; step++) {
    movePlayer(resident, idle, 1 / TICK_RATE, boxes, true);
    peak = Math.max(peak, resident.y);
  }
  assert.ok(Math.abs(peak + PLAYER_HEIGHT - (ceiling.y - ceiling.h / 2)) < 1e-8);
  assert.equal(resident.y, platform.y + platform.h / 2);
  assert.ok(resident.grounded);
  assert.equal(resident.vy, 0);
});

test('Vibe Tribe disables roleplay actions without disabling authoritative movement', () => {
  let now = 100_000;
  const game = new Game({ now: () => now, vibeTribe: true });
  const { player } = game.join('District resident');
  const start = { x: player.x, z: player.z };
  const money = player.money;
  assert.deepEqual(player.weapons, ['keys']);
  for (const [action, target] of [
    ['job', 'police'],
    ['buy', 'pistol'],
    ['spawn', 'crate'],
  ]) {
    now += 90;
    game.handle(player.id, { type: 'action', action, target });
  }
  game.handle(player.id, { type: 'chat', text: '/job Police officer' });
  assert.equal(player.job, 'citizen');
  assert.equal(player.jobTitle, undefined);
  assert.deepEqual(player.weapons, ['keys']);
  assert.deepEqual(game.snapshot().laws, []);
  assert.deepEqual(game.snapshot().entities, []);
  now += 70_000;
  for (let seq = 1; seq <= 20; seq++) {
    now += 34;
    game.handle(player.id, { type: 'input', input: { ...idleInput(), seq, right: 1, sprint: true } });
    game.step();
  }
  assert.equal(player.money, money);
  assert.ok(Math.hypot(player.x - start.x, player.z - start.z) > 1);
  assert.equal(player.seq, 20);
});
