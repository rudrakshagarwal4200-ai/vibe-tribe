import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoadModel } from './car-model.ts';

type Point = [number, number, number];
type Parts = THREE.BufferGeometry[];
const rubber = '#272e32', steel = '#bec9c8', darkSteel = '#515d60', saddle = '#704e3f';
const amber = '#ffc25c', skin = '#b98265', jacket = '#535a78', jeans = '#37404e';
const surface = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
const headlight = new THREE.MeshBasicMaterial({ color: '#fff2c7' });
const axisY = new THREE.Vector3(0, 1, 0);
const fullTurn = Math.PI * 2;

function part(parts: Parts, geometry: THREE.BufferGeometry, color: string, pos: Point) {
  const tint = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const rgb = new Float32Array(count * 3);
  for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  geometry.translate(...pos);
  parts.push(geometry);
}

function box(parts: Parts, pos: Point, size: Point, color: string) {
  part(parts, new THREE.BoxGeometry(...size), color, pos);
}

function oval(parts: Parts, pos: Point, size: Point, color: string) {
  part(parts, new THREE.SphereGeometry(1, 10, 6).scale(...size), color, pos);
}

function tube(parts: Parts, a: Point, b: Point, radius: number, color: string) {
  const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const geo = new THREE.CylinderGeometry(radius, radius, axis.length(), 7);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axisY, axis.normalize()));
  part(parts, geo, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
}

function ring(parts: Parts, pos: Point, radius: number, width: number, color: string, segments = 24) {
  part(parts, new THREE.TorusGeometry(radius, width, 6, segments).rotateY(Math.PI / 2), color, pos);
}

function bake(name: string, parts: Parts) {
  const geometry = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.name = name;
  return mesh;
}

type SmallRoadModel = RoadModel & { roll(speed: number, dt: number): void; dispose(): void };

export function makeSmallRoadVehicle(scooter: boolean, color: string, withRider = true): SmallRoadModel {
  const exterior = new THREE.Group();
  exterior.name = scooter ? 'scooter' : 'bicycle';
  const chassis: Parts = [], forkParts: Parts = [];
  const rim = scooter ? 0.13 : 0.285;
  const radius = rim + (scooter ? 0.043 : 0.031);
  const axle = scooter ? 0.54 : 0.57;
  const gripY = scooter ? 1.09 : 1.05, gripZ = scooter ? 0.43 : 0.4;
  const crankY = 0.36, crankZ = -0.025, arm = 0.155;
  const hipY = 0.95, hipZ = -0.215;
  const wheels: THREE.Mesh[] = [];

  for (const end of [-1, 1]) {
    const parts: Parts = [];
    ring(parts, [0, 0, 0], rim, radius - rim, rubber);
    ring(parts, [0, 0, 0], rim - 0.02, 0.012, steel);
    tube(parts, [-0.04, 0, 0], [0.04, 0, 0], scooter ? 0.085 : 0.03, darkSteel);
    if (!scooter) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * fullTurn;
        tube(parts, [i % 2 ? 0.027 : -0.027, 0, 0],
          [0, Math.sin(a) * (rim - 0.02), Math.cos(a) * (rim - 0.02)], 0.005, steel);
      }
      box(parts, [0, 0.13, 0.13], [0.022, 0.036, 0.085], amber);
    }
    const wheel = bake(end > 0 ? 'front-wheel' : 'rear-wheel', parts);
    wheel.position.set(0, radius, end * axle);
    wheels.push(wheel);
    exterior.add(wheel);
  }

  tube(forkParts, [0, 0.73, 0.46], [0, gripY, gripZ], scooter ? 0.035 : 0.024, steel);
  tube(forkParts, [-0.29, gripY, gripZ], [0.29, gripY, gripZ], 0.018, steel);
  for (const side of [-1, 1]) {
    tube(forkParts, [side * 0.19, gripY, gripZ], [side * 0.3, gripY, gripZ], 0.026, rubber);
    tube(forkParts, [side * 0.045, radius, axle], [side * 0.025, 0.75, 0.46], 0.02, color);
  }
  if (scooter) {
    box(chassis, [0, 0.18, -0.08], [0.26, 0.075, 0.84], color);
    box(chassis, [0, 0.224, -0.085], [0.22, 0.016, 0.69], rubber);
    tube(chassis, [0, 0.2, 0.29], [0, 0.78, 0.46], 0.035, color);
  } else {
    const crank: Point = [0, crankY, crankZ], post: Point = [0, 0.76, -0.2];
    tube(chassis, post, crank, 0.033, color);
    tube(chassis, [0, 0.71, -0.18], [0, 0.81, 0.45], 0.033, color);
    tube(chassis, crank, [0, 0.7, 0.47], 0.042, color);
    tube(chassis, [0, 0.7, 0.47], [0, 0.84, 0.445], 0.039, color);
    tube(chassis, post, [0, 0.872, -0.235], 0.022, steel);
    oval(chassis, [0, 0.87, -0.229], [0.106, 0.041, 0.144], saddle);
    for (const side of [-1, 1]) {
      const rear: Point = [side * 0.067, radius, -axle];
      tube(chassis, rear, post, 0.017, color);
      tube(chassis, rear, [side * 0.061, crankY, crankZ], 0.02, color);
    }
    // The chain runs along the right side of the frame, between the two sprockets.
    ring(chassis, [-0.076, radius, -axle], 0.047, 0.01, darkSteel, 14);
    for (const side of [-1, 1])
      tube(chassis, [-0.078, radius + side * 0.047, -axle],
        [-0.078, crankY + side * 0.096, crankZ], 0.008, darkSteel);
  }

  let crank: THREE.Mesh | undefined;
  const legs: { side: number; pedal: THREE.Mesh; thigh?: THREE.Mesh; shin?: THREE.Mesh }[] = [];
  if (!scooter) {
    const parts: Parts = [];
    tube(parts, [-0.11, 0, 0], [0.11, 0, 0], 0.022, steel);
    ring(parts, [-0.078, 0, 0], 0.096, 0.014, steel, 18);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      tube(parts, [-0.078, 0, 0], [-0.078, 0.09 * Math.sin(a), 0.09 * Math.cos(a)], 0.01, steel);
    }
    for (const side of [-1, 1]) {
      tube(parts, [side * 0.105, 0, 0], [side * 0.125, side * arm, 0], 0.018, steel);
      tube(parts, [side * 0.125, side * arm, 0], [side * 0.187, side * arm, 0], 0.014, darkSteel);
      const pedalParts: Parts = [];
      box(pedalParts, [0, 0, 0], [0.131, 0.033, 0.113], rubber);
      for (const end of [-1, 1]) {
        box(pedalParts, [0, 0, end * 0.057], [0.103, 0.019, 0.01], amber);
        box(pedalParts, [0, 0.02, end * 0.036], [0.122, 0.009, 0.012], darkSteel);
      }
      if (withRider) {
        oval(pedalParts, [0, 0.061, -0.012], [0.058, 0.048, 0.106], '#ede5d4');
        box(pedalParts, [0, 0.029, -0.014], [0.11, 0.015, 0.185], '#805c44');
      }
      const name = side > 0 ? 'left' : 'right';
      const pedal = bake(name + '-pedal', pedalParts);
      exterior.add(pedal);
      const limb = (radius: number, name: string) => {
        const parts: Parts = [];
        part(parts, new THREE.CylinderGeometry(radius * 0.84, radius, 1, 8), jeans, [0, 0, 0]);
        const mesh = bake(name, parts);
        exterior.add(mesh);
        return mesh;
      };
      legs.push({ side, pedal,
        thigh: withRider ? limb(0.07, name + '-thigh') : undefined,
        shin: withRider ? limb(0.053, name + '-shin') : undefined });
    }
    crank = bake('drive-crank', parts);
    crank.position.set(0, crankY, crankZ);
    exterior.add(crank);
  }

  if (withRider) {
    const h = scooter ? 1.03 : hipY, z = scooter ? -0.16 : hipZ;
    const shoulder: Point = [0, h + 0.315, scooter ? -0.1 : -0.017];
    tube(chassis, [0, h + 0.03, z], shoulder, 0.135, jacket);
    oval(chassis, [0, h + 0.01, z], [0.17, 0.095, 0.102], jeans);
    const headZ = shoulder[2] + 0.046;
    oval(chassis, [0, h + 0.49, headZ], [0.11, 0.134, 0.108], skin);
    oval(chassis, [0, h + 0.558, headZ - 0.012], [0.13, 0.091, 0.143], color);
    for (const side of [-1, 1]) {
      const elbow: Point = [side * 0.205, h + 0.17, 0.161];
      const hand: Point = [side * 0.243, gripY + 0.024, gripZ - 0.004];
      tube(chassis, [side * 0.108, shoulder[1], shoulder[2]], elbow, 0.057, jacket);
      tube(chassis, elbow, hand, 0.037, skin);
      oval(chassis, hand, [0.045, 0.032, 0.042], skin);
      if (scooter) {
        const x = side * 0.086, footZ = side * 0.155 - 0.11;
        const knee: Point = [x, 0.64, footZ + 0.065];
        tube(chassis, [x, h, z], knee, 0.067, jeans);
        tube(chassis, knee, [x, 0.315, footZ], 0.051, jeans);
        oval(chassis, [x, 0.267, footZ + 0.035], [0.057, 0.041, 0.107], '#ede5d4');
      }
    }
  }
  box(forkParts, [0, gripY - 0.075, gripZ + 0.053], [0.081, 0.063, 0.074], darkSteel);
  box(chassis, [0, scooter ? 0.242 : 0.656, scooter ? -0.52 : -0.36], [0.072, 0.04, 0.046], '#e76554');
  const frame = bake('frame', chassis);
  const forkFinish = bake('fork', forkParts);
  exterior.add(frame, forkFinish);
  const light = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.047, 0.012), headlight);
  light.position.set(0, gripY - 0.075, gripZ + 0.094);
  light.name = 'headlight';

  function alignLeg(mesh: THREE.Mesh, x: number, y1: number, z1: number, y2: number, z2: number) {
    mesh.position.set(x, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
    mesh.rotation.x = Math.atan2(z2 - z1, y2 - y1);
    mesh.scale.y = Math.hypot(y2 - y1, z2 - z1);
  }
  let phase = 0.85;
  function pedalPose() {
    if (!crank) return;
    crank.rotation.x = phase;
    const dy = arm * Math.cos(phase), dz = arm * Math.sin(phase);
    for (const { side, pedal, thigh, shin } of legs) {
      const x = side * 0.178, py = crankY + side * dy, pz = crankZ + side * dz;
      pedal.position.set(x, py, pz);
      if (!thigh || !shin) continue;
      // Solve a two-link leg in the bicycle's sagittal plane with the knee facing forward.
      const ay = py + 0.094, az = pz - 0.047;
      const y = ay - hipY, z = az - hipZ, length = Math.hypot(y, z);
      const bend = Math.sqrt(Math.max(0, 0.367 ** 2 - (length / 2) ** 2)) / length;
      const ky = hipY + y / 2 + z * bend, kz = hipZ + z / 2 - y * bend;
      alignLeg(thigh, x, hipY, hipZ, ky, kz);
      alignLeg(shin, x, ky, kz, ay, az);
    }
  }
  pedalPose();
  const bank = new THREE.Group(), fork = new THREE.Group();
  if (withRider) {
    bank.name = 'rider-and-frame';
    fork.name = 'steering';
    fork.position.set(0, radius, axle);
    for (const item of [wheels[1], forkFinish, light]) {
      item.position.sub(fork.position);
      fork.add(item);
    }
    bank.add(...exterior.children, fork);
    exterior.add(bank);
  } else {
    // The six parked bicycles never animate; all their detail costs one draw call per bicycle.
    const parts = exterior.children.map((child) => {
      const mesh = child as THREE.Mesh;
      mesh.updateMatrix();
      return mesh.geometry.applyMatrix4(mesh.matrix);
    });
    exterior.clear();
    exterior.add(bake('parked-frame', parts));
    light.geometry.dispose();
  }
  function rollDistance(distance: number) {
    if (!withRider || distance === 0) return;
    const spin = distance / radius;
    for (const wheel of wheels) wheel.rotation.x = (wheel.rotation.x + spin) % fullTurn;
    if (crank) {
      phase = (phase + spin / 2.65) % fullTurn;
      pedalPose();
    }
  }
  return {
    exterior,
    lights(on: boolean) { light.visible = on; },
    roll(speed: number, dt: number) { if (dt > 0) rollDistance(speed * dt); },
    animate(speed, steer, _braking, distance, dt) {
      if (!withRider || dt <= 0) return;
      const ease = 1 - Math.exp(-11 * dt);
      fork.rotation.y += (steer - fork.rotation.y) * ease;
      const load = speed * speed * Math.tan(fork.rotation.y) / (2 * axle);
      const tilt = -THREE.MathUtils.clamp(Math.atan2(load, 9.81), -0.38, 0.38);
      bank.rotation.z += (tilt - bank.rotation.z) * ease;
      if (speed !== 0) rollDistance(distance);
    },
    dispose() {
      exterior.traverse((child) => {
        if (child instanceof THREE.Mesh) child.geometry.dispose();
      });
    },
  };
}
