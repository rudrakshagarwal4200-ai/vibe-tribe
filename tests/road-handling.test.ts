import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCarFactory } from '../client/car-model.ts';
import { makeSmallRoadVehicle } from '../client/small-road-vehicle.ts';
import { driveVehicle, steeringLimit, type RoadVehicle } from '../shared/road-vehicle.ts';

const pose = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true });
const car = (speed = 0): RoadVehicle => ({ car: 'npc-car', heading: 0, speed, lights: true });
const keys = (forward: number, right = 0, jump = false) => ({ forward, right, jump });

test('front wheel lock builds at rest without pivoting; forward and reverse trace opposite arcs', () => {
  const p = pose(), v = car();
  driveVehicle(p, v, keys(0, 1), 1 / 30, []);
  assert.ok(v.steer! < 0 && Math.abs(v.steer!) < steeringLimit('car', 0));
  for (let i = 0; i < 30; i++) driveVehicle(p, v, keys(0, 1), 1 / 30, []);
  assert.equal(v.heading, 0); assert.deepEqual(p, pose());
  const reverse = { ...v }, reversedPose = pose();
  for (let i = 0; i < 30; i++) {
    driveVehicle(p, v, keys(1, 1), 1 / 30, []);
    driveVehicle(reversedPose, reverse, keys(-1, 1), 1 / 30, []);
  }
  assert.ok(v.heading < -0.2 && p.x < 0 && p.z > 0);
  assert.ok(reverse.heading > 0.2 && reversedPose.z < 0);
  assert.ok(steeringLimit('car', 14) < steeringLimit('car', 3) / 3);
  for (let i = 0; i < 15; i++) driveVehicle(p, v, keys(0), 1 / 30, []);
  assert.equal(v.steer, 0);
});

test('coasting preserves momentum, brakes stop sooner and a held opposite pedal passes through rest', () => {
  const coasting = car(9), braking = car(9), a = pose(), b = pose();
  for (let i = 0; i < 30; i++) {
    driveVehicle(a, coasting, keys(0), 1 / 30, []);
    driveVehicle(b, braking, keys(0, 0, true), 1 / 30, []);
  }
  assert.ok(coasting.speed > 6 && a.z > b.z + 3);
  assert.equal(braking.speed, 0); assert.equal(braking.braking, true);
  const v = car(2.4), p = pose(); let reachedRest = false;
  for (let i = 0; i < 30; i++) {
    driveVehicle(p, v, keys(-1), 1 / 30, []);
    if (v.speed === 0) reachedRest = true;
    if (v.speed < 0) assert.ok(reachedRest);
  }
  assert.ok(v.speed < -0.5);
});

test('turning controls replay from a JSON snapshot and remain consistent at different frame partitions', () => {
  const p = pose(), v = car();
  for (let i = 0; i < 40; i++) driveVehicle(p, v, keys(1, 0.4), 1 / 30, []);
  const snap = JSON.parse(JSON.stringify({ p, v }));
  const fine = structuredClone(snap), coarse = structuredClone(snap);
  for (let i = 0; i < 24; i++) {
    driveVehicle(p, v, keys(1, -0.6), 1 / 30, []);
    driveVehicle(snap.p, snap.v, keys(1, -0.6), 1 / 30, []);
  }
  for (let i = 0; i < 12; i++) driveVehicle(coarse.p, coarse.v, keys(1, -0.6), 1 / 15, []);
  for (let i = 0; i < 48; i++) driveVehicle(fine.p, fine.v, keys(1, -0.6), 1 / 60, []);
  assert.deepEqual({ p, v }, snap);
  assert.deepEqual(coarse, snap);
  assert.ok(Math.hypot(fine.p.x - p.x, fine.p.z - p.z) < 0.04);
  assert.ok(Math.abs(fine.v.heading - v.heading) < 0.008);
});

test('road rendering shares its geometry, rolls by distance, steers the inside wheel farther and illuminates brake lenses', () => {
  const factory = createCarFactory(), a = factory('#83b5a8'), b = factory('#e3a473');
  const wheels = a.exterior.getObjectByName('Four rolling wheels') as THREE.InstancedMesh;
  assert.equal(wheels.geometry, (b.exterior.getObjectByName('Four rolling wheels') as THREE.InstancedMesh).geometry);
  const brake = a.exterior.getObjectByName('Brake lenses') as THREE.Mesh, dark = brake.material;
  const transform = (index: number) => {
    const m = new THREE.Matrix4();
    wheels.getMatrixAt(index, m);
    return new THREE.Euler().setFromRotationMatrix(m, 'YXZ');
  };
  let draws = 0;
  const lod = a.exterior.children[0] as THREE.LOD;
  lod.levels[0].object.traverse(o => { if (o instanceof THREE.Mesh) draws++; });
  assert.ok(draws <= 7 && wheels.count === 4);
  const proxy = lod.levels[1].object as THREE.Mesh;
  assert.ok(proxy.geometry.getAttribute('position').count / 3 < 650);
  const camera = new THREE.PerspectiveCamera();
  camera.position.z = 80; camera.updateMatrixWorld(); lod.update(camera);
  assert.equal(proxy.visible, true); assert.equal(lod.levels[0].object.visible, false);
  camera.position.z = 4; camera.updateMatrixWorld(); lod.update(camera);
  for (let i = 0; i < 30; i++) a.animate(5, 0.3, true, 0, 1 / 60);
  assert.notEqual(brake.material, dark);
  assert.ok(transform(3).y > transform(2).y && transform(2).y > 0);
  assert.equal(transform(0).y, 0);
  const chassis = a.exterior.getObjectByName('Sprung chassis')!;
  assert.ok(chassis.rotation.z > 0);
  a.animate(4, 0, true, 0.1, 1 / 30);
  assert.ok(transform(0).x > 0.2 && chassis.rotation.x > 0);
  const still = transform(0).x; a.animate(0, 0, false, 0, 1 / 30);
  assert.equal(transform(0).x, still);
  assert.equal(brake.material, dark);
  a.dispose?.(); b.dispose?.();
  for (const scooter of [false, true]) {
    const bike = makeSmallRoadVehicle(scooter, '#c6ad82');
    bike.animate(4, 0.2, false, 0.3, 1 / 30);
    assert.ok(bike.exterior.children[0].rotation.z < 0, 'small vehicles bank inward');
    bike.dispose?.();
  }
});
