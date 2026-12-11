import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh } from 'three';
import { LocalVehiclePose } from '../client/vehicle-pose.ts';
import { makeSmallRoadVehicle } from '../client/small-road-vehicle.ts';
import type { RoadVehicle } from '../shared/road-vehicle.ts';

test('rider feet follow opposed level pedals, wheels reverse and the stopped bicycle holds its pose', () => {
  const bike = makeSmallRoadVehicle(false, '#62988a');
  const mesh = (name: string) => {
    const obj = bike.exterior.getObjectByName(name);
    assert.ok(obj instanceof Mesh, name);
    return obj;
  };
  const left = mesh('left-pedal'), right = mesh('right-pedal'), wheel = mesh('front-wheel'), crank = mesh('drive-crank');
  const start = left.position.clone();
  const checkAttachments = () => {
    assert.ok(left.position.x > 0.15 && right.position.x < -0.15);
    assert.ok(Math.abs(left.position.y + right.position.y - 2 * crank.position.y) < 0.000001);
    assert.ok(Math.abs(left.position.z + right.position.z - 2 * crank.position.z) < 0.000001);
    for (const [name, pedal] of [['left', left], ['right', right]] as const) {
      assert.equal(pedal.rotation.x, 0);
      const shin = mesh(name + '-shin');
      assert.ok(Math.abs(shin.position.y + Math.cos(shin.rotation.x) * shin.scale.y / 2 -
        (pedal.position.y + 0.094)) < 0.000001);
      assert.ok(Math.abs(shin.position.z + Math.sin(shin.rotation.x) * shin.scale.y / 2 -
        (pedal.position.z - 0.047)) < 0.000001);
    }
  };
  checkAttachments();
  for (let frame = 0; frame < 60; frame++) { bike.roll(3, 1 / 60); checkAttachments(); }
  assert.ok(left.position.distanceTo(start) > 0.15);
  const stopped = left.position.clone(), stoppedSpin = wheel.rotation.x;
  bike.roll(0, 0.1);
  assert.ok(left.position.equals(stopped));
  assert.equal(wheel.rotation.x, stoppedSpin);
  bike.roll(-3, 1 / 60);
  assert.ok(wheel.rotation.x < stoppedSpin);
  bike.dispose();
});

test('a parked rental bike batches every component into a single draw', () => {
  const bike = makeSmallRoadVehicle(false, '#62988a', false);
  assert.equal(bike.exterior.children.length, 1);
  assert.ok(bike.exterior.getObjectByName('parked-frame') instanceof Mesh);
  bike.dispose();
});

test('local bike motion and turning advance at display cadence across physics ticks and packet corrections', () => {
  const p = { x: 0, y: 0, z: 0 };
  const v: RoadVehicle = { car: 'district-bicycle', heading: 0, speed: 6, lights: true };
  const pose = new LocalVehiclePose();
  pose.reconcile(p, undefined, p, v);
  const frame = 1 / 120, dz = v.speed * frame;
  let last = 0, lastYaw = 0;
  for (let step = 0; step < 10; step++) {
    pose.beforeStep(p, v);
    p.z += v.speed / 30;
    v.heading += 0.04;
    for (let sub = 1; sub <= 4; sub++) {
      const at = pose.at(p, v, sub / 4, frame);
      assert.ok(Math.abs(at.z - last - dz) < 0.000001);
      assert.ok(Math.abs(at.heading - lastYaw - 0.01) < 0.000001);
      last = at.z; lastYaw = at.heading;
    }
  }
  const corrected = { ...p, x: 0.18 };
  pose.reconcile(p, v, corrected, v);
  assert.ok(Math.abs(pose.at(corrected, v, 1, 0).x) < 0.000001);
  for (let i = 0; i < 60; i++) pose.at(corrected, v, 1, frame);
  assert.ok(Math.abs(pose.sample.x - 0.18) < 0.001);
  const teleported = { ...p, x: 30 };
  pose.reconcile(corrected, v, teleported, v);
  assert.equal(pose.at(teleported, v, 0, frame).x, 30);
  const wrapped = { ...v, heading: Math.PI - 0.03 };
  pose.beforeStep(teleported, wrapped);
  assert.ok(Math.abs(pose.at(teleported, { ...wrapped, heading: -Math.PI + 0.03 }, 0.5, 0).heading - Math.PI) < 0.000001);
});
