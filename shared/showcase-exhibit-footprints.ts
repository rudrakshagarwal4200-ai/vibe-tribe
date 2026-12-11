import { showcaseRoom, type ShowcaseRoomId } from './showcase.ts';
import type { Block } from './types.ts';

// Room-local metres: +Z is the door, -Z the rear display. The front two
// metres of the central aisle and both Studio wall sockets remain open.
export interface ExhibitFixture {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

const at = (x: number, z: number, w: number, d: number, h: number): ExhibitFixture => ({ x, z, w, d, h });

export const EXHIBIT_FIXTURES: Record<
  ShowcaseRoomId,
  readonly [ExhibitFixture, ExhibitFixture, ExhibitFixture]
> = {
  colateral: [
    at(-3.68, -2.72, 2.4, 1.4, 0.97),
    at(3.62, -2.7, 2.25, 1.45, 0.93),
    at(3.3, -0.9, 0.78, 0.76, 0.64),
  ],
  breezedeploy: [
    at(-2.95, -2.49, 1.5, 1.12, 2.0),
    at(2.73, -2.72, 1.62, 1.28, 0.99),
    at(-2.6, 1.37, 1.52, 0.9, 0.86),
  ],
  tommyyipxyz: [
    at(-3.78, -3.02, 2.76, 1.26, 1.02),
    at(3.64, -2.65, 1.27, 1.32, 1.61),
    at(-3.53, 0.7, 0.89, 0.86, 0.68),
  ],
  vital: [
    at(-3.72, -2.38, 2.77, 2.28, 1.45),
    at(3.68, -2.66, 1.81, 1.19, 1.07),
    at(3.46, 1.06, 2.12, 0.78, 0.55),
  ],
  dollarvibeclub: [
    at(-3.78, -2.18, 1.23, 2.77, 0.83),
    at(3.78, -2.18, 1.23, 2.77, 0.83),
    at(3.02, 1.36, 1.12, 1.12, 0.67),
  ],
  'b2g-pomodoro': [
    at(-2.64, -2.28, 2.03, 1.16, 0.9),
    at(2.7, -2.23, 1.17, 1.18, 0.84),
    at(2.47, -0.57, 0.73, 0.73, 0.54),
  ],
  novafront: [
    at(-3.63, -3.14, 2.13, 1.14, 1.0),
    at(3.61, -3.11, 2.13, 1.18, 1.02),
    at(-3.18, 1.16, 1.67, 0.83, 0.66),
  ],
  'hey-quad': [
    at(-3.2, -2.59, 2.07, 1.17, 0.93),
    at(3.2, -2.5, 1.45, 1.16, 1.01),
    at(-2.94, 0.97, 1.14, 0.85, 0.63),
  ],
  yiplabs: [
    at(-3.56, -2.73, 2.62, 1.38, 0.98),
    at(3.59, -2.61, 2.34, 1.42, 1.0),
    at(-3.45, -1.16, 0.91, 0.87, 0.62),
  ],
  vestige: [
    at(-4.0, -2.82, 2.29, 1.01, 2.47),
    at(3.74, -2.55, 2.27, 1.34, 0.98),
    at(-3.53, 1.44, 1.07, 1.07, 0.85),
  ],
};

/** Only used for the built-in furnished layout. Approved custom layouts supply their own solids. */
export function showcaseExhibitColliders(id: string): Block[] {
  const room = showcaseRoom(id);
  if (!room) return [];
  return EXHIBIT_FIXTURES[room.id].map(({ x, z, w, d, h }) => ({
    x: room.x + x * room.front,
    y: room.y + h / 2,
    z: room.z + z * room.front,
    w,
    h,
    d,
    material: 'collision',
  }));
}
