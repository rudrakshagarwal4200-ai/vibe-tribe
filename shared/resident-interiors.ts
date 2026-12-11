import { BUILDINGS, HOUSES, localBox, type Building } from './map.ts';
import type { Box } from './types.ts';

export type HomeFixture = 'sofa' | 'armchair' | 'coffee-table' | 'floor-lamp' | 'bed' | 'nightstand' |
  'screen' | 'kitchen' | 'dining' | 'desk' | 'bookcase' | 'hearth';

export interface FixturePlacement {
  kind: HomeFixture;
  x: number;
  z: number;
  yaw: number;
  boxes: Box[];
}

export const HOME_FLOOR = 0.08;

// Dimensions are in metres relative to the model's feet; +Z is its front.
// Each solid is [x, z, width, height, depth]. Keep chairs separate from the table so people can walk between them.
type Footprint = [number, number, number, number, number];
const footprints: Record<HomeFixture, Footprint[]> = {
  sofa: [[0, 0, 2.74, 0.9, 0.98]],
  armchair: [[0, 0, 0.94, 0.87, 0.92]],
  'coffee-table': [[0, 0, 1.48, 0.43, 0.74]],
  'floor-lamp': [[0, 0, 0.42, 1.42, 0.42]],
  bed: [[0, 0, 1.98, 0.63, 2.25], [0, -1.09, 2.11, 1.16, 0.15]],
  nightstand: [[0, 0, 0.66, 0.65, 0.56]],
  screen: [[0, 0, 0.16, 2.14, 2.48]],
  kitchen: [[0.04, 0.035, 4.78, 0.94, 0.78], [-2.89, 0, 0.9, 1.98, 0.78]],
  dining: [[0, 0, 1.65, 0.80, 0.92], ...[-1, 1].flatMap((x) =>
    [-1, 1].map((z): Footprint => [x * 0.47, z * 0.83, 0.46, 0.87, 0.45]))],
  desk: [[0, 0, 1.84, 0.81, 0.68], [0.12, 0.76, 0.53, 0.98, 0.57]],
  bookcase: [[0, 0, 1.55, 2.08, 0.41]],
  hearth: [[0, 0, 2.0, 1.11, 0.33]],
};

export function homePlan(b: Building, number: number) {
  const side = number % 2 ? 1 : -1;
  const lounge = -side * b.w * 0.245;
  const loungeZ = b.d * 0.13;
  const bedroom = side * b.w * 0.245;
  const back = -b.d / 2 + 0.42;
  const fixtures: FixturePlacement[] = [];
  function place(kind: HomeFixture, x: number, z: number, yaw = 0) {
    const cs = Math.round(Math.cos(yaw)), sn = Math.round(Math.sin(yaw));
    const boxes = footprints[kind].map(([ox, oz, w, h, d]) =>
      localBox(b, x + cs * ox + sn * oz, HOME_FLOOR + h / 2, z - sn * ox + cs * oz,
        sn ? d : w, h, sn ? w : d, 'collision'));
    fixtures.push({ kind, x, z, yaw, boxes });
  }
  // The middle aisle leads continuously from the front door to the back wall.
  // Studio's front-wall and side-wall slots remain clear on both layouts.
  place('sofa', lounge, loungeZ);
  place('coffee-table', lounge, loungeZ + 1.68);
  place('armchair', lounge + side * 1.82, loungeZ + 1.61, -side * Math.PI / 2);
  place('floor-lamp', lounge - side * 1.72, loungeZ - 0.30);
  place('kitchen', lounge, back + 0.44);
  place('dining', lounge, back + 3.61);
  place('bed', bedroom, back + 1.36);
  place('nightstand', bedroom + side * 1.46, back + 0.89);
  place('screen', bedroom - side * 2.09, back + 1.62);
  place('desk', side * (b.w / 2 - 0.90), -0.91, side * -Math.PI / 2);
  place('bookcase', bedroom, -0.25);
  place('hearth', 0, back + 0.18);
  return { building: b, number, side, lounge, loungeZ, bedroom, back, fixtures };
}

export const RESIDENT_HOMES = HOUSES.map((house, index) => homePlan(BUILDINGS.find((b) => b.id === house.id)!, index + 1));
export type HomePlan = (typeof RESIDENT_HOMES)[number];

/** A custom object takes the place of any starter fixture it occupies. Floor finishes can run under furniture. */
export function fixtureFits(fixture: FixturePlacement, custom: readonly Box[]): boolean {
  return !custom.some((c) => c.y + c.h / 2 > HOME_FLOOR + 0.12 && fixture.boxes.some((b) =>
    Math.abs(b.x - c.x) < (b.w + c.w) / 2 && Math.abs(b.z - c.z) < (b.d + c.d) / 2 &&
    Math.abs(b.y - c.y) < (b.h + c.h) / 2));
}

export function homeSolids(plan: HomePlan, custom: readonly Box[]): Box[] {
  return plan.fixtures.filter((f) => fixtureFits(f, custom)).flatMap((f) => f.boxes);
}
