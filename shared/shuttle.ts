import { AIRFIELDS } from './air-travel.ts';
import {
  BLOCKS,
  BUILDINGS,
  buildingDisplayName,
  FLOOR_HEIGHT,
  HOUSES,
  insideBuilding,
  onHouseRing,
  toWorld,
} from './map.ts';
import { WORLD_DECKS, worldDeckContains } from './sky-district.ts';
import type { Box, Vec3 } from './types.ts';
import type { ShuttleLeg } from './shuttle-flight.ts';

// Charter cruise is 61 km/h; vertical approaches use a separate lower limit.
export const SHUTTLE_SPEED = 17;
export const SHUTTLE_CLIMB_SPEED = 8.2;
export const SHUTTLE_BOARD_RADIUS = 1.65;
export const SHUTTLE_ALTITUDE = Math.max(
  36,
  ...BUILDINGS.map((building) => building.floors * FLOOR_HEIGHT + 12),
);
export const SHUTTLE_CLEARANCE = 2.95;

export type ShuttlePhase = 'parked' | 'calling' | 'ready' | 'boarded' | 'flying' | 'returning';
export type ShuttleClientMessage = { type: 'shuttle' } & (
  { action: 'call' | 'board' | 'cancel' | 'showcase' } | { action: 'choose'; destination: string }
);
export interface ShuttlePermit {
  house: string;
  owner: string;
}
export interface ShuttleView extends ShuttlePermit, Vec3 {
  phase: ShuttlePhase;
  heading: number;
  destination: string | null;
  riders?: string[];
  /** Assigned standing place for each public rider, in riders order. */
  seats?: number[];
  leg?: ShuttleLeg;
  departedAt?: number;
  arrivesAt?: number;
}
export interface ShuttleStop {
  id: string;
  name: string;
  group: 'Houses' | 'Civic landmarks' | 'Islands';
  anchor: Vec3;
}

const buildingStops: ShuttleStop[] = BUILDINGS.map((building) => ({
  id: `building:${building.id}`,
  name: buildingDisplayName(building),
  group: HOUSES.some(({ id }) => id === building.id) ? 'Houses' : 'Civic landmarks',
  anchor: toWorld(building, 0, 0, building.d / 2 + 7),
}));
export const SHUTTLE_STOPS: readonly ShuttleStop[] = [
  ...buildingStops,
  { id: 'civic:union-square', name: 'Union Square', group: 'Civic landmarks', anchor: { x: 8, y: 0, z: 15 } },
  {
    id: 'civic:garden-pavilion',
    name: 'Garden Pavilion',
    group: 'Civic landmarks',
    anchor: { x: 207, y: 0, z: -19 },
  },
  ...WORLD_DECKS.map((island) => ({
    id: `island:${island.id}`,
    name: island.name,
    group: 'Islands' as const,
    anchor: AIRFIELDS.find((field) => field.id === island.id)?.gate ?? { x: island.x, y: 0, z: island.z },
  })),
];

export function shuttleHome(house: string): { pad: Vec3; hover: Vec3; heading: number } | undefined {
  const building = BUILDINGS.find((candidate) => candidate.id === house);
  if (!building || !HOUSES.some(({ id }) => id === house)) return;
  // The exterior gable can rise 5.55 m above the last occupied floor.
  const pad = { x: building.x, y: building.floors * FLOOR_HEIGHT + 6.2, z: building.z };
  return { pad, hover: { ...pad, y: pad.y + 2.8 }, heading: building.rotation };
}

export function landingClear(x: number, z: number, boxes: readonly Box[]): boolean {
  const radius = SHUTTLE_CLEARANCE;
  return (
    worldDeckContains(x, z, radius) &&
    !insideBuilding({ x, y: 0, z }) &&
    !HOUSES.some((house) => onHouseRing({ x, y: 0, z }, house, radius)) &&
    !boxes.some(
      (box) =>
        box.y + box.h / 2 > 0.12 &&
        box.y - box.h / 2 < SHUTTLE_ALTITUDE &&
        Math.abs(x - box.x) < box.w / 2 + radius &&
        Math.abs(z - box.z) < box.d / 2 + radius,
    )
  );
}

export function findLanding(near: Vec3, boxes: readonly Box[] = BLOCKS, radius = 18): Vec3 | undefined {
  if (landingClear(near.x, near.z, boxes)) return { x: near.x, y: 0, z: near.z };
  for (let distance = 3; distance <= radius; distance += 3) {
    for (let edge = 0; edge < 12; edge++) {
      const angle = (edge * Math.PI) / 6;
      const x = near.x + Math.cos(angle) * distance;
      const z = near.z + Math.sin(angle) * distance;
      if (landingClear(x, z, boxes)) return { x, y: 0, z };
    }
  }
}

export function shuttleBoardRange(player: Vec3, shuttle: Vec3): boolean {
  return (
    Math.abs(player.y - shuttle.y) < 0.35 &&
    Math.hypot(player.x - shuttle.x, player.z - shuttle.z) <= SHUTTLE_BOARD_RADIUS
  );
}
