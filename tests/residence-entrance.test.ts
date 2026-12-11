import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceEntrance, residenceAtRing, residenceExitAt } from '../client/residence-entrance.ts';
import { Game } from '../server/game.ts';
import { BUILDINGS, HOUSES, VIBE_BLOCKS, houseContains, toWorld } from '../shared/map.ts';
import { direction, idleInput, movePlayer } from '../shared/movement.ts';
import { RESIDENT_HOMES, homeSolids } from '../shared/resident-interiors.ts';

test('all residence rings face walkable front doors, including when approached off center', () => {
  let time = 100_000;
  const game = new Game({ vibeTribe: true, now: () => time });
  const resident = game.join('Resident').player;
  const boxes = [...VIBE_BLOCKS, ...RESIDENT_HOMES.flatMap((home) => homeSolids(home, []))];
  for (const house of HOUSES) {
    const building = BUILDINGS.find((item) => item.id === house.id)!;
    const door = game.doors.find((item) => item.id === house.id)!;
    door.owner = resident.id;
    door.locked = true;
    for (const offset of [-0.85, 0, 0.85]) {
      const pos = toWorld(building, offset, 0, building.d / 2 + 1.55);
      Object.assign(resident, pos, { yaw: building.rotation + Math.PI, grounded: true });
      assert.equal(residenceAtRing(resident, game.doors)?.id, house.id);
      assert.equal(residenceExitAt(resident, game.doors), undefined);
      game.setDoor(door, false);
      const enter = () => {
        time += 100;
        game.handle(resident.id, { type: 'action', action: 'interact', target: house.id, value: 'open' });
      };
      enter(); enter();
      assert.equal(door.open, true, house.name + ' should stay open after repeated entry');
      const yaw = faceEntrance(resident, door);
      const look = direction(yaw, 0);
      assert.ok(look.x * (door.x - pos.x) + look.z * (door.z - pos.z) > 0);
      const body = { ...pos, grounded: true, vy: 0, vx: 0, vz: 0 };
      for (let step = 0; step < 30; step++) movePlayer(body, { ...idleInput(), yaw, forward: 1 }, 1 / 30, boxes, true);
      assert.ok(houseContains(house.id, body), house.name + ' should admit a walking resident');
    }
    const inside = toWorld(building, 0, .08, building.d / 2 - .8);
    assert.equal(residenceExitAt(inside, game.doors)?.id, house.id);
    assert.equal(residenceExitAt({ ...inside, y: 4 }, game.doors), undefined);
    assert.equal(residenceExitAt(toWorld(building, 1.8, .08, building.d / 2 - .8), game.doors), undefined);
  }
});

test('the entrance button still requires permission and server reach', () => {
  let time = 100_000;
  const game = new Game({ vibeTribe: true, now: () => time });
  const guest = game.join('Guest').player;
  const house = HOUSES[0], door = game.doors.find((item) => item.id === house.id)!;
  door.owner = 'another-resident'; door.locked = true;
  const enter = () => {
    time += 100;
    game.handle(guest.id, { type: 'action', action: 'interact', target: door.id, value: 'open' });
  };
  Object.assign(guest, house.entrance);
  enter();
  assert.equal(door.open, false);
  door.coowners.push(guest.id);
  enter();
  assert.equal(door.open, true);
  game.setDoor(door, false);
  guest.x += 10;
  assert.equal(residenceAtRing(guest, game.doors), undefined);
  enter();
  assert.equal(door.open, false);
});
