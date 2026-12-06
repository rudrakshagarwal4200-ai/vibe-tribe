import * as THREE from 'three';
import { venueBox } from '../shared/island-venues.ts';
import { BRAND_ROOMS, SHOWCASE, SHOWCASE_ISLAND, SHOWCASE_PAD, SHOWCASE_STOPS } from '../shared/showcase.ts';
import { turfTile } from './sky-district.ts';
import type { City } from './world.ts';

const stone = '#bfb6a4';
const copper = '#b48755';
const charcoal = '#292d3c';
const grass = '#596e49';

function pavilion(city: City, room: (typeof BRAND_ROOMS)[number]): void {
  const { x, y, z, width: w, depth: d, height: h, front, style, color } = room;
  const facade = d / 2;
  const bay = facade + 0.16;
  const box = (
    dx: number,
    dy: number,
    dz: number,
    width: number,
    height: number,
    depth: number,
    material: string,
  ) => city.box(x + dx * front, y + dy, z + dz * front, width, height, depth, material);
  const roof = (width: number, depth: number, lift: number, material: string) =>
    box(0, h + lift / 2, 0, width, lift, depth, material);
  const ribs = (locations: readonly number[], height: number, depth = 0.3) => {
    for (const side of locations) box(side, height / 2, bay, 0.37, height, depth, color);
  };
  const gable = (rise: number, material: string) => {
    const profile = new THREE.Shape()
      .moveTo(-w / 2 - 0.32, 0)
      .lineTo(w / 2 + 0.32, 0)
      .lineTo(0, rise)
      .closePath();
    const geometry = new THREE.ExtrudeGeometry(profile, { depth: d + 0.72, bevelEnabled: false });
    geometry.translate(0, 0, -(d + 0.72) / 2);
    city.add(geometry, city.material(material), new THREE.Vector3(x, y + h - 0.05, z));
  };

  for (const wall of venueBox(room)) {
    const roofSlab = wall.y > y + h - 0.3 && wall.h < 0.5;
    city.box(wall.x, wall.y, wall.z, wall.w, wall.h, wall.d, roofSlab ? charcoal : stone);
  }
  box(0, 0.25, -facade - 0.035, w + 0.13, 0.48, 0.17, '#837968');
  box(0, h - 0.37, -facade - 0.031, w + 0.1, 0.27, 0.17, color);
  const rearGlass = (dx: number, height: number, width: number, paneHeight: number, glass: string) => {
    box(dx, height, -facade - 0.09, width + 0.28, paneHeight + 0.26, 0.17, charcoal);
    box(dx, height, -facade - 0.2, width, paneHeight, 0.07, glass);
  };
  if (style === 'retreat') {
    rearGlass(0, 2.16, w * 0.61, 1.93, '#917b9d');
    box(0, 1.56, -facade - 0.26, w * 0.58, 0.53, 0.075, '#567a69');
    box(w * 0.15, 2.62, -facade - 0.26, 0.44, 0.44, 0.08, '#d7ac72');
  } else if (style === 'gallery' || style === 'canvas') {
    for (const column of [-1, 0, 1])
      rearGlass(
        column * w * 0.25,
        2.28,
        w * 0.17,
        1.8 + Math.abs(column) * 0.38,
        column === 0 ? '#a6bbc0' : color,
      );
  } else if (style === 'archive') {
    for (const dx of [-3.65, 0, 3.65]) rearGlass(dx, 2.68, 1.18, 2.42, '#b98d60');
    for (const dx of [-5.12, -1.83, 1.83, 5.12]) box(dx, 2.55, -facade - 0.13, 0.47, 4.68, 0.38, '#9f8c78');
  } else if (style === 'workshop') {
    rearGlass(-w * 0.21, 2.14, w * 0.33, 1.6, '#8a9e9b');
    rearGlass(w * 0.21, 2.14, w * 0.33, 1.6, '#8a9e9b');
    for (const dx of [-w * 0.21, w * 0.21]) box(dx, 2.14, -facade - 0.26, 0.13, 1.76, 0.075, charcoal);
  } else if (style === 'exchange' || style === 'launch') {
    for (const column of [-1, 1]) rearGlass(column * w * 0.29, 2.68, 0.83, 2.73, '#6f9b9b');
    box(0, 2.8, -facade - 0.13, 0.42, 3.75, 0.32, color);
    box(0, 4.37, -facade - 0.33, 0.17, 0.25, 0.11, 'street-lantern');
  } else {
    rearGlass(0, 2.45, w * 0.57, 1.22, color);
    for (const dx of [-w * 0.13, w * 0.13]) box(dx, 2.45, -facade - 0.26, 0.14, 1.31, 0.078, charcoal);
  }
  box(0, 0.025, 0, w, 0.05, d, 'floor');
  box(0, 0.026, facade + 2.1, 3.1, 0.038, 4.3, 'pavement');
  box(0, (3.05 + h) / 2, facade - 0.15, w, h - 3.05, 0.31, color);
  box(0, 3.03, bay, 3.0, 0.16, 0.34, copper);
  for (const side of [-1, 1]) {
    box(side * 1.47, 1.47, bay, 0.22, 2.94, 0.34, charcoal);
    box(side * (w / 2 - 1.12), 2.09, bay, 1.38, 1.32, 0.1, charcoal);
    box(side * (w / 2 - 1.12), 2.09, bay + 0.07, 1.08, 0.96, 0.05, color);
  }
  switch (style) {
    case 'canvas':
      for (let i = 0; i < 3; i++)
        box(
          ((i - 1) * w) / 3,
          h + (i + 1) * 0.24,
          0,
          w / 3 + 0.12,
          (i + 1) * 0.48,
          d + 0.58,
          i === 1 ? color : charcoal,
        );
      break;
    case 'launch':
      roof(w + 0.58, d + 0.58, 0.38, charcoal);
      box(3.2, h + 1.17, -2.3, 1.1, 2.34, 2.9, color);
      box(3.2, h + 2.49, -2.3, 0.16, 0.35, 0.16, 'street-lantern');
      ribs([-w / 2 + 0.41, w / 2 - 0.41], h, 0.64);
      break;
    case 'broadcast':
      roof(w + 0.84, d + 0.78, 0.34, charcoal);
      box(0, 3.35, facade + 0.8, w + 0.2, 0.46, 1.9, color);
      box(0, 3.13, facade + 1.68, w - 0.4, 0.08, 0.11, 'street-lantern');
      box(0, h + 0.67, -d / 4, w * 0.58, 1.04, 0.59, charcoal);
      break;
    case 'training':
      gable(1.26, '#425a42');
      box(0, 3.32, facade + 0.66, w - 1.1, 0.23, 1.6, charcoal);
      break;
    case 'commons':
      roof(w + 1.03, d + 1.2, 0.4, copper);
      roof(w * 0.66, d * 0.64, 1.32, charcoal);
      ribs([-w / 2 + 0.55, -w / 3, w / 3, w / 2 - 0.55], 4.2, 0.61);
      break;
    case 'retreat':
      roof(w + 1.35, d + 1.44, 0.35, '#534b42');
      roof(w * 0.77, d * 0.76, 0.83, color);
      roof(w * 0.49, d * 0.51, 1.19, '#534b42');
      box(0, 3.32, facade + 0.6, w + 0.54, 0.15, 1.45, '#98664f');
      break;
    case 'gallery':
      for (const side of [-1, 1]) {
        box(side * (w / 4), h + 0.32, -0.22, w / 2, 0.64, d + 0.52, side < 0 ? charcoal : color);
        box(side * (w / 4), h + 0.69, -0.22, w * 0.39, 0.12, d * 0.72, '#7f9d9c');
      }
      break;
    case 'exchange':
      roof(w + 0.41, d + 0.43, 0.35, charcoal);
      ribs([-w / 2 + 0.4, -w / 2 + 1, w / 2 - 1, w / 2 - 0.4], h, 0.4);
      box(0, h + 0.72, 0, 2.72, 1.45, 2.65, color);
      box(0, h + 1.7, 0, 0.14, 0.52, 0.14, copper);
      break;
    case 'workshop':
      gable(2.1, '#586173');
      box(-w / 2 + 1.6, h + 1.12, -d / 3, 0.67, 2.24, 0.7, color);
      ribs([-w / 2 + 0.42, w / 2 - 0.42], h, 0.49);
      break;
    case 'archive':
      gable(1.64, '#97704e');
      box(0, h - 0.3, facade + 0.48, w + 0.61, 0.43, 1.24, copper);
      ribs([-w / 2 + 0.57, -w / 3, w / 3, w / 2 - 0.57], h - 0.46, 0.73);
      break;
  }
  city.sign(room.name, x, y + 4.0, z + front * (bay + 0.04), w - 1.05, 0.8, color, front === 1 ? 0 : Math.PI);
  city.sign(
    new URL(room.url).hostname.replace(/^www\./, ''),
    x,
    y + 3.1,
    z - front * (facade - 0.31),
    w - 1.25,
    0.56,
    color,
    front === 1 ? 0 : Math.PI,
  );
}

export function addShowcaseIsland(city: City): void {
  const { radius, y } = SHOWCASE_ISLAND;
  const terrain = new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2);
  city.add(turfTile(terrain), city.material('grass-field'), new THREE.Vector3(0, y, 0));
  const strata = [
    [radius, 50.2, 1.6, '#777658'],
    [50.2, 44.3, 3.3, '#887b63'],
    [44.3, 34.6, 4.8, '#716b62'],
    [34.6, 22.2, 6.25, '#6b6371'],
    [22.2, 3.4, 5.2, '#545266'],
  ] as const;
  let surface = y - 0.02;
  for (const [upper, lower, depth, color] of strata) {
    const geometry = new THREE.CylinderGeometry(upper, lower, depth, 48, 1, false, 0);
    city.add(geometry, city.material(color), new THREE.Vector3(0, surface - depth / 2, 0));
    surface -= depth;
  }
  city.box(0, y + 0.013, 0, 91, 0.035, 10, 'pavement');
  city.box(SHOWCASE_PAD.x, y + 0.009, 28.5, 5.5, 0.029, 57, 'pavement');
  city.box(0, y + 0.014, 0, 89, 0.039, 0.12, copper);
  for (const room of BRAND_ROOMS) pavilion(city, room);

  for (let index = 0; index < 68; index++) {
    const angle = (index * Math.PI * 2) / 68;
    const x = Math.cos(angle) * (radius - 0.92);
    const z = Math.sin(angle) * (radius - 0.92);
    if (Math.abs(x - SHOWCASE_PAD.x) < 4.6 && z > 47) continue;
    city.box(x, y + 0.2, z, 4.74, 0.37, 0.43, '#8f806a', -angle - Math.PI / 2);
    city.box(x, y + 0.74, z, 4.74, 0.12, 0.21, charcoal, -angle - Math.PI / 2);
    if (index % 2 === 0) city.box(x, y + 0.53, z, 0.24, 0.52, 0.23, copper);
  }
  for (const x of [-26, -9, 9, 26])
    for (const z of [-4.2, 4.2]) {
      city.box(x, y + 0.24, z, 2.1, 0.46, 0.7, stone);
      city.box(x, y + 0.64, z, 1.93, 0.53, 0.57, grass);
      city.box(x, y + 0.94, z, 0.12, 0.22, 0.12, 'street-lantern');
    }
  city.sign('PROJECT HOUSES', SHOWCASE_PAD.x - 3.6, y + 1.45, 38, 2.65, 0.38, charcoal);
  for (const x of [SHOWCASE_PAD.x - 4.55, SHOWCASE_PAD.x - 2.65])
    city.box(x, y + 0.65, 37.96, 0.1, 1.28, 0.1, charcoal);
  for (const stop of SHOWCASE_STOPS) {
    const upper = stop.y > 0;
    city.box(
      stop.x,
      stop.y + 0.015,
      stop.z,
      SHOWCASE_PAD.width,
      0.049,
      upper ? SHOWCASE_PAD.depth : 7.4,
      charcoal,
    );
    if (upper)
      city.box(stop.x, stop.y - 0.48, stop.z, SHOWCASE_PAD.width, 0.76, SHOWCASE_PAD.depth, '#706155');
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        city.box(stop.x + side * 3.38, stop.y + 0.024, stop.z + end * 2.84, 0.83, 0.058, 0.16, copper);
        city.box(stop.x + side * 3.75, stop.y + 0.026, stop.z + end * 2.51, 0.16, 0.063, 0.82, copper);
      }
    city.sign(
      upper ? 'UNION DISTRICT SHUTTLE' : 'BRAND SHOWCASE SHUTTLE',
      stop.x,
      stop.y + 2.35,
      stop.z + 3.55,
      5.2,
      0.55,
      charcoal,
      Math.PI,
    );
  }

  city.box(SHOWCASE.x, y + 0.07, SHOWCASE.z, SHOWCASE.width, 0.12, SHOWCASE.depth, '#816c58');
  city.box(SHOWCASE.x + 3, y + 2.52, SHOWCASE.z, 0.4, 4.95, 9.1, charcoal);
  city.box(SHOWCASE.x + 2.74, y + 4.83, SHOWCASE.z, 0.14, 0.14, 9.0, 'street-lantern');
  city.sign('BRAND SHOWCASE', SHOWCASE.x + 2.71, y + 5.25, SHOWCASE.z, 8.9, 0.62, '#694331', -Math.PI / 2);
}
