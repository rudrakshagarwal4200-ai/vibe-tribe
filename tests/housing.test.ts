import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { houseDoorGuidance } from '../client/house-access.ts';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import {
  BLOCKS,
  FOUNTAIN,
  HOUSES,
  INITIAL_DOORS,
  canEnterHouse,
  doorBox,
  houseContains,
  houseEntryBarriers,
  onHouseRing,
} from '../shared/map.ts';
import { idleInput, movePlayer } from '../shared/movement.ts';
import type { Door, GameEvent, Player, Vec3 } from '../shared/types.ts';

function houseRoute(door: Door) {
  const { rotation } = door;
  const at = (outward: number, sideways = 0): Vec3 => ({
    x: door.x + Math.sin(rotation) * outward + Math.cos(rotation) * sideways,
    y: 0,
    z: door.z + Math.cos(rotation) * outward - Math.sin(rotation) * sideways,
  });
  return { at, yaw: rotation };
}

function housingGame(options: ConstructorParameters<typeof Game>[0] = {}) {
  let time = 3_000_000;
  let seq = 0;
  const game = new Game({ ...options, vibeTribe: true, now: () => time });
  const action = (p: Player, action: string, target: string, value?: string) => {
    time += 100;
    game.handle(p.id, { type: 'action', action, target, value });
  };
  const place = (p: Player, at: Vec3) => Object.assign(p, at, { vx: 0, vy: 0, vz: 0, grounded: true });
  const walk = (p: Player, yaw: number, steps: number) => {
    for (let step = 0; step < steps; step++) {
      time += 1000 / 30;
      game.handle(p.id, { type: 'input', input: { ...idleInput(), seq: ++seq, yaw, forward: 1 } });
      game.step();
    }
    game.handle(p.id, { type: 'input', input: { ...idleInput(), seq: ++seq, yaw } });
  };
  const elapse = (ms: number) => {
    time += ms;
  };
  return { game, action, place, walk, elapse };
}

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

test('each numbered residence can be reached on foot and entered after claiming', () => {
  const { game, action, place, walk } = housingGame();
  for (const house of HOUSES) {
    const owner = game.join(house.name + ' owner').player;
    const door = game.doors.find((candidate) => candidate.id === house.id)!;
    const { at, yaw } = houseRoute(door);
    place(owner, at(5.5));
    assert.equal(onHouseRing(owner, house), false, house.name);
    walk(owner, yaw, 31);
    assert.ok(onHouseRing(owner, house), house.name + ' ring is reachable');
    assert.equal(door.public, false, house.name);
    action(owner, 'claim-house', house.id);
    assert.equal(door.owner, owner.id, house.name);
    action(owner, 'interact', house.id);
    assert.equal(door.open, true, house.name);
    walk(owner, yaw, 34);
    assert.ok(houseContains(house.id, owner), house.name + ' entrance is walkable');
  }
});

test('only a homeowner can approve entry and open doors still enforce access', () => {
  const token = 'a'.repeat(64);
  const adminId = 'a1234567-be89-4cc2-a829-987654321123';
  const { game, action, place, walk } = housingGame({
    adminProfileId: adminId,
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
  const owner = game.join('Homeowner').player;
  const guest = game.join('Neighbor').player;
  const visitor = game.join('Visitor').player;
  const admin = game.join('Administrator', token).player;
  assert.equal(admin.admin, true);
  const house = HOUSES.find((candidate) => INITIAL_DOORS.some((d) => d.id === candidate.id && d.public))!;
  const door = game.doors.find((candidate) => candidate.id === house.id)!;
  const { at, yaw } = houseRoute(door);
  const act = (p: Player, name: string, value?: string) => action(p, name, house.id, value);
  const requests: {
    recipient?: string;
    requests: Extract<GameEvent, { type: 'house-requests' }>['requests'];
  }[] = [];
  game.onEvent = (event, recipient) => {
    if (event.type === 'house-requests') requests.push({ recipient, requests: event.requests });
  };

  place(owner, at(1.73));
  assert.match(houseDoorGuidance(owner, owner, door, game.now()) ?? '', /occupy/);
  act(owner, 'claim-house');
  assert.equal(houseDoorGuidance(owner, owner, door, game.now()), undefined);
  act(owner, 'door-lock');
  assert.equal(door.locked, true);
  act(owner, 'interact');
  assert.equal(door.open, true);
  place(owner, at(4, 4));

  place(guest, at(4.5));
  act(guest, 'house-request');
  assert.deepEqual(requests, []);
  walk(guest, yaw, 43);
  assert.equal(houseContains(house.id, guest), false);
  place(guest, house.entrance);
  assert.match(houseDoorGuidance(guest, guest, door, game.now()) ?? '', /request entry/);
  act(guest, 'interact');
  assert.equal(door.open, true);
  act(guest, 'house-request');
  act(guest, 'house-request');
  assert.deepEqual(requests, [
    {
      recipient: owner.id,
      requests: [
        {
          house: house.id,
          houseName: house.name,
          resident: guest.id,
          residentName: guest.name,
        },
      ],
    },
  ]);
  act(admin, 'house-accept', guest.id);
  act(visitor, 'house-decline', guest.id);
  assert.deepEqual(door.accessRequests, [guest.id]);
  assert.deepEqual(door.coowners, []);
  act(owner, 'house-decline', guest.id);
  assert.deepEqual(door.accessRequests, []);
  act(guest, 'house-request');
  game.onHouseClaim = () => {
    throw new Error('Test storage failure');
  };
  act(owner, 'house-accept', guest.id);
  assert.deepEqual(door.accessRequests, [guest.id]);
  assert.deepEqual(door.coowners, []);
  game.onHouseClaim = () => {};
  act(owner, 'house-accept', guest.id);
  assert.deepEqual(requests.at(-1), { recipient: owner.id, requests: [] });
  assert.deepEqual(door.coowners, [guest.id]);
  assert.equal(houseDoorGuidance(guest, guest, door, game.now()), undefined);
  act(guest, 'interact');
  assert.equal(door.open, false);
  act(guest, 'interact');
  walk(guest, yaw, 32);
  assert.ok(houseContains(house.id, guest));
  place(guest, at(-4));

  place(admin, house.entrance);
  assert.equal(houseDoorGuidance(admin, admin, door, game.now()), undefined);
  act(admin, 'interact');
  assert.equal(door.open, false);
  act(admin, 'interact');
  walk(admin, yaw, 32);
  assert.ok(houseContains(house.id, admin));
  assert.equal(door.owner, owner.id);
  assert.equal(door.locked, true);
});

test('a rental grants entry until the server lease expires and then allows exit', () => {
  const { game, action, place, walk, elapse } = housingGame();
  const owner = game.join('Homeowner').player;
  const renter = game.join('Renter').player;
  const house = HOUSES[0];
  const door = game.doors.find((candidate) => candidate.id === house.id)!;
  const { at, yaw } = houseRoute(door);
  place(owner, house.entrance);
  action(owner, 'claim-house', house.id);
  place(owner, at(4, 4));
  Object.assign(door, { renter: renter.id, rentedUntil: game.now() + 5_000 });

  place(renter, house.entrance);
  assert.ok(canEnterHouse(renter, door, game.now()));
  assert.equal(houseDoorGuidance(renter, renter, door, game.now()), undefined);
  action(renter, 'interact', house.id);
  assert.equal(door.open, true);
  assert.equal(houseEntryBarriers(renter, renter, game.doors, game.now()).length, 0);
  walk(renter, yaw, 29);
  assert.ok(houseContains(house.id, renter));

  elapse(5_000);
  assert.equal(canEnterHouse(renter, door, game.now()), false);
  assert.equal(houseDoorGuidance(renter, renter, door, game.now()), undefined);
  for (let step = 0; step < 45 && houseContains(house.id, renter); step++) walk(renter, yaw + Math.PI, 1);
  assert.equal(houseContains(house.id, renter), false);
  const distanceToDoor = () => Math.hypot(renter.x - door.x, renter.z - door.z);
  assert.ok(distanceToDoor() < 0.4, 'renter is still in the doorway');
  place(renter, renter); // Pause while straddling the doorway so the next input already points inward.
  for (let attempt = 0; attempt < 3; attempt++) {
    const before = distanceToDoor();
    walk(renter, yaw, 6);
    assert.equal(houseContains(house.id, renter), false);
    assert.ok(distanceToDoor() >= before, 'changing direction does not return the renter inside');
    walk(renter, yaw + Math.PI, 1);
  }

  walk(renter, yaw + Math.PI, 34);
  assert.ok(distanceToDoor() > 0.5, 'renter cleared the doorway');
  assert.match(houseDoorGuidance(renter, renter, door, game.now()) ?? '', /request entry/);
  assert.deepEqual(houseEntryBarriers(renter, renter, game.doors, game.now()), [doorBox(door)]);
  walk(renter, yaw, 60);
  assert.equal(houseContains(house.id, renter), false);
  assert.ok(distanceToDoor() > 0.4 && distanceToDoor() < 0.5, 'renter stopped at the outside of the door');
});
