import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idleInput, movePlayer, TRIBE_MOVEMENT } from '../shared/movement.ts';
import type { Motion } from '../shared/types.ts';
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
