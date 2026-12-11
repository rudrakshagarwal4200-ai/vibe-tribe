import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DistrictSigns } from '../client/district-signs.ts';
import { DistrictDoors } from '../client/district-doors.ts';
import { INITIAL_DOORS, isVibeDoor, houseFor } from '../shared/map.ts';

// Geometry and transforms are real Three.js objects. Only the 2D canvas
// painter is recorded so these checks do not depend on a GPU or a browser.
function withCanvas(run: (painted: string[]) => void): void {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'document'), painted: string[] = [];
  const painter = new Proxy({ fillText: (text: string) => painted.push(text) }, {
    get: (ctx, key) => Reflect.has(ctx, key) ? Reflect.get(ctx, key) : () => {},
  });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: () => ({ width: 0, height: 0, getContext: () => painter }),
  } });
  try { run(painted); } finally {
    if (prior) Object.defineProperty(globalThis, 'document', prior);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

test('fixed signs share artwork and batches while preserving region, lighting and the final runway rotation', () => {
  withCanvas(painted => {
    const scene = new THREE.Scene(), signs = new DistrictSigns();
    const sign = (text: string, x: number, y: number, unlit = false) =>
      signs.add(text, x, y, 0, 2, 0.4, '#584334', 0, '700 85px sans-serif', unlit);
    sign('District', 0, 2);
    sign('District', 4, 2);
    sign('Runway 16', -12, 0.04).rotation.x = -Math.PI / 2;
    sign('Shop', 2, 2, true);
    sign('Upper landing', 1, 74);
    signs.flush(scene);
    const town = scene.getObjectByName('District signs / town/lit') as THREE.Mesh;
    const shop = scene.getObjectByName('District signs / town/unlit') as THREE.Mesh;
    const upper = scene.getObjectByName('District signs / summit/lit') as THREE.Mesh;
    assert.equal(scene.children.length, 3);
    assert.deepEqual([town.userData.signCount, shop.userData.signCount, upper.userData.signCount], [3, 1, 1]);
    assert.equal(town.geometry.index?.count, 18);
    assert.equal(painted.filter(t => t === 'District').length, 1);
    const positions = town.geometry.getAttribute('position'), normals = town.geometry.getAttribute('normal');
    const runway = Array.from({ length: positions.count }, (_, i) => i).filter(i => positions.getX(i) < -9);
    assert.equal(runway.length, 4);
    for (const i of runway) {
      assert.ok(Math.abs(positions.getY(i) - 0.04) < 1e-6);
      assert.ok(normals.getY(i) > 0.99);
    }
    assert.ok(town.material instanceof THREE.MeshStandardMaterial && shop.material instanceof THREE.MeshBasicMaterial);
    assert.equal(town.material.map, shop.material.map);
  });
});

test('all district doors use four draws, follow their own hinges, and repaint ownership only when it changes', () => {
  withCanvas(painted => {
    const scene = new THREE.Scene(), view = new DistrictDoors(scene, new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial());
    const doors = structuredClone(INITIAL_DOORS.filter(isVibeDoor));
    view.setDoors(doors);
    view.animate(0);
    const panel = scene.getObjectByName('District doors / panels') as THREE.InstancedMesh;
    const handles = scene.getObjectByName('District doors / handles') as THREE.InstancedMesh;
    const labels = scene.getObjectByName('District doors / labels') as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    assert.equal(scene.children.length, 4);
    assert.equal(panel.count, doors.length);
    assert.equal(handles.count, doors.length * 2);
    assert.equal(labels.geometry.getAttribute('doorUV').count, doors.length);
    assert.equal(labels.geometry.index?.count, 12); // outward-facing plaques on both sides
    const index = doors.findIndex(d => houseFor(d.id)), d = doors[index];
    const center = (i: number) => {
      const matrix = new THREE.Matrix4();
      panel.getMatrixAt(i, matrix);
      return new THREE.Vector3().setFromMatrixPosition(matrix);
    };
    assert.ok(center(index).distanceTo(new THREE.Vector3(d.x, (d.y ?? 0) + d.height/2, d.z)) < 1e-4);
    const texture = labels.material.map!, initialVersion = texture.version;
    const matrixVersion = panel.instanceMatrix.version;
    view.setDoors(doors);
    view.animate(0.02);
    assert.equal(texture.version, initialVersion);
    assert.equal(panel.instanceMatrix.version, matrixVersion);
    const still = (index + 1) % doors.length, reference = center(still);
    d.open = true;
    d.owner = 'local-fixture'; d.ownerName = 'Visitor';
    view.setDoors(doors);
    view.animate(0.1);
    const midway = center(index);
    for (let i = 0; i < 100; i++) view.animate(1/60);
    const moved = center(index);
    const angle = d.rotation - Math.PI * 0.48;
    const expected = new THREE.Vector3(d.x + (Math.cos(angle) - Math.cos(d.rotation)) * d.width / 2,
      (d.y ?? 0) + d.height / 2, d.z + (Math.sin(d.rotation) - Math.sin(angle)) * d.width / 2);
    assert.ok(moved.distanceTo(expected) < 1e-4);
    assert.ok(midway.distanceTo(expected) > 0.02);
    assert.equal(center(still).distanceTo(reference), 0);
    assert.equal(painted.filter(t => t === 'Occupied · Visitor').length, 1);
    assert.ok(texture.version > initialVersion);
    assert.ok(panel.boundingSphere?.containsPoint(moved));
  });
});
