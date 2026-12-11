import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { districtLampStrength, DistrictLamps } from '../client/district-lamps.ts';
import { addShowcaseIsland } from '../client/showcase-island.ts';
import { City } from '../client/world.ts';
import { PUBLIC_FURNITURE } from '../shared/map.ts';
import { BRAND_ROOMS, SHOWCASE_ISLAND } from '../shared/showcase.ts';
import { deckAt } from '../shared/sky-district.ts';

function fixture() {
  const scene = new THREE.Scene();
  const lamps = new DistrictLamps(scene);
  const lights = scene.children.filter((child): child is THREE.PointLight => child instanceof THREE.PointLight);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  for (const name of ['metal', 'grass-field', 'stone', 'floor', 'pavement', 'house-lantern', 'street-lantern'])
    materials.set(name, new THREE.MeshStandardMaterial());
  // Build and merge the production geometry. Sign canvas textures are unrelated to the fixtures.
  const city: City = Object.assign(Object.create(City.prototype), { scene, lamps, materials, batches: new Map(), sign() {} });
  return { city, scene, lamps, lights };
}

test('project-house porch strips clear both doorway orientations and share one material batch', () => {
  const { city, scene, lamps, lights } = fixture();
  addShowcaseIsland(city);
  const finish = city.material('house-lantern');
  const strips = city.batches.get(finish)!;
  assert.equal(strips.length, BRAND_ROOMS.length);
  for (const [i, room] of BRAND_ROOMS.entries()) {
    const geo = strips[i];
    geo.computeBoundingBox();
    const bounds = geo.boundingBox!;
    const frontWall = room.z + room.front * room.depth / 2;
    assert.ok(bounds.min.y > room.y + 2.9);
    assert.ok(Math.min((bounds.min.z - frontWall) * room.front, (bounds.max.z - frontWall) * room.front) > 0);
    lamps.update({ x: room.x, y: room.y + 1.65, z: frontWall + room.front * 1.2 }, 1);
    assert.equal(lights[0].position.x, room.x);
    assert.ok(lights[0].position.y > room.y + 2.8 && lights[0].intensity > 0);
  }
  const y = SHOWCASE_ISLAND.y + 0.94;
  for (const x of [-26, -9, 9, 26]) for (const z of [-4.2, 4.2]) {
    lamps.update({ x, y: y + 0.7, z }, 1);
    assert.deepEqual(lights[0].position.toArray(), [x, y, z]);
  }
  city.flush();
  const porchMeshes = scene.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.material === finish);
  assert.equal(porchMeshes.length, 1);
  assert.equal(porchMeshes[0].geometry.attributes.position.count / 3, BRAND_ROOMS.length * 12);
});

test('pooled light stays on the occupied deck and works on all four outer islands at either quality', () => {
  const { city, lamps, lights } = fixture();
  assert.equal(lights.length, 2);
  assert.ok(lights.every((light) => !light.castShadow));
  for (const [x, z] of PUBLIC_FURNITURE.pathLamps) city.pathLantern(x, z);
  addShowcaseIsland(city);
  const x = -9, z = 4.2;
  lamps.add(x, 2, z);
  const deckIds = new Set<string>();
  for (const high of [true, false]) {
    lamps.setQuality(high);
    assert.equal(lights.filter((light) => light.visible).length, high ? 2 : 1);
    for (const [x, z] of PUBLIC_FURNITURE.pathLamps) {
      deckIds.add(deckAt(x, z)!.id);
      lamps.update({ x, y: 1.65, z }, 1);
      assert.deepEqual(lights[0].position.toArray(), [x, 2.89, z]);
      assert.ok(lights[0].intensity > 0);
    }
    lamps.update({ x, y: 1.65, z }, 1);
    assert.equal(lights[0].position.y, 2);
    lamps.update({ x, y: SHOWCASE_ISLAND.y + 1.65, z }, 1);
    assert.equal(lights[0].position.y, SHOWCASE_ISLAND.y + 0.94);
    lamps.update({ x, y: SHOWCASE_ISLAND.y / 2, z }, 1);
    assert.ok(lights.every((light) => light.intensity === 0));
  }
  assert.equal(deckIds.size, 5);
});

test('lamp strength rises at dusk, fades through dawn and stays continuous across the day boundary', () => {
  const day = districtLampStrength(0.25), sunset = districtLampStrength(0.4), night = districtLampStrength(0.75);
  assert.ok(day < sunset && sunset < night);
  assert.ok(districtLampStrength(0.99) > districtLampStrength(0.025));
  assert.ok(districtLampStrength(0.025) > districtLampStrength(0.1));
  assert.ok(Math.abs(districtLampStrength(1 - 1e-8) - districtLampStrength(0)) < 1e-6);
});

test('moving cameras only inspect nearby fixtures; stationary cameras still fade without rescanning', (t) => {
  const { city, lamps, lights } = fixture();
  for (const [x, z] of PUBLIC_FURNITURE.pathLamps) city.pathLantern(x, z);
  addShowcaseIsland(city);
  const measured = t.mock.method(THREE.Vector3.prototype, 'distanceToSquared');
  const focus = new THREE.Vector3(4.25, 1.65, -189);
  for (let i = 0; i < 120; i++) {
    focus.z -= 0.01;
    lamps.update(focus, 1);
  }
  const moving = measured.mock.callCount();
  assert.ok(moving >= 120 && moving < 120 * 4);
  for (let i = 0; i < 120; i++) lamps.update(focus, 1 - i / 120);
  assert.equal(measured.mock.callCount(), moving);
  assert.ok(lights[0].intensity > 0 && lights[0].intensity < 1);
  t.diagnostic(`32 real public-path and Showcase fixtures: ${moving} distance checks in 120 moving updates; 0 in the next 120 stationary updates.`);
});
