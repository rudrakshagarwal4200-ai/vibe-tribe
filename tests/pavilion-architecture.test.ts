import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildPavilion } from '../client/pavilions.ts';
import { pavilionMaterials } from '../client/pavilion-materials.ts';
import { pavilionRoofBlocks } from '../shared/showcase-architecture.ts';
import { venueBox } from '../shared/island-venues.ts';
import {
  BRAND_ROOMS,
  onShowcase,
  onShowcaseLevel,
  SHOWCASE_FLOORS,
  SHOWCASE_PAD,
  SHOWCASE_STOPS,
  showcaseStop,
} from '../shared/showcase.ts';

test('all ten pavilion meshes cover their physical roofs, have clear doors and real glazed openings', (t) => {
  const materials = pavilionMaterials(),
    finishes = new Set<THREE.Material>();
  let triangles = 0,
    roofSamples = 0,
    doorSamples = 0,
    glassSamples = 0,
    maxError = 0;
  for (const [i, room] of BRAND_ROOMS.entries()) {
    const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
    buildPavilion(
      {
        add(g, m, pos, euler = new THREE.Euler()) {
          g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler).setPosition(pos));
          if (!batches.has(m)) batches.set(m, []);
          batches.get(m)!.push(g);
        },
      },
      room,
      i,
      materials,
    );
    // Match the real City's merge and require all finishes to be compatible.
    const meshes = [...batches].map(([m, geos]) => {
      finishes.add(m);
      const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(flat);
      assert.ok(merged);
      triangles += merged.getAttribute('position').count / 3;
      for (const g of new Set([...geos, ...flat])) g.dispose();
      return new THREE.Mesh(merged, m);
    });
    const solids = [...venueBox(room), ...pavilionRoofBlocks(room)];
    const ray = new THREE.Raycaster();
    for (const q of [-0.455, -0.347, -0.24, -0.137, -0.042, 0.061, 0.179, 0.276, 0.378, 0.463])
      for (const r of [-0.435, -0.2, 0.015, 0.216, 0.438]) {
        const x = room.x + q * room.width,
          z = room.z + r * room.depth;
        ray.set(new THREE.Vector3(x, room.y + 14, z), new THREE.Vector3(0, -1, 0));
        const first = ray.intersectObjects(meshes, false)[0];
        assert.ok(first && first.point.y >= room.y + room.height - 0.008, room.name + ' roof skin');
        const top = Math.max(
          ...solids
            .filter((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2)
            .map((b) => b.y + b.h / 2),
        );
        const error = Math.abs(top - first.point.y);
        maxError = Math.max(maxError, error);
        assert.ok(error < 0.23, room.name + ' roof collision is ' + error.toFixed(3) + ' m from its surface');
        roofSamples++;
      }
    const forward = new THREE.Vector3(0, 0, -room.front);
    ray.far = 3.18;
    for (const x of [-1.03, 0, 1.03])
      for (const y of [0.19, 1.03, 1.81, 2.48]) {
        ray.set(
          new THREE.Vector3(room.x + x, room.y + y, room.z + room.front * (room.depth / 2 + 2.68)),
          forward,
        );
        assert.equal(ray.intersectObjects(meshes, false).length, 0, room.name + ' entrance');
        doorSamples++;
      }
    let clear = 0;
    ray.far = 0.51;
    for (const q of [-0.39, -0.34, -0.29, -0.23, 0.23, 0.29, 0.34, 0.39])
      for (const y of [1.57, 1.89, 2.19]) {
        ray.set(
          new THREE.Vector3(
            room.x + q * room.width,
            room.y + y,
            room.z + room.front * (room.depth / 2 + 0.09),
          ),
          forward,
        );
        const hits = ray.intersectObjects(meshes, false);
        if (hits.length && hits.every((hit) => (hit.object as THREE.Mesh).material === materials.glass))
          clear++;
      }
    assert.ok(clear >= 4, room.name + ' has sightlines through real panes');
    glassSamples += clear;
    for (const m of meshes) m.geometry.dispose();
  }
  assert.equal(finishes.size, 7);
  assert.ok(triangles < 50_000, 'Ten historic/modern exteriors stay inside the static mesh budget');
  for (const m of Object.values(materials)) m.dispose();
  t.diagnostic(
    roofSamples +
      ' roof points, ' +
      doorSamples +
      ' clear entrance rays, ' +
      glassSamples +
      ' clear glazed sightlines; max roof discrepancy ' +
      maxError.toFixed(3) +
      ' m; ' +
      triangles +
      ' triangles, ' +
      finishes.size +
      ' shared materials.',
  );
});

test('the upper boarding apron is solid and the full ferry cross-section is open', () => {
  const { x, z } = SHOWCASE_PAD,
    y = SHOWCASE_STOPS[1].y;
  const supported = (px: number, pz: number) =>
    SHOWCASE_FLOORS.some(
      (b) =>
        Math.abs(px - b.x) < b.w / 2 && Math.abs(pz - b.z) < b.d / 2 && Math.abs(y - b.y - b.h / 2) < 0.001,
    );
  for (const dx of [-2.46, 0, 2.46])
    for (const dz of [-2.26, 0, 2.26]) {
      assert.equal(supported(x + dx, z + dz), false);
      assert.equal(onShowcase(x + dx, y, z + dz), false);
      assert.equal(onShowcaseLevel(x + dx, y, z + dz), true, 'the docked cabin is on the upper map');
      assert.equal(onShowcaseLevel(x + dx, y / 2, z + dz), false, 'the cabin in transit is below the island');
    }
  for (const dx of [-1.35, -0.45, 0.45, 1.35])
    for (const apronZ of [53.85, 54.6]) {
      assert.ok(supported(x + dx, apronZ));
      assert.ok(onShowcase(x + dx, y, apronZ, 0.39));
      assert.equal(showcaseStop({ x: x + dx, y, z: apronZ }), 1);
    }
});
