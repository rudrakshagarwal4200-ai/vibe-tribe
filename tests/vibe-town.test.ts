import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { districtPhase } from '../shared/district-clock.ts';
import { HOUSES, canEnterHouse, houseEntryBarriers } from '../shared/map.ts';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';

test('uninvited guests cannot follow through an open door, and only its owner can approve requests', () => {
  let time = 3_000_000;
  const game = new Game({ vibeTribe: true, now: () => time });
  const owner = game.join('Homeowner').player;
  const guest = game.join('Neighbor').player;
  const outsider = game.join('Visitor').player;
  const house = HOUSES[0];
  const door = game.doors.find((item) => item.id === house.id)!;
  const action = (id: string, name: string, value?: string) => {
    time += 100;
    game.handle(id, { type: 'action', action: name, target: house.id, value });
  };
  Object.assign(owner, house.entrance);
  Object.assign(guest, house.entrance);
  action(owner.id, 'claim-house');
  game.setDoor(door, true);
  assert.equal(houseEntryBarriers(guest, guest, game.doors).length, 1);
  action(guest.id, 'house-request');
  assert.deepEqual(door.accessRequests, [guest.id]);
  assert.equal(game.snapshot().doors.find((item) => item.id === house.id)?.accessRequests, undefined);
  action(outsider.id, 'house-accept', guest.id);
  assert.equal(canEnterHouse(guest, door), false);
  action(owner.id, 'house-accept', guest.id);
  assert.equal(canEnterHouse(guest, door), true);
  assert.equal(houseEntryBarriers(guest, guest, game.doors).length, 0);
  assert.deepEqual(door.accessRequests, []);
  const restored = new Game({ vibeTribe: true, world: parseWorld(serializeWorld(game.exportWorld())) });
  assert.ok(restored.doors.find((item) => item.id === house.id)?.coowners.includes(guest.id));
});

test('only the configured permanent identity can set the 20-minute daylight cycle', () => {
  const time = 3_000_000;
  const token = 'a'.repeat(64);
  const adminId = 'a1234567-be89-4cc2-a829-987654321123';
  const game = new Game({
    vibeTribe: true,
    adminProfileId: adminId,
    now: () => time,
    profiles: [
      {
        id: adminId,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        name: 'Administrator',
        money: 100,
        account: {
          username: 'administrator',
          passwordHash: 'scrypt$32768$8$3$' + 'b'.repeat(32) + '$' + 'c'.repeat(64),
        },
      },
    ],
  });
  const guest = game.join('Administrator').player;
  const admin = game.join('Administrator', token).player;
  assert.equal(guest.admin, undefined);
  assert.equal(admin.admin, true);
  const before = game.districtClock;
  game.handle(guest.id, { type: 'action', action: 'district-clock', target: 'day' });
  assert.equal(game.districtClock, before);
  game.handle(admin.id, { type: 'action', action: 'district-clock', target: 'day' });
  assert.equal(districtPhase(game.districtClock, time), districtPhase(before, time));
  assert.equal(districtPhase(game.districtClock, time + 600_000), 0.25);
  assert.equal(districtPhase(game.districtClock, time + 1_200_000), 0.5);
  assert.equal(
    canEnterHouse(
      admin,
      game.doors.find((door) => door.id === HOUSES[0].id)!,
    ),
    true,
  );
  assert.doesNotThrow(() => parseWorld(serializeWorld(game.exportWorld())));
});
