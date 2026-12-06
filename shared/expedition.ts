import type { Vec3 } from './types.ts';

export const MISSION_CONTROL = { x: 0, y: 0, z: 0 } as const;
export const EXPEDITION_BOARDING = { x: 0, y: 0, z: 4.1 } as const;
export const EXPEDITION_PILOT = { x: 0, y: 0, z: -1.6 } as const;
export const EXPEDITION_HATCH = { x: -6.3, y: 0, z: 4.1 } as const;
export const EXPEDITION_BOARD_RADIUS = 3.15;
export const EXPEDITION_PILOT_RADIUS = 1.55;
export const EXPEDITION_CAPACITY = 50;
export const EXPEDITION_DEPARTURE_MS = { sea: 8_500, space: 18_000 } as const;
export const EXPEDITION_RETURN_MS = 8_000;
export const EXPEDITION_DIVE_MS = 5_500;
export const EXPEDITION_SURFACE_MS = 6_000;

/** Seat bases in vessel-local coordinates, with +Z toward the bow. */
export const EXPEDITION_SEATS: readonly Vec3[] = [
  { x: -0.64, y: 0.76, z: 5.46 },
  { x: 0.91, y: 0.76, z: 5.12 },
  ...Array.from({ length: 12 }, (_, row) =>
    [-2, -0.87, 0.87, 2].map((x) => ({ x, y: 0.76, z: 3.74 - row * 0.74 })),
  ).flat(),
];

export type ExpeditionDestination = 'sea' | 'space';
export type ExpeditionWorldMode = 'home' | ExpeditionDestination;
export type ExpeditionPhase =
  'docked' | 'departing' | 'sea-docked' | 'submerging' | 'exploring' | 'surfacing' | 'returning';
export interface ExpeditionVessel extends Vec3 {
  heading: number;
  speed: number;
  verticalSpeed: number;
}

export interface ExpeditionView {
  phase: ExpeditionPhase;
  mode: ExpeditionWorldMode;
  destination: ExpeditionDestination | null;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  controller: string | null;
  crew: { id: string; seat: number }[];
  vessel: ExpeditionVessel;
}

export type ExpeditionClientMessage = { type: 'expedition' } & (
  | { action: 'board' | 'open-console' | 'sit-pilot' | 'leave' | 'dive' | 'return' | 'home' }
  | { action: 'launch'; destination: ExpeditionDestination }
  | { action: 'steer'; forward: number; turn: number; vertical: number }
);

export const EXPEDITION_TRAVEL = {
  sea: { y: -14, minimumY: -300, maximumY: -4, speed: 16, verticalSpeed: 7, range: 490 },
  space: { y: 72, minimumY: -260, maximumY: 260, speed: 47, verticalSpeed: 18, range: 1100 },
} as const;

// The sea mesh and the sub's depth limits use the same seabed coordinates.
export function expeditionSeafloor(x: number, z: number): number {
  const distance = Math.hypot(x, z);
  const falloff = Math.max(0, Math.min(1, (distance - 25) / 431));
  const drop = falloff * falloff * (3 - 2 * falloff);
  const shelf = 2.8 * Math.sin(x * 0.082) * Math.cos(z * 0.064)
    + 1.7 * Math.sin(x * 0.042 + z * 0.070);
  const fromChannel = x - 14 * Math.sin(z * 0.033);
  const channel = 8 * Math.exp(-((fromChannel / 20) ** 2)) * Math.min(1, Math.abs(z) / 72) * (1 - drop);
  const ridge = Math.max(0, Math.sin(x * 0.089 + Math.cos(z * 0.052)) * 0.54 + Math.cos(z * 0.098) * 0.46 - 0.16);
  const bank = Math.min(1, Math.abs(fromChannel) / 39) ** 2;
  return Math.min(-11, -35 - 280 * drop + shelf - channel + 31 * ridge * ridge * bank * (1 - drop));
}

export function expeditionDiveMinimum(x: number, z: number): number {
  return Math.max(EXPEDITION_TRAVEL.sea.minimumY, expeditionSeafloor(x, z) + 6.5);
}

export const EXPEDITION_HULL_CLEARANCE = 4.2;
export const EXPEDITION_SPACE_BODIES = [
  { id: 'mercury', name: 'Mercury', x: 132, y: 34, z: -90, radius: 12 },
  { id: 'venus', name: 'Venus', x: 95, y: -38, z: -230, radius: 19 },
  { id: 'earth', name: 'Earth', x: 0, y: 10, z: 185, radius: 32 },
  { id: 'mars', name: 'Mars', x: -205, y: 38, z: -220, radius: 16 },
  { id: 'jupiter', name: 'Jupiter', x: -350, y: -41, z: -510, radius: 60 },
  { id: 'saturn', name: 'Saturn', x: 430, y: 45, z: -500, radius: 52 },
  { id: 'uranus', name: 'Uranus', x: 410, y: -51, z: 410, radius: 30 },
  { id: 'neptune', name: 'Neptune', x: -470, y: 30, z: 330, radius: 32 },
  { id: 'sun', name: 'Sun', x: 65, y: 28, z: -780, radius: 112 },
  { id: 'black-hole', name: 'Black Hole', x: -655, y: 62, z: -200, radius: 51 },
] as const;

export function expeditionSpacePathClear(from: Vec3, to: Vec3): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const lengthSquared = dx * dx + dy * dy + dz * dz;
  return EXPEDITION_SPACE_BODIES.every((body) => {
    const ox = from.x - body.x;
    const oy = from.y - body.y;
    const oz = from.z - body.z;
    const fraction = lengthSquared
      ? Math.min(1, Math.max(0, -(ox * dx + oy * dy + oz * dz) / lengthSquared))
      : 0;
    const distanceSquared = (ox + dx * fraction) ** 2 + (oy + dy * fraction) ** 2 + (oz + dz * fraction) ** 2;
    return distanceSquared >= (body.radius + EXPEDITION_HULL_CLEARANCE) ** 2;
  });
}

export function expeditionNear(player: Vec3, marker: Vec3, radius: number): boolean {
  return (
    Math.abs(player.y - marker.y) <= 0.9 && Math.hypot(player.x - marker.x, player.z - marker.z) <= radius
  );
}
