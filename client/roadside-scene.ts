import * as THREE from 'three';
import { BICYCLE_STANDS, GAS_STATIONS, gasStationAt } from '../shared/roadside.ts';
import type { RoadVehicle } from '../shared/road-vehicle.ts';
import type { Vec3 } from '../shared/types.ts';
import { makeSmallRoadVehicle } from './small-road-vehicle.ts';
import type { City } from './world.ts';

export function addRoadsideScenery(city: City): void {
  for (const { name, x, z, side } of GAS_STATIONS) {
    city.box(x, 0.025, z, 11, 0.04, 10.4, '#4b5658');
    for (const offset of [-3, 3]) city.box(x + offset, 0.052, z, 0.1, 0.025, 7, '#d9bd8e');
    for (const offset of [-3.9, 3.9]) city.box(x + side * 5.2, 1.53, z + offset, 0.34, 3.06, 0.34, '#3a4547');
    city.box(x + side * 1.7, 3.18, z, 8.9, 0.28, 8.6, '#354750');
    city.box(x + side * 1.7, 3.36, z, 9, 0.095, 8.7, '#e4a357');
    for (const offset of [-4.22, 4.22]) {
      city.box(x + side * 1.7, 3.09, z + offset, 8.65, 0.065, 0.08, 'street-lantern');
      city.sign(name.toUpperCase(), x + side * 1.7, 3.75, z + offset, 3.85, 0.64, '#46594f',
        offset < 0 ? Math.PI : 0);
    }
    const nozzleX = x + side * 3.8;
    city.box(nozzleX, 0.06, z, 1.14, 0.12, 2.05, '#d7bf9f');
    city.box(nozzleX, 0.77, z, 0.84, 1.46, 0.68, '#ba5536');
    city.box(nozzleX - side * 0.44, 1.15, z, 0.06, 0.34, 0.48, '#242f32');
    city.box(nozzleX - side * 0.48, 1.17, z, 0.023, 0.14, 0.36, 'street-lantern');
  }
  const parked = ['#549f8d', '#bd714c'].map((color) => makeSmallRoadVehicle(false, color, false).exterior);
  for (const { x, z } of BICYCLE_STANDS) {
    city.box(x, 0.025, z, 4.8, 0.035, 3.8, 'pavement');
    for (const side of [-1, 1]) {
      city.box(x + side * 1.9, 0.44, z + 0.45, 0.10, 0.88, 0.10, 'metal');
      const bike = parked[side > 0 ? 1 : 0].clone();
      bike.position.set(x + side * 1.65, 0.03, z + 0.24);
      bike.rotation.y = Math.PI / 2;
      city.scene.add(bike);
    }
    city.box(x, 0.82, z + 0.45, 3.9, 0.11, 0.10, 'metal');
    city.box(x, 1.22, z + 1.34, 0.08, 2.43, 0.08, 'metal');
    city.sign('BORROW A BIKE', x, 2.2, z + 1.24, 2.15, 0.42, '#32635b', Math.PI);
  }
}

const warmLight = '#ffab4e';

function towTruck(side: number) {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: '#df9c50', roughness: 0.66 });
  const steel = new THREE.MeshStandardMaterial({ color: '#3e505a', roughness: 0.61 });
  const glass = new THREE.MeshStandardMaterial({ color: '#779d9f', roughness: 0.24, metalness: 0.2 });
  const signal = new THREE.MeshBasicMaterial({ color: warmLight });
  function box(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material = paint) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  box(0, 0.49, 0, 1.75, 0.50, 2.80);
  box(0, 1.05, 0.66, 1.63, 0.81, 1.31);
  box(0, 1.11, 1.34, 1.33, 0.42, 0.045, glass);
  box(0, 1.51, 0.65, 1.71, 0.15, 1.42);
  box(0, 0.71, -0.72, 1.64, 0.15, 1.42, steel);
  box(0, 0.4, -1.42, 1.73, 0.19, 0.13, steel);
  const bar = box(0, 1.67, 0.33, 0.83, 0.15, 0.17, signal);
  for (const x of [-0.83, 0.83]) for (const z of [-0.84, 0.90]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10).rotateZ(Math.PI / 2), steel);
    wheel.position.set(x, 0.33, z);
    group.add(wheel);
  }
  const hook = box(0, 0.70, -1.90, 0.17, 0.14, 1.16, steel);
  group.rotation.y = side < 0 ? Math.PI : 0;
  return { group, bar, hook };
}

function pumpHose(position: Vec3, heading: number) {
  const station = gasStationAt(position.x, position.z);
  if (!station) return;
  const source = new THREE.Vector3(station.x + station.side * 3.47, 1.08, station.z + 0.20);
  const side = Math.sign((source.x - position.x) * Math.cos(heading) - (source.z - position.z) * Math.sin(heading));
  const target = new THREE.Vector3(
    position.x + side * Math.cos(heading) * 0.92 - Math.sin(heading) * 0.74,
    0.76, position.z - side * Math.sin(heading) * 0.92 - Math.cos(heading) * 0.74,
  );
  const middle = source.clone().lerp(target, 0.52).setY(0.23);
  const path = new THREE.CatmullRomCurve3([source, middle, target]);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(path, 14, 0.045, 6, false),
    new THREE.MeshStandardMaterial({ color: '#333338', roughness: 0.86 }));
  const flow = new THREE.Mesh(new THREE.SphereGeometry(0.077, 8, 6), new THREE.MeshBasicMaterial({ color: warmLight }));
  const spray = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 5),
    new THREE.MeshBasicMaterial({ color: '#e8af63' }), 9);
  spray.frustumCulled = false;
  spray.visible = false;
  const group = new THREE.Group();
  group.add(hose, flow, spray);
  return { group, path, flow, target, spray };
}

export class RoadsideEffects {
  private elapsed = 0;
  private tow?: ReturnType<typeof towTruck>;
  private pump?: ReturnType<typeof pumpHose>;
  private particle = new THREE.Object3D();
  private mode = '';

  constructor(private scene: THREE.Scene) {}

  update(position: Vec3, car: RoadVehicle, dt: number): void {
    const state = car.service;
    const mode = state === 'tow-attach' || state === 'towing' ? 'tow' : state ? 'pump' : '';
    if (mode !== this.mode) {
      this.clear();
      this.mode = mode;
      if (mode === 'tow') this.tow = towTruck(car.towSide ?? 1);
      if (mode === 'pump') this.pump = pumpHose(position, car.heading);
      const group = this.tow?.group ?? this.pump?.group;
      if (group) this.scene.add(group);
    }
    this.elapsed += dt;
    if (this.tow) {
      const distance = (3.65 + 0.8 * Math.max(0, 1 - this.elapsed / 0.7)) * (car.towSide ?? 1);
      this.tow.group.position.set(position.x + Math.sin(car.heading) * distance, position.y,
        position.z + Math.cos(car.heading) * distance);
      this.tow.group.rotation.y = car.heading + (distance < 0 ? Math.PI : 0);
      this.tow.hook.rotation.x = -0.45 * Math.max(0, 1 - this.elapsed / 1.25);
      this.tow.bar.visible = this.elapsed % 0.52 < 0.32;
    }
    if (!this.pump) return;
    const { flow, path, spray, target } = this.pump;
    flow.visible = state === 'fueling';
    flow.position.copy(path.getPoint((this.elapsed * 1.7) % 1));
    spray.visible = state === 'spilling';
    if (spray.visible) {
      for (let i = 0; i < spray.count; i++) {
        const progress = (this.elapsed * 1.8 + i / spray.count) % 1;
        const direction = i * 2.4;
        this.particle.position.set(target.x + Math.cos(direction) * progress * 0.6,
          target.y * (1 - progress * progress), target.z + Math.sin(direction) * progress * 0.6);
        this.particle.updateMatrix();
        spray.setMatrixAt(i, this.particle.matrix);
      }
      spray.instanceMatrix.needsUpdate = true;
    }
  }

  clear(): void {
    const group = this.tow?.group ?? this.pump?.group;
    if (group) {
      group.removeFromParent();
      const materials = new Set<THREE.Material>();
      group.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.geometry.dispose();
        if (child instanceof THREE.InstancedMesh) child.dispose();
        materials.add(child.material as THREE.Material);
      });
      materials.forEach((material) => material.dispose());
    }
    this.tow = this.pump = undefined;
    this.elapsed = 0;
    this.mode = '';
  }
}
