import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { City } from '../client/world.ts';
import { DISTRICT_TREES } from '../shared/map.ts';

function faces(geometries: THREE.BufferGeometry[]) {
  const result: string[] = [];
  for (const geometry of geometries) {
    const p = geometry.getAttribute('position'), indices = geometry.getIndex();
    const vertex = (i: number) => {
      const n = indices ? indices.getX(i) : i;
      return [p.getX(n), p.getY(n), p.getZ(n)].join(',');
    };
    for (let i = 0; i < (indices?.count ?? p.count); i += 3)
      result.push([vertex(i), vertex(i + 1), vertex(i + 2)].join(';'));
  }
  return result.sort();
}

function frustum(eye: THREE.Vector3, target: THREE.Vector3, far: number) {
  const camera = new THREE.PerspectiveCamera(80, 16 / 9, 0.06, far);
  camera.position.copy(eye);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

test('heavy city batches keep every triangle and cull tree geometry behind the plaza camera', (t) => {
  const scene = new THREE.Scene();
  const materials = new Map(['bark', 'foliage-light', 'foliage-dark'].map(key => [key, new THREE.MeshStandardMaterial()]));
  const city: City = Object.assign(Object.create(City.prototype), { scene, materials, batches: new Map() });
  for (const [x, z] of DISTRICT_TREES) city.tree(x, z);
  const before = new Map(Array.from(city.batches, ([mat, parts]) => [mat, faces(parts)]));
  city.flush();
  const meshes = scene.children.filter((o): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> => o instanceof THREE.Mesh);
  assert.equal(city.batches.size, 0);
  assert.ok(meshes.every(m => m.userData.staticCity && m.castShadow && m.receiveShadow));
  for (const [mat, original] of before)
    assert.deepEqual(faces(meshes.filter(m => m.material === mat).map(m => m.geometry)), original);

  const bark = materials.get('bark')!;
  const trunks = meshes.filter(m => m.material === bark);
  assert.ok(trunks.length > 1);
  for (const name of ['foliage-light', 'foliage-dark'])
    assert.equal(meshes.filter(m => m.material === materials.get(name)).length, 1, 'small material stays in one draw');
  const street = frustum(new THREE.Vector3(0, 1.77, 24), new THREE.Vector3(0, 1.77, -60), 420);
  const overview = frustum(new THREE.Vector3(0, 220, 100), new THREE.Vector3(), 1550);
  const work = (view: THREE.Frustum) => {
    const visible = trunks.filter(m => view.intersectsObject(m));
    return { draws: visible.length, triangles: visible.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0) };
  };
  const plaza = work(street), all = work(overview), original = before.get(bark)!.length;
  assert.equal(all.triangles, original);
  assert.ok(plaza.triangles > 0 && plaza.triangles <= original * 0.75);
  assert.ok(plaza.draws <= 2);
  t.diagnostic(`12 actual district trees: ${plaza.triangles}/${original} bark triangles in ${plaza.draws} plaza draw(s); overview shows all in ${all.draws}.`);
});
