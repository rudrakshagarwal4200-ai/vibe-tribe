import type { Block, Vec3 } from './types.ts';
import { BRAND_ROOMS, SHOWCASE } from './showcase.ts';
export { BRAND_ROOMS, SHOWCASE } from './showcase.ts';
export const ARENA = {
  id: 'tournament-ring',
  name: 'Tournament Ring',
  x: -188,
  z: -17,
  width: 16,
  depth: 15,
} as const;
export function atTournamentRing(position: Vec3): boolean {
  return position.y <= 0.5 && atVenue(position, ARENA);
}

export const MEETUP = {
  id: 'meetup-commons',
  name: 'Meetup Commons',
  x: 234,
  z: -11,
  width: 23,
  depth: 25,
} as const;
export const SHOPS = [
  {
    id: 'threads',
    name: 'Skyline Threads',
    x: -20,
    z: 198,
    front: 1,
    color: '#af5c58',
    item: 'Sunset jacket',
    price: 65,
    category: 'Clothing',
  },
  {
    id: 'accessories',
    name: 'Copper & Silk',
    x: -31,
    z: 208,
    front: 1,
    color: '#b77942',
    item: 'Copper cap',
    price: 32,
    category: 'Accessories',
  },
  {
    id: 'food',
    name: 'Little Orchard',
    x: -23,
    z: 225,
    front: -1,
    color: '#9a583a',
    item: 'Orchard bun',
    price: 12,
    category: 'Food',
  },
  {
    id: 'housewares',
    name: 'Cloud Housewares',
    x: -10,
    z: 236,
    front: -1,
    color: '#525d88',
    item: 'Indigo side table',
    price: 48,
    category: 'Home decor',
  },
] as const;
export const BAZAAR_SHOPS = SHOPS.map((shop) => ({ ...shop, width: 8, depth: 6, height: 4 }));
export type BazaarItemId = (typeof SHOPS)[number]['id'];

export const ISLAND_VENUES = [SHOWCASE, ARENA, MEETUP, ...BRAND_ROOMS, ...BAZAAR_SHOPS];

export const MEETUP_STALLS = [-1, 1].flatMap((side) =>
  [-1, 0, 1].map((row) => ({
    x: MEETUP.x + side * 6,
    z: MEETUP.z + row * 8,
    width: 8,
    depth: 6,
  })),
);

// Centre and half-width/half-depth of the four service-road loops.
export const ISLAND_TRAFFIC = [
  { x: -19, z: -205, halfWidth: 9, halfDepth: 18 },
  { x: -231, z: -5, halfWidth: 5.4, halfDepth: 12 },
  { x: 193, z: 22, halfWidth: 8, halfDepth: 6 },
  { x: 25, z: 204, halfWidth: 5.1, halfDepth: 10 },
] as const;

export const ISLAND_STREETS = ISLAND_TRAFFIC.flatMap(
  ({ x, z, halfWidth, halfDepth }) =>
    [
      [x, z - halfDepth, halfWidth * 2 + 3.5, 3.5],
      [x, z + halfDepth, halfWidth * 2 + 3.5, 3.5],
      [x - halfWidth, z, 3.5, halfDepth * 2],
      [x + halfWidth, z, 3.5, halfDepth * 2],
    ] as const,
);

export type ShowcaseSlide = { kind: 'image' | 'video' | 'audio'; url: string; seconds: number };
export type MeetupGroup = { stall: number; name: string; host: string };
export type IslandClientMessage = { type: 'island' } & (
  | { action: 'state' }
  | { action: 'playlist'; slides: ShowcaseSlide[] }
  | { action: 'claim'; stall: number; name: string }
  | { action: 'release'; stall: number }
  | { action: 'add-decor' }
);
export type IslandServerMessage =
  | { type: 'island-state'; slides: ShowcaseSlide[]; starts: number; groups: MeetupGroup[] }
  | { type: 'island-group'; group: MeetupGroup | null };

export function validSlide(value: unknown): value is ShowcaseSlide {
  if (!value || typeof value !== 'object') return false;
  const { kind, url, seconds } = value as ShowcaseSlide;
  if (
    !['image', 'video', 'audio'].includes(kind) ||
    !Number.isInteger(seconds) ||
    seconds < 3 ||
    seconds > 120 ||
    typeof url !== 'string' ||
    url.length > 330
  )
    return false;
  try {
    const source = new URL(url);
    return (
      source.protocol === 'https:' &&
      !source.port &&
      !source.username &&
      !source.password &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(source.hostname) &&
      !/\.(local|localhost|internal|test|invalid|example|onion|home|arpa)$/.test(source.hostname)
    );
  } catch {
    return false;
  }
}

export function venueBox(room: {
  x: number;
  y?: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  front: number;
}): Block[] {
  const { x, z, width, depth, height, front } = room;
  const roofHeight = 0.36;
  const wallWidth = 0.3;
  const wallHeight = height - roofHeight;
  const entrance = 2.8;
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number): Block => ({
    x,
    y: (room.y ?? 0) + y,
    z,
    w,
    h,
    d,
    material: 'collision',
  });
  return [
    wall(x, height - roofHeight / 2, z, width, roofHeight, depth),
    wall(x - (width - wallWidth) / 2, wallHeight / 2, z, wallWidth, wallHeight, depth),
    wall(x + (width - wallWidth) / 2, wallHeight / 2, z, wallWidth, wallHeight, depth),
    wall(x, wallHeight / 2, z - front * (depth - wallWidth) / 2, width - 2 * wallWidth, wallHeight, wallWidth),
    ...[-1, 1].map((side) =>
      wall(
        x + side * (width + entrance - 2 * wallWidth) / 4,
        wallHeight / 2,
        z + front * (depth - wallWidth) / 2,
        (width - entrance) / 2 - wallWidth,
        wallHeight,
        wallWidth,
      ),
    ),
  ];
}

export function atVenue(
  position: { x: number; y: number; z: number },
  venue: { x: number; y?: number; z: number; width: number; depth: number; height?: number },
  margin = 0,
): boolean {
  return (
    position.y >= (venue.y ?? 0) - 0.3 &&
    position.y < (venue.y ?? 0) + (venue.height ?? 5.5) &&
    Math.abs(position.x - venue.x) <= venue.width / 2 + margin &&
    Math.abs(position.z - venue.z) <= venue.depth / 2 + margin
  );
}
