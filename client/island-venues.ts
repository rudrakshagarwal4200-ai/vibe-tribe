import * as THREE from 'three';
import {
  ARENA,
  BRAND_ROOMS,
  ISLAND_STREETS,
  MEETUP,
  MEETUP_STALLS,
  BAZAAR_SHOPS,
  SHOWCASE,
  atVenue,
  venueBox,
} from '../shared/island-venues.ts';
import type { Vec3 } from '../shared/types.ts';
import type { AimTarget } from './ui.ts';
import type { City } from './world.ts';

export function islandTarget(position: Vec3): AimTarget | undefined {
  const brand = BRAND_ROOMS.find((room) => atVenue(position, room));
  if (brand)
    return {
      kind: 'island',
      id: brand.id,
      title: brand.name,
      detail: brand.description,
      hint: 'E · Project details',
    };
  const shop = BAZAAR_SHOPS.find((room) => atVenue(position, room));
  if (shop)
    return { kind: 'island', id: shop.id, title: shop.name, detail: shop.category, hint: 'E · Browse shop' };
  const place = [SHOWCASE, ARENA, MEETUP].find((room) => atVenue(position, room, 0.6));
  if (place) return { kind: 'island', id: place.id, title: place.name, detail: '', hint: 'E · Open' };
}

type Room = (typeof BRAND_ROOMS)[number] | (typeof BAZAAR_SHOPS)[number];
function addRoom(city: City, room: Room) {
  const { x, z, width, depth, height, front, color } = room;
  const yaw = front < 0 ? Math.PI : 0;
  for (const box of venueBox(room))
    city.box(box.x, box.y, box.z, box.w, box.h, box.d, box.y > height - 0.3 ? '#222b37' : '#d9c9b1');
  city.box(x, 0.015, z, width, 0.04, depth, 'floor');
  city.box(x, height - 0.82, z + (front * depth) / 2, width + 0.18, 1.29, 0.21, color);
  city.box(x, height - 1.46, z + front * (depth / 2 + 0.65), width + 0.35, 0.12, 1.4, '#222b37');
  city.box(x, height - 1.54, z + front * (depth / 2 + 1.16), width - 0.8, 0.055, 0.07, 'street-lantern');
  for (const side of [-1, 1]) {
    city.box(x + side * (width / 2 - 0.45), 1.37, z + front * (depth / 2), 0.53, 2.72, 0.2, color);
    city.box(x + side * 1.59, 1.23, z + (front * depth) / 2, 0.25, 2.46, 0.2, '#222b37');
    city.box(x + side * (width / 4 + 0.43), 0.66, z - front * (depth / 2 - 0.68), 2.3, 1.28, 0.05, color);
  }
  const label = city.sign(
    room.name,
    x,
    height - 0.77,
    z + front * (depth / 2 + 0.113),
    width - 0.9,
    0.88,
    color,
    yaw,
    '700 96px sans-serif',
  );
  label.material = new THREE.MeshBasicMaterial({ map: (label.material as THREE.MeshStandardMaterial).map });
  const interiorLabel = 'url' in room ? new URL(room.url).hostname.replace('www.', '') : room.category;
  city.sign(
    interiorLabel,
    x,
    2.28,
    z - front * (depth / 2 - 0.34),
    width - 1.1,
    0.62,
    color,
    yaw,
    '700 80px sans-serif',
  );
}

export function addIslandVenues(city: City) {
  for (const [x, z, w, d] of ISLAND_STREETS) {
    city.box(x, 0.031, z, w, 0.04, d, '#4b4e52');
    const eastWest = w > d;
    const length = eastWest ? w : d;
    for (let along = -length / 2 + 2; along < length / 2 - 1; along += 4)
      city.box(
        x + (eastWest ? along : 0),
        0.055,
        z + (eastWest ? 0 : along),
        eastWest ? 1.65 : 0.055,
        0.008,
        eastWest ? 0.055 : 1.65,
        '#b8ae8f',
      );
  }
  for (const room of [...BRAND_ROOMS, ...BAZAAR_SHOPS]) addRoom(city, room);
  for (const x of [-34, -18, -5, 8, 20]) {
    city.pathLantern(x, -278);
    city.box(x, 0.05, -266, 2.5, 0.04, 0.085, '#ba915e');
  }
  for (const z of [
    -251.8, -250.2, -248.6, -247, -245.4, -243.8, -242.2, -240.6, -239, -237.4, -235.8, -234.2, -232.6,
  ])
    city.box(-33, 0.047, z, 4.0, 0.008, 0.55, '#e3dbb9');

  city.box(SHOWCASE.x, 0.09, SHOWCASE.z, SHOWCASE.width, 0.16, SHOWCASE.depth + 1, '#816c58');
  city.box(SHOWCASE.x + 3, 2.52, SHOWCASE.z, 0.4, 4.95, 9.1, '#222b37');
  city.box(SHOWCASE.x + 2.74, 4.83, SHOWCASE.z, 0.14, 0.14, 9.0, 'street-lantern');
  city.sign('BRAND SHOWCASE', SHOWCASE.x + 2.71, 5.25, SHOWCASE.z, 8.9, 0.62, '#694331', -Math.PI / 2);

  city.box(ARENA.x, 0.028, ARENA.z, ARENA.width, 0.05, ARENA.depth, '#314052');
  city.box(ARENA.x, 0.075, ARENA.z, 10.4, 0.045, 8.8, '#8e4a42');
  city.box(ARENA.x, 0.102, ARENA.z, 9.7, 0.028, 8.1, '#d39972');
  city.box(ARENA.x, 0.12, ARENA.z, 9.3, 0.028, 7.7, '#414e62');
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      city.cylinder(ARENA.x + 5.2 * side, 0.87, ARENA.z + end * 4.45, 0.16, 0.21, 1.65, '#2a302f');
      city.box(ARENA.x + 5.2 * side, 1.72, ARENA.z + end * 4.45, 0.26, 0.13, 0.26, 'street-lantern');
    }
    city.pathLantern(ARENA.x - 7 * side, ARENA.z + 6);
  }
  city.sign('TOURNAMENT RING', ARENA.x, 2.25, ARENA.z + 7.1, 6.2, 0.57, '#533b49');

  for (const { x, z, width, depth } of MEETUP_STALLS) {
    city.box(x, 0.035, z, width, 0.055, depth, '#957b64');
    city.box(x, 0.073, z, width - 0.36, 0.033, depth - 0.36, '#514c59');
    city.box(x, 0.097, z + depth / 2 - 0.2, width - 0.5, 0.025, 0.07, 'street-lantern');
  }
  for (const z of [-22, -11, 0]) city.pathLantern(245, z);
  city.sign('MEETUP COMMONS', MEETUP.x, 2.8, MEETUP.z + 12.2, 7.3, 0.72, '#315659');
  city.sign('SOUTHWATCH BAZAAR', -15, 3.2, 192, 8.6, 0.76, '#684858', Math.PI);
  for (const [x, z] of [
    [-16, 194],
    [-34, 213],
    [-9, 225],
    [2, 237],
    [-29, 220],
  ])
    city.pathLantern(x, z);
}
