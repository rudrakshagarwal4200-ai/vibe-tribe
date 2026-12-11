import * as THREE from 'three';
import { buildPavilion } from './pavilions.ts';
import { pavilionMaterials } from './pavilion-materials.ts';
import { addShowcaseCliff } from './showcase-cliff.ts';
import { addShowcaseGarden } from './showcase-garden.ts';
import { BRAND_ROOMS, SHOWCASE, SHOWCASE_ISLAND, SHOWCASE_PAD, SHOWCASE_PAD_FLOORS, SHOWCASE_SHAFT, SHOWCASE_STOPS } from '../shared/showcase.ts';
import { turfTile } from './sky-district.ts';
import type { City } from './world.ts';

const copper = '#b48755';
const charcoal = '#292d3c';

export function addShowcaseIsland(city: City): void {
  const { radius, y } = SHOWCASE_ISLAND;
  const terrain = new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2);
  city.add(turfTile(terrain), city.material('grass-field'), new THREE.Vector3(0, y, 0));
  addShowcaseCliff(city, radius, y);
  city.box(0, y + 0.013, 0, 91, 0.035, 10, 'pavement');
  const walkwayEnd = SHOWCASE_PAD.z - SHOWCASE_PAD.depth / 2;
  city.box(SHOWCASE_PAD.x, y + 0.009, walkwayEnd / 2, 5.5, 0.029, walkwayEnd, 'pavement');
  city.box(0, y + 0.014, 0, 89, 0.039, 0.12, copper);
  const finishes = pavilionMaterials();
  for (const [index, room] of BRAND_ROOMS.entries()) {
    buildPavilion(city, room, index, finishes);
    const front = room.depth / 2 + 0.16;
    city.box(room.x, room.y + 2.94, room.z + room.front * (front + 0.14),
      1.83, 0.045, 0.09, 'house-lantern');
    city.lamps.add(room.x, room.y + 2.86, room.z + room.front * (front + 0.23));
  }

  for (let index = 0; index < 68; index++) {
    const angle = (index * Math.PI * 2) / 68;
    const x = Math.cos(angle) * (radius - 0.92);
    const z = Math.sin(angle) * (radius - 0.92);
    if (Math.abs(x - SHOWCASE_PAD.x) < 4.6 && z > 47) continue;
    city.box(x, y + 0.2, z, 4.74, 0.37, 0.43, '#8f806a', -angle - Math.PI / 2);
    city.box(x, y + 0.74, z, 4.74, 0.12, 0.21, charcoal, -angle - Math.PI / 2);
    if (index % 2 === 0) city.box(x, y + 0.53, z, 0.24, 0.52, 0.23, copper);
  }
  addShowcaseGarden(city);
  // Low bollards light the promenade between the coastal planting beds.
  for (const x of [-26, -9, 9, 26]) for (const z of [-4.2, 4.2]) {
    city.cylinder(x, y + 0.46, z, 0.08, 0.12, 0.92, 'metal', 8);
    city.box(x, y + 0.94, z, 0.12, 0.22, 0.12, 'street-lantern');
    city.lamps.add(x, y + 0.94, z);
  }
  city.sign('PROJECT HOUSES', SHOWCASE_PAD.x - 3.6, y + 1.45, 38, 2.65, 0.38, charcoal);
  for (const x of [SHOWCASE_PAD.x - 4.55, SHOWCASE_PAD.x - 2.65])
    city.box(x, y + 0.65, 37.96, 0.1, 1.28, 0.1, charcoal);
  for (const stop of SHOWCASE_STOPS) {
    const upper = stop.y > 0;
    if (upper) {
      for (const deck of SHOWCASE_PAD_FLOORS) {
        city.box(deck.x, deck.y, deck.z, deck.w, deck.h, deck.d, charcoal);
        city.box(deck.x, stop.y + .007, deck.z, deck.w, .014, deck.d, 'industrial');
      }
      const side = SHOWCASE_SHAFT.width / 2, end = SHOWCASE_SHAFT.depth / 2;
      // Clear slip and boarding edge. Upper deck and movement bounds use
      // the same shaft dimensions; no visual slab bridges the opening.
      for (const s of [-1,1]) {
        city.box(stop.x+s*(side+.09),y+.016,stop.z,.16,.030,end*2+.25,copper);
        city.box(stop.x+s*(side+.31),y+.86,stop.z+.34,.077,.085,end*2-.62,'metal');
        for (const offset of [-end+.68,end-.40])
          city.cylinder(stop.x+s*(side+.31),y+.45,stop.z+offset,.045,.057,.87,'metal',8);
      }
      city.box(stop.x,y+.82,stop.z+end+.19,side*2+.66,.085,.075,'metal');
      city.box(stop.x,y+.016,stop.z+(end+.09),side*2+.18,.031,.16,copper);
      for (let n=-5;n<=5;n++)
        city.box(stop.x+n*.47,y+.026,stop.z-end-.12,.29,.03,.18,'road-line');
    } else city.box(stop.x,stop.y+.013,stop.z,SHOWCASE_PAD.width,.04,7.4,charcoal);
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
