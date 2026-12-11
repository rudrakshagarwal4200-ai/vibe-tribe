import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { City } from '../client/world.ts';

function fixture(): City {
  return Object.assign(Object.create(City.prototype), {
    scene: new THREE.Scene(), materials: new Map(), batches: new Map(), highDetail: true,
    skyMaterial: { uniforms: { detail: { value: 1 } } }, lamps: { setQuality() {} },
  });
}

const staticMeshes = (city: City) => city.scene.children.filter((o): o is THREE.Mesh =>
  o instanceof THREE.Mesh && o.userData.staticCity === true);

test('Low shares a lit diffuse material across matte chunks; High restores the exact source', () => {
  const city = fixture(), full = city.material('#957655'), map = new THREE.Texture();
  map.repeat.set(4, 6);
  Object.assign(full, {
    map, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide,
    flatShading: true, fog: false, depthWrite: false, toneMapped: false,
  });
  const sphere = new THREE.SphereGeometry(1, 64, 40);
  sphere.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(sphere.attributes.position.count * 3).fill(0.78), 3));
  for (const x of [-140, 140]) city.add(sphere.clone(), full, new THREE.Vector3(x, 0, 0));
  const moving = new THREE.Mesh(sphere, full);
  city.scene.add(moving);
  city.flush();
  const chunks = staticMeshes(city);
  assert.equal(chunks.length, 2);
  assert.ok(chunks.every(m => m.material === full));
  const geometry = chunks.map(m => m.geometry);

  city.setQuality('low');
  const low = chunks[0].material;
  assert.ok(low instanceof THREE.MeshLambertMaterial);
  assert.ok(chunks.every((m, i) => m.material === low && m.geometry === geometry[i]));
  assert.equal(moving.material, full);
  assert.deepEqual(low.color.toArray(), full.color.toArray());
  assert.equal(low.map, map);
  for (const field of ['vertexColors', 'side', 'shadowSide', 'flatShading', 'fog', 'depthWrite', 'toneMapped'] as const)
    assert.equal(low[field], full[field], field);
  city.setQuality('high');
  assert.ok(chunks.every(m => m.material === full) && moving.material === full);
  city.setQuality('low');
  assert.ok(chunks.every(m => m.material === low), 'reuse the diffuse variant on later toggles');
});

test('glass, emissive, cutout, relief and authored materials retain their own shaders at both qualities', () => {
  const city = fixture(), base = city.material('#bcaa91'), texture = new THREE.Texture();
  const lamp = base.clone();
  lamp.emissive.set('#ffe4ae');
  const custom = base.clone();
  custom.onBeforeCompile = () => {};
  const retained = [
    lamp, custom, Object.assign(base.clone(), { metalness: 0.4 }),
    Object.assign(base.clone(), { roughness: 0.3 }), Object.assign(base.clone(), { bumpMap: texture }),
    Object.assign(base.clone(), { normalMap: texture }), Object.assign(base.clone(), { alphaTest: 0.5 }),
    Object.assign(base.clone(), { transparent: true, opacity: 0.65 }), Object.assign(base.clone(), { emissiveMap: texture }),
    new THREE.MeshStandardMaterial({ color: '#bcaa91', roughness: 1 }),
  ];
  for (const [i, material] of retained.entries())
    city.add(new THREE.BoxGeometry(), material, new THREE.Vector3(i, 0, 0));
  city.flush();
  const meshes = staticMeshes(city);
  for (const mode of ['low', 'high'] as const) {
    city.setQuality(mode);
    assert.equal(meshes.length, retained.length);
    assert.ok(meshes.every((mesh, i) => mesh.material === retained[i]));
    assert.equal(meshes[0].material, lamp);
    lamp.emissiveIntensity = mode === 'low' ? 1.7 : 0.14;
    assert.equal((meshes[0].material as THREE.MeshStandardMaterial).emissiveIntensity, lamp.emissiveIntensity);
  }
});
