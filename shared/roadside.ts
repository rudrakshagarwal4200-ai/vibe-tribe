import type { Block } from './types.ts';

export const FULL_TANK = 100;
export const FUEL_METRES_PER_UNIT = 8.5;
export const PUMP_RANGE = 3.4;
export const SHARE_BICYCLE = 'district-bicycle';
export type RoadService = 'fueling' | 'full' | 'spilling' | 'tow-attach' | 'towing';

export const GAS_STATIONS = [
  { id: 'foundry-gas', name: 'Foundry Gas', x: 9, z: -115, side: 1 },
  { id: 'southbank-gas', name: 'Southbank Gas', x: -8, z: 112, side: -1 },
] as const;
export type GasStation = (typeof GAS_STATIONS)[number];

export const BICYCLE_STANDS = [
  { id: 'union-cycle', name: 'Union Square bicycles', x: -10, z: 36 },
  { id: 'southbank-cycle', name: 'Southbank bicycles', x: 62, z: 88 },
  { id: 'lantern-cycle', name: 'Quest Island bicycles', x: 181, z: 6.5 },
] as const;

export function gasStationAt(x: number, z: number): GasStation | undefined {
  return GAS_STATIONS.find((station) => Math.hypot(x - station.x, z - station.z) <= PUMP_RANGE);
}

export const GAS_BLOCKS: Block[] = GAS_STATIONS.flatMap(({ x, z, side }) => [
  { x: x + side * 3.8, y: 0.73, z, w: 0.84, h: 1.46, d: 0.68, material: 'collision' },
  ...[-3.9, 3.9].map((offset) => ({
    x: x + side * 5.2, y: 1.53, z: z + offset, w: 0.34, h: 3.06, d: 0.34, material: 'collision',
  })),
]);
