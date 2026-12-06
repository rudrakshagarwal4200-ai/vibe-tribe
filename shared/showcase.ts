import type { Block, Vec3 } from './types.ts';

export const SHOWCASE_ISLAND = { name: 'Brand Showcase Island', radius: 52, y: 72 } as const;
export const SHOWCASE_SHUTTLE = 'showcase-shuttle';
export const SHOWCASE_PAD = { x: 10, z: 58, width: 10, depth: 17 } as const;
export const SHOWCASE_STOPS = [
  { x: SHOWCASE_PAD.x, y: 0, z: SHOWCASE_PAD.z, name: 'Union District' },
  { x: SHOWCASE_PAD.x, y: SHOWCASE_ISLAND.y, z: SHOWCASE_PAD.z, name: SHOWCASE_ISLAND.name },
] as const;

const projects = [
  [
    'colateral',
    'CoLateral',
    'Build, share and play community-made tools on a shared canvas.',
    'https://colateralai.com',
    '#2d6577',
    'canvas',
    12.6,
    12.2,
    5.9,
  ],
  [
    'breezedeploy',
    'breezedeploy',
    'Turn an AI-built project into a live HTTPS website from chat.',
    'https://breezedeploy.dev',
    '#277367',
    'launch',
    9.6,
    11.8,
    7.6,
  ],
  [
    'tommyyipxyz',
    'TOMMYYIPXYZ',
    'Watch Tommy build with AI live on YouTube.',
    'https://www.youtube.com/@TOMMYYIPXYZ',
    '#a3374b',
    'broadcast',
    14.2,
    13.6,
    5.2,
  ],
  [
    'vital',
    'VITAL',
    'Track training progress, food and water in one place.',
    'https://vital-web-sigma.vercel.app',
    '#416c46',
    'training',
    13.2,
    10.6,
    5.0,
  ],
  [
    'dollarvibeclub',
    'DollarVibeClub',
    'A virtual square for the Vibe Club community.',
    'https://www.dollarvibeclub.com',
    '#906538',
    'commons',
    13.8,
    12.8,
    5.6,
  ],
  [
    'b2g-pomodoro',
    'B2G Pomodoro',
    'A quiet focus timer with painted scenes that follow the time of day.',
    'https://b2gpomodoro.me',
    '#98664f',
    'retreat',
    9.4,
    9.7,
    4.6,
  ],
  [
    'novafront',
    'NovaFront',
    'One page for a freelancer’s portfolio, services and bookings.',
    'https://novafront.cc',
    '#595284',
    'gallery',
    12.1,
    13.3,
    6.2,
  ],
  [
    'hey-quad',
    'Hey Quad',
    'Business phones, an AI receptionist and a shared inbox.',
    'https://heyquad.com',
    '#386578',
    'exchange',
    11.0,
    10.7,
    6.6,
  ],
  [
    'yiplabs',
    'YipLabs.be',
    'Custom WordPress sites and shops for small businesses.',
    'https://yiplabs.be',
    '#73587e',
    'workshop',
    12.8,
    11.4,
    5.2,
  ],
  [
    'vestige',
    'Vestige',
    'Read or listen to carefully sourced stories about history and myth.',
    'https://learnvestige.app',
    '#9c6842',
    'archive',
    13.0,
    13.9,
    7.0,
  ],
] as const;

export type ShowcaseRoomId = (typeof projects)[number][0];

export const BRAND_ROOMS = projects.map(
  ([id, name, description, url, color, style, width, depth, height], index) => ({
    id,
    name,
    description,
    url,
    color,
    style,
    width,
    depth,
    height,
    x: ((index % 5) - 2) * 17.6,
    y: SHOWCASE_ISLAND.y,
    z: index < 5 ? -16 : 16,
    front: index < 5 ? 1 : -1,
  }),
);

export const SHOWCASE = {
  id: 'brand-showcase',
  name: 'Brand Showcase',
  x: -43,
  y: SHOWCASE_ISLAND.y,
  z: 0,
  width: 8,
  depth: 9,
} as const;

export const showcaseRoom = (id: string) => BRAND_ROOMS.find((room) => room.id === id);

export function onShowcase(x: number, y: number, z: number, margin = 0): boolean {
  return (
    y >= SHOWCASE_ISLAND.y - 0.3 &&
    (x * x + z * z <= (SHOWCASE_ISLAND.radius - margin - 0.25) ** 2 ||
      (Math.abs(x - SHOWCASE_PAD.x) <= SHOWCASE_PAD.width / 2 - margin &&
        Math.abs(z - SHOWCASE_PAD.z) <= SHOWCASE_PAD.depth / 2 - margin))
  );
}

export function showcaseStop(position: Vec3): 0 | 1 | undefined {
  const { x, z } = SHOWCASE_PAD;
  if (Math.hypot(position.x - x, position.z - z) > 3.7) return;
  if (Math.abs(position.y - SHOWCASE_STOPS[0].y) < 0.35) return 0;
  if (Math.abs(position.y - SHOWCASE_STOPS[1].y) < 0.35) return 1;
}

const { radius, y } = SHOWCASE_ISLAND;
const strips = 52;
export const SHOWCASE_FLOORS: Block[] = Array.from({ length: strips }, (_, index) => {
  const z = -radius + (index + 0.5) * ((2 * radius) / strips);
  const edge = Math.max(0, Math.abs(z) - radius / strips);
  return {
    x: 0,
    y: y - 0.55,
    z,
    w: 2 * Math.sqrt(radius ** 2 - edge ** 2),
    h: 1.1,
    d: (2 * radius) / strips + 0.002,
    material: 'collision',
  };
});
SHOWCASE_FLOORS.push({
  x: SHOWCASE_PAD.x,
  y: y - 0.3,
  z: SHOWCASE_PAD.z,
  w: SHOWCASE_PAD.width,
  h: 0.6,
  d: SHOWCASE_PAD.depth,
  material: 'collision',
});
