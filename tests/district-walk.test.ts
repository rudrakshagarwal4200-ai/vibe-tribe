import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAYER_RADIUS, TICK_RATE } from '../shared/catalog.ts';
import {
  BUILDINGS,
  DISTRICT_TREE_LAMP,
  DISTRICT_TREES,
  FOUNTAIN,
  HOUSES,
  INITIAL_DOORS,
  UNION_SQUARE_PLANTERS,
  getStaticColliders,
  onHouseRing,
  toWorld,
} from '../shared/map.ts';
import { idleInput, movePlayer, TRIBE_MOVEMENT } from '../shared/movement.ts';
import { vehicleFits } from '../shared/road-vehicle.ts';
import { deckAt, MAINLAND } from '../shared/sky-district.ts';
import type { Motion, Vec3 } from '../shared/types.ts';

const colliders = getStaticColliders(INITIAL_DOORS);
const point = (x: number, z: number): Vec3 => ({ x, y: 0, z });

function walkToward(from: Vec3, to: Vec3) {
  const resident: Motion = { ...from, vx: 0, vy: 0, vz: 0, grounded: true };
  const gap = () => Math.hypot(to.x - resident.x, to.z - resident.z);
  const input = { ...idleInput(), forward: 1, yaw: Math.atan2(from.x - to.x, from.z - to.z) };
  const steps = Math.ceil((gap() / TRIBE_MOVEMENT.walk + 1) * TICK_RATE);
  let highest = resident.y;
  for (let step = 0; step < steps && gap() > 0.15; step++) {
    movePlayer(resident, input, 1 / TICK_RATE, colliders, true);
    highest = Math.max(highest, resident.y);
  }
  return { resident, highest, gap: gap() };
}

function reaches(from: Vec3, to: Vec3, route: string) {
  const result = walkToward(from, to);
  assert.ok(result.gap <= 0.15, `${route} stopped ${result.gap.toFixed(2)} m short`);
  return result;
}

test('both Union Square crossings and all four loop intersections are walkable', () => {
  for (const z of [-6.2, 26]) {
    reaches(point(-7.4, z), point(7.4, z), `Eastbound crossing at z=${z}`);
    reaches(point(7.4, z), point(-7.4, z), `Westbound crossing at z=${z}`);
  }
  for (const x of [-67, 67]) {
    for (const z of [-66, 66]) {
      reaches(point(x - 12, z - 12), point(x + 12, z + 12), `Loop intersection at ${x}, ${z}`);
    }
  }
});

test('every mainland house ring and civic entrance has a clear walk from its frontage', () => {
  for (const building of BUILDINGS.filter(({ x, z }) => deckAt(x, z)?.id === MAINLAND.id)) {
    const house = HOUSES.find(({ id }) => id === building.id);
    const start = toWorld(building, 0, 0, building.d / 2 + 12);
    const approach = house?.entrance ?? toWorld(building, 0, 0, building.d / 2 + 1.55);
    const { resident } = reaches(start, approach, building.name);
    if (house) assert.ok(onHouseRing(resident, house), house.name);
  }
});

test('plaza lanes, low curbs and the shallow fountain are traversable without jumping', () => {
  for (const x of [-11.8, -5.8, 5.8, 11.8]) {
    reaches(point(x, 21), point(x, -4), `Northbound plaza lane at x=${x}`);
  }
  const curb = reaches(point(-15, 18), point(15, 18), 'Across both plaza curbs');
  assert.ok(curb.highest >= 0.09 && curb.highest <= 0.11);
  assert.equal(curb.resident.y, 0);
  for (const x of [-13.7, 13.7]) assert.ok(vehicleFits(x, 18, Math.PI / 2, colliders));
  for (const x of [-2.3, 2.3]) {
    const basin = reaches(point(x, 14.7), point(x, 3.3), `Across fountain basin at x=${x}`);
    assert.ok(Math.abs(basin.highest - FOUNTAIN.floor) < 0.001);
    assert.equal(basin.resident.y, 0);
  }
});

test('plaza benches and planted district lamps are solid at their visible positions', () => {
  for (const { benchX, benchZ } of UNION_SQUARE_PLANTERS) {
    const side = Math.sign(benchX);
    const { resident } = walkToward(point(side * 5.8, benchZ), point(benchX, benchZ));
    const contact = Math.abs(benchX) - 1.05 - PLAYER_RADIUS;
    assert.ok(Math.abs(Math.abs(resident.x) - contact) < 0.01);
  }
  for (const [treeX, z] of DISTRICT_TREES) {
    const x = treeX + DISTRICT_TREE_LAMP.offsetX;
    const { resident } = walkToward(point(x, z - 2), point(x, z + 2));
    const contact = z - DISTRICT_TREE_LAMP.baseRadius - PLAYER_RADIUS;
    assert.ok(Math.abs(resident.z - contact) < 0.01, `Lamp at ${x}, ${z}`);
    reaches(point(x + 0.8, z - 2), point(x + 0.8, z + 2), `Around lamp at ${x}, ${z}`);
  }
});
