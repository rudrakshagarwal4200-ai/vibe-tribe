import * as THREE from 'three';
import { DISTRICT_EVENTS, districtEventTime, type DistrictEvent } from '../shared/district-events.ts';
import { QUEST_ISLAND } from '../shared/quest-island.ts';
import type { Vec3 } from '../shared/types.ts';
import type { City } from './world.ts';

const wood = '#4d3a3d';
const gold = '#ecc58f';
const lilac = '#995dbe';
const stone = '#7b6f7d';

function stringLights(city: City, x: number, z: number, width: number, height: number, cloth: string): void {
  const points = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const y = height - Math.sin(Math.PI * t) * 0.55;
    const point = new THREE.Vector3(x + (t - 0.5) * width, y, z);
    points.push(point);
    if (i % 2 === 1) {
      city.add(new THREE.SphereGeometry(0.10, 7, 6), city.material('street-lantern'), point.clone().add(new THREE.Vector3(0, -0.12, 0)));
      city.add(new THREE.ConeGeometry(0.14, 0.24, 3).rotateX(Math.PI), city.material(i % 4 === 1 ? cloth : gold),
        point.clone().add(new THREE.Vector3(0, -0.32, 0)));
    }
  }
  for (const side of [-1, 1]) city.box(x + side * width / 2, height / 2, z, 0.15, height, 0.15, wood);
  city.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, 0.027, 5, false),
    city.material(wood), new THREE.Vector3());
}

function lanternReach(city: City): void {
  const { x, z } = QUEST_ISLAND;
  city.cylinder(x, 0.018, z, 7.1, 7.1, 0.035, stone, 32);
  city.cylinder(x, 0.037, z, 6.48, 6.48, 0.035, '#9c879c', 32);
  for (let step = 0; step < 3; step++)
    city.box(x, 0.037 + step * 0.002, z + 4 + step * 1.15, 7.4 + step * 1.3, 0.064, 0.85, '#c4ab9b');
  stringLights(city, x, z - 2, 12.4, 4.4, lilac);
  stringLights(city, x, z + 4.7, 11.6, 3.8, '#629785');
  city.sign('LANTERN REACH', x, 3.62, z - 2, 6.0, 0.74, '#4b3962');
  city.sign('QUEST ISLAND', 179, 2.25, -5.3, 3.6, 0.58, '#674a83', -Math.PI / 2);
  for (const [px, pz, shade] of [[-5.0, 0, '#64618a'], [4.9, -3.0, '#ae668a'], [1.3, -5.1, '#527165']] as const) {
    city.cylinder(x + px, 0.14, z + pz, 0.72, 0.59, 0.28, '#997987', 10);
    city.cylinder(x + px, 0.43, z + pz, 0.29, 0.22, 0.43, shade, 8);
    city.cylinder(x + px, 0.7, z + pz, 0.47, 0.27, 0.23, '#c3afb4', 8);
  }
  for (const [px, pz] of [[183, -11], [194, -28], [209, -36], [221, 30], [190, 25]])
    city.pathLantern(px, pz);
}

function party(city: City, event: DistrictEvent): void {
  const { x, z, color } = event;
  city.box(x, 0.02, z + 2.2, 11.3, 0.035, 9.5, '#45404d');
  for (let col = -4; col <= 4; col++) for (let row = -2; row <= 4; row++)
    city.box(x + col * 1.1, 0.044, z + row * 1.1, 1.05, 0.022, 1.05,
      (col + row) % 2 ? '#5d436b' : '#554869');
  city.box(x, 0.12, z - 3.8, 9.8, 0.24, 2.7, '#2c3644');
  city.box(x, 0.72, z - 3.8, 2.2, 1.4, 0.8, '#262732');
  for (const side of [-1, 1]) {
    city.box(x + side * 4.15, 0.9, z - 3.9, 1.05, 1.8, 0.8, '#25242b');
    city.cylinder(x + side * 4.15, 0.86, z - 3.465, 0.32, 0.32, 0.08, color, 16);
  }
  stringLights(city, x, z - 3.7, 11.4, 3.85, color);
  stringLights(city, x, z + 5.8, 12.2, 3.45, '#617bad');
}

function wedding(city: City, event: DistrictEvent): void {
  const { x, z, color } = event;
  city.box(x, 0.018, z + 3.6, 2.25, 0.034, 10.9, '#954f65');
  for (const side of [-1, 1]) {
    for (const offset of [1, 2.9, 4.8, 6.7]) {
      city.box(x + side * 2.6, 0.20, z + offset, 1.95, 0.39, 0.54, '#806263');
      city.box(x + side * 2.6, 0.43, z + offset, 2.05, 0.12, 0.58, '#e3d3bd');
    }
    city.box(x + side * 1.83, 0.98, z - 2.2, 0.19, 1.96, 0.19, '#e7ceb4');
  }
  const arch = Array.from({ length: 17 }, (_, i) => {
    const angle = i * Math.PI / 16;
    return new THREE.Vector3(x + Math.cos(angle) * 1.83, 1.92 + Math.sin(angle) * 1.42, z - 2.2);
  });
  city.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch), 23, 0.095, 8, false),
    city.material('#d1ad92'), new THREE.Vector3());
  for (const [index, point] of arch.entries()) if (index % 2 === 0)
    city.add(new THREE.IcosahedronGeometry(0.19, 1), city.material(index % 4 ? color : '#fff1d8'), point);
  stringLights(city, x, z + 7.8, 8.3, 3.15, color);
}

function fair(city: City, event: DistrictEvent): void {
  const { x, z } = event;
  city.box(x, 0.02, z, 11.6, 0.039, 11.2, 'pavement');
  for (const [i, offset] of [-4.1, 0, 4.1].entries()) {
    const booth = x + offset;
    const color = ['#c96053', '#5c9487', '#696990'][i];
    for (const side of [-1, 1]) {
      city.box(booth + side * 1.37, 1.27, z - 2.5, 0.13, 2.54, 0.17, wood);
      city.box(booth + side * 1.37, 1.27, z - 4.6, 0.13, 2.54, 0.17, wood);
    }
    city.box(booth, 0.52, z - 2.7, 2.8, 1.04, 0.55, wood);
    for (let stripe = 0; stripe < 8; stripe++)
      city.box(booth + (stripe - 3.5) * 0.365, 2.58, z - 3.56, 0.365, 0.10, 2.56, stripe % 2 ? color : '#f3d8ad');
  }
  stringLights(city, x, z + 4.8, 11.6, 3.05, '#ca7553');
}

export class DistrictEvents {
  private lights: { event: DistrictEvent; group: THREE.Group; lanterns: THREE.Mesh[] }[];

  constructor(city: City) {
    lanternReach(city);
    this.lights = DISTRICT_EVENTS.map((event) => {
      if (event.kind === 'party') party(city, event);
      if (event.kind === 'wedding') wedding(city, event);
      if (event.kind === 'fair') fair(city, event);
      city.sign(event.name.toUpperCase(), event.x, 3.56, event.z - 4.9, 5.6, 0.57, '#48394c');
      const group = new THREE.Group();
      group.position.set(event.x, 0, event.z);
      const lanterns = [];
      const geometry = new THREE.SphereGeometry(event.kind === 'party' ? 0.16 : 0.082, 8, 6);
      const material = new THREE.MeshBasicMaterial({ color: event.color, toneMapped: false });
      for (let i = 0; i < 12; i++) {
        const lantern = new THREE.Mesh(geometry, material);
        group.add(lantern);
        lanterns.push(lantern);
      }
      group.visible = false;
      city.scene.add(group);
      return { event, group, lanterns };
    });
  }

  update(time: number, focus: Vec3): void {
    for (const { event, group, lanterns } of this.lights) {
      group.visible = Math.hypot(event.x - focus.x, event.z - focus.z) < 122 && districtEventTime(event, time).live;
      if (!group.visible) continue;
      for (const [index, lantern] of lanterns.entries()) {
        const phase = time / 1440 + index * 0.524;
        if (event.kind === 'party')
          lantern.position.set((index - 5.5) * 0.62, 1.65 + 0.9 * Math.abs(Math.sin(phase * 4)), -3.96);
        else {
          const spread = event.kind === 'lanterns' ? 5.8 : 3.3;
          lantern.position.set(Math.cos(phase) * spread, 1.45 + Math.sin(phase * 0.61) * 0.84, Math.sin(phase) * spread);
        }
      }
    }
  }
}
