import type { Block } from './types.ts';

const brands = [
  ['colateral', 'CoLateral', 'A shared canvas for AI-built tools.', 'https://colateralai.com', '#275b72'],
  [
    'breezedeploy',
    'breezedeploy',
    'Deploy a web app from a chat command.',
    'https://breezedeploy.dev',
    '#24726c',
  ],
  [
    'tommyyipxyz',
    'TOMMYYIPXYZ',
    'Watch Tommy build with AI live on YouTube.',
    'https://www.youtube.com/@TOMMYYIPXYZ',
    '#a3374b',
  ],
  [
    'vital',
    'VITAL',
    'Track workouts, food and water together.',
    'https://vital-web-sigma.vercel.app',
    '#3c683e',
  ],
  [
    'dollarvibeclub',
    'DollarVibeClub',
    'A virtual square for the Vibe Club community.',
    'https://dollarvibeclub.com',
    '#845c24',
  ],
  [
    'b2g-pomodoro',
    'B2G Pomodoro',
    'A focus timer set in painted scenery.',
    'https://b2gpomodoro.me',
    '#8b4b31',
  ],
  [
    'novafront',
    'NovaFront',
    'Portfolio sites and bookings for freelancers.',
    'https://novafront.cc',
    '#433e7b',
  ],
  ['hey-quad', 'Hey Quad', 'Business phones with an AI receptionist.', 'https://heyquad.com', '#365d92'],
  ['yiplabs', 'YipLabs.be', 'Hunter builds custom WordPress websites.', 'https://yiplabs.be', '#5e457c'],
  ['vestige', 'Vestige', 'Read or hear stories of history and myth.', 'https://learnvestige.app', '#785341'],
] as const;

export const BRAND_ROOMS = brands.map(([id, name, description, url, color], index) => ({
  id,
  name,
  description,
  url,
  color,
  x: ((index % 5) - 2) * 13,
  z: index < 5 ? -273 : -259,
  front: index < 5 ? 1 : -1,
  width: 9,
  depth: 7,
  height: 4.5,
}));
export const SHOWCASE = {
  id: 'brand-showcase',
  name: 'Brand Showcase',
  x: 34,
  z: -266,
  width: 8,
  depth: 9,
} as const;
export const ARENA = {
  id: 'tournament-ring',
  name: 'Tournament Ring',
  x: -188,
  z: -17,
  width: 16,
  depth: 15,
} as const;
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
  z: number;
  width: number;
  depth: number;
  height: number;
  front: number;
}): Block[] {
  const { x, z, width, depth, height, front } = room;
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number): Block => ({
    x,
    y,
    z,
    w,
    h,
    d,
    material: 'collision',
  });
  return [
    wall(x, height - 0.18, z, width, 0.36, depth),
    wall(x - width / 2 + 0.15, height / 2, z, 0.3, height, depth),
    wall(x + width / 2 - 0.15, height / 2, z, 0.3, height, depth),
    wall(x, height / 2, z - front * (depth / 2 - 0.15), width, height, 0.3),
    ...[-1, 1].map((side) =>
      wall(
        x + (side * (width + 2.8)) / 4,
        height / 2,
        z + front * (depth / 2 - 0.15),
        (width - 2.8) / 2,
        height,
        0.3,
      ),
    ),
  ];
}

export function atVenue(
  position: { x: number; y: number; z: number },
  venue: { x: number; z: number; width: number; depth: number },
  margin = 0,
): boolean {
  return (
    position.y >= -0.3 &&
    position.y < 5.5 &&
    Math.abs(position.x - venue.x) <= venue.width / 2 + margin &&
    Math.abs(position.z - venue.z) <= venue.depth / 2 + margin
  );
}
