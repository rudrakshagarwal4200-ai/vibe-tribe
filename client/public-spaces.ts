import * as THREE from 'three';
import { PUBLIC_FURNITURE, toWorld, type Building } from '../shared/map.ts';
import { SKY_GARDENS } from '../shared/sky-district.ts';
import type { City } from './world.ts';

function localTools(city: City, building: Building) {
  const box = (x: number, y: number, z: number, width: number, height: number, depth: number, material: string) => {
    const world = toWorld(building, x, y, z);
    city.box(world.x, world.y, world.z, width, height, depth, material, building.rotation);
  };
  const model = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, material: string) => {
    const world = toWorld(building, x, y, z);
    city.add(geometry, city.material(material), new THREE.Vector3(world.x, world.y, world.z),
      new THREE.Euler(0, building.rotation, 0));
  };
  const sign = (text: string, x: number, y: number, z: number, width: number, height: number, color: string, yaw = 0) => {
    const world = toWorld(building, x, y, z);
    city.sign(text, world.x, world.y, world.z, width, height, color, building.rotation + yaw, '700 78px Georgia');
  };
  return { box, model, sign };
}

export function addPublicInterior(city: City, building: Building): void {
  const b = building;
  const { box, model, sign } = localTools(city, b);
  if (b.id === 'clinic') {
    const teal = '#528878';
    const cream = '#dce4d4';
    box(8.3, 1.1, -8.9, 3.1, 0.96, 0.74, '#8eaad0');
    box(8.3, 1.62, -8.9, 3.15, 0.10, 0.80, cream);
    box(8.27, 1.67, -8.71, 0.42, 0.05, 0.31, '#9cafad');
    box(8.25, 1.84, -8.83, 0.05, 0.22, 0.05, '#afb8b4');
    box(9.41, 2.15, -7.6, 0.20, 0.86, 1.75, cream);
    for (const [x, z] of PUBLIC_FURNITURE.dentalChairs) {
      model(new THREE.CylinderGeometry(0.33, 0.43, 0.21, 8), x, 0.17, z, '#5b7171');
      box(x, 0.40, z, 0.26, 0.46, 0.43, '#4d6365');
      box(x, 0.67, z, 0.82, 0.21, 1.25, teal);
      model(new THREE.BoxGeometry(0.79, 0.17, 0.69).rotateX(-0.52), x, 0.85, z + 0.67, teal);
      box(x, 1.01, z + 1.0, 0.47, 0.15, 0.34, '#6b9a89');
      box(x + 0.58, 1.16, z - 0.34, 0.06, 1.08, 0.07, '#9ebfba');
      box(x + 0.32, 1.74, z - 0.34, 0.57, 0.064, 0.068, '#9ebfba');
      box(x + 0.09, 1.69, z - 0.35, 0.34, 0.087, 0.25, 'street-lantern');
    }
    sign('DENTAL CLINIC', 3.085, 2.54, -0.90, 2.24, 0.36, teal, -Math.PI / 2);
    sign('DENTAL CLINIC', 7.05, 2.48, -10.20, 2.63, 0.46, teal);
    for (const x of [-6.3, 6.3]) {
      box(x, 2.82, b.d / 2 + 0.27, 1.32, 1.32, 0.12, '#dddaca');
      box(x, 2.82, b.d / 2 + 0.35, 0.26, 0.93, 0.05, '#9f504d');
      box(x, 2.82, b.d / 2 + 0.36, 0.93, 0.26, 0.05, '#9f504d');
    }
    return;
  }
  if (b.use === 'restaurant') {
    const timber = '#745041';
    const rose = '#a85e46';
    const ivory = '#e9d6ac';
    for (const [x, z] of PUBLIC_FURNITURE.diningTables) {
      box(x, 0.79, z, 1.74, 0.13, 1.24, timber);
      box(x, 0.863, z, 0.49, 0.018, 1.19, rose);
      for (const side of [-1, 1]) {
        box(x + side * 0.62, 0.39, z, 0.12, 0.70, 0.90, timber);
        const seat = z + side * 0.99;
        box(x, 0.42, seat, 0.59, 0.11, 0.52, '#825b42');
        box(x, 0.74, seat + side * 0.25, 0.57, 0.65, 0.081, rose);
        for (const leg of [-1, 1]) box(x + leg * 0.24, 0.24, seat, 0.08, 0.38, 0.42, timber);
        model(new THREE.CylinderGeometry(0.16, 0.16, 0.018, 10), x, 0.875, z + side * 0.39, ivory);
      }
      model(new THREE.CylinderGeometry(0.075, 0.10, 0.15, 8), x, 0.94, z, '#708b56');
      model(new THREE.CylinderGeometry(0.036, 0.04, 0.12, 6), x, 1.06, z, 'house-lantern');
    }
    sign('THE CLOUD TABLE', 0, 2.37, -b.d / 2 + 0.28, 4.2, 0.59, '#825044');
    for (const x of [-4.4, 4.4]) {
      model(new THREE.BoxGeometry(4.2, 0.14, 1.26).rotateX(0.16), x, 2.98, b.d / 2 + 0.67, rose);
      for (let stripe = -3; stripe <= 3; stripe++)
        box(x + stripe * 0.57, 2.78, b.d / 2 + 1.31, 0.27, 0.21, 0.07, stripe % 2 ? rose : ivory);
    }
    return;
  }
  if (!['watch', 'prison', 'airport'].includes(b.use)) return;
  const stone = b.use === 'prison' ? '#7d8469' : '#627e8a';
  const iron = '#414c4e';
  const top = '#d8c9aa';
  box(4.8, 0.56, -1.3, 4.35, 0.97, 0.92, stone);
  box(4.8, 1.105, -1.3, 4.35, 0.11, 0.92, top);
  box(4.8, 0.61, -0.828, 1.95, 0.36, 0.041, iron);
  sign(b.use === 'airport' ? 'FLIGHT INFORMATION' : b.use === 'watch' ? 'PUBLIC DESK' : 'VISITOR RECEPTION',
    4.8, 0.61, -0.794, 1.77, 0.28, iron);
  for (const x of [3.35, 6.25]) {
    box(x, 1.16, -1.31, 0.39, 0.025, 0.30, iron);
    box(x, 1.28, -1.36, 0.13, 0.22, 0.074, iron);
    box(x, 1.52, -1.41, 0.65, 0.37, 0.084, iron);
    box(x, 1.52, -1.459, 0.56, 0.29, 0.026, '#5d7774');
  }
  const front = b.d / 2;
  for (const side of [-1, 1]) {
    box(side * 1.44, 2.56, front + 0.32, 0.28, 0.19, 0.30, iron);
    box(side * 1.44, 2.46, front + 0.34, 0.19, 0.22, 0.23, 'street-lantern');
    box(side * (b.w / 2 - 0.52), 4.48, front + 0.10, 0.52, 2.47, 0.44, stone);
  }
  if (b.use === 'prison') {
    for (const side of [-1, 1]) {
      box(side * (b.w / 2 - 2.8), 7.43, -b.d * 0.16, 2.94, 1.55, 3.15, '#666956');
      model(new THREE.CylinderGeometry(0.25, 2.24, 1.15, 4).rotateY(Math.PI / 4),
        side * (b.w / 2 - 2.8), 8.65, -b.d * 0.16, '#4e5148');
    }
    box(-6.6, 0.58, -7.55, 2.12, 0.16, 0.84, '#615a4b');
    box(-6.6, 0.705, -7.55, 1.99, 0.09, 0.75, '#c0b9a4');
    sign('HOLDING CELL', -6, 2.58, -2.04, 1.9, 0.31, '#5e6451');
    return;
  }
  box(0, 3.45, front + 0.62, b.use === 'airport' ? 11.2 : 7.2, 0.19, 1.35, b.accent);
  box(0, 3.29, front + 1.16, b.use === 'airport' ? 10.75 : 6.75, 0.12, 0.24, top);
  sign(b.use === 'airport' ? 'TERMINAL · DEPARTURES' : 'ISLAND WATCH', 0, 3.98, front + 0.18, 5.5, 0.41, b.accent);
  if (b.use === 'airport') sign('GATE A · UNION AIRFIELD', -5.8, 2.45, -b.d / 2 + 0.25, 5.6, 0.72, '#385c77');
}

export function addPublicSpaces(city: City): void {
  for (const [x, z] of PUBLIC_FURNITURE.pathLamps) city.pathLantern(x, z);
  for (const [x, z] of PUBLIC_FURNITURE.parkTrees) city.tree(x, z);
  for (const [x, z] of PUBLIC_FURNITURE.parkBenches) {
    for (let board = -2; board <= 2; board++)
      city.box(x, 0.47, z + board * 0.109, 2.48, 0.08, 0.091, '#7f5940');
    for (let board = 0; board < 3; board++)
      city.box(x, 0.69 + board * 0.106, z + 0.275, 2.48, 0.088, 0.07, '#835b41');
    for (const side of [-1, 1]) {
      city.box(x + side * 1.04, 0.25, z, 0.12, 0.50, 0.65, 'metal');
      city.box(x + side * 1.04, 0.73, z + 0.275, 0.12, 0.50, 0.095, 'metal');
    }
  }
  const { x, z } = SKY_GARDENS;
  city.cylinder(x, 0.012, z, 2.92, 2.95, 0.05, 'concrete', 8);
  city.cylinder(x, 3.20, z, 2.99, 3.05, 0.22, '#715846', 8);
  city.cylinder(x, 3.89, z, 0.18, 3.08, 1.23, '#487f6c', 8);
  city.cylinder(x, 4.58, z, 0.05, 0.18, 0.26, '#b59054', 8);
  for (const [columnX, columnZ] of PUBLIC_FURNITURE.parkColumns) {
    city.box(columnX, 1.68, columnZ, 0.25, 3.14, 0.25, '#775644');
    city.box(columnX, 0.20, columnZ, 0.44, 0.38, 0.44, 'concrete');
  }
  city.sign('SKY GARDENS', 200, 2.19, -7.65, 2.8, 0.57, '#386557', 0, '700 75px Georgia');
  for (const dx of [-1.41, 1.41]) city.box(200 + dx, 1.16, -7.71, 0.12, 2.31, 0.12, '#715846');

  for (const [tx, tz] of PUBLIC_FURNITURE.parkBeds) {
    city.cylinder(tx, 0.13, tz, 0.77, 0.73, 0.24, '#a99975', 10);
    city.cylinder(tx, 0.254, tz, 0.67, 0.67, 0.026, 'soil', 10);
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.39996;
      const radius = 0.59 * Math.sqrt(i / 9);
      const fx = tx + Math.cos(angle) * radius;
      const fz = tz + Math.sin(angle) * radius;
      const height = 0.13 + (i % 4) * 0.039;
      city.box(fx, 0.25 + height / 2, fz, 0.085, height, 0.085, '#638056');
      city.add(new THREE.IcosahedronGeometry(0.095, 0).scale(1, 0.61, 1),
        city.material(['#dca561','#e3c482','#be7570'][i % 3]),
        new THREE.Vector3(fx, 0.26 + height, fz));
    }
  }
}
