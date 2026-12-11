import type { Block } from './types.ts';
import { SHOWCASE_ISLAND } from './showcase.ts';

type Placement = {
  id: string;
  name: string;
  district: string;
  x: number;
  z: number;
  base: number;
  yaw: number;
  width: number;
  height: number;
  format: string;
};

// Fixed locations make placements bookable. Only the unsold creative rotates.
export const BILLBOARD_SITES = [
  {
    id: 'VT-01',
    name: 'Union Square',
    district: 'Union District',
    x: -13.2,
    z: -10,
    base: 0,
    yaw: 0.37,
    width: 10,
    height: 4.1,
    format: 'Street spectacular',
  },
  {
    id: 'VT-02',
    name: 'Southbank Drive',
    district: 'Union District',
    x: 12,
    z: 101.5,
    base: 0,
    yaw: Math.PI,
    width: 11,
    height: 4.35,
    format: 'Arterial billboard',
  },
  {
    id: 'VT-03',
    name: 'Arrivals Boulevard',
    district: 'Airport Island',
    x: -9.5,
    z: -209,
    base: 0,
    yaw: 0.22,
    width: 12,
    height: 4.6,
    format: 'Arrival spectacular',
  },
  {
    id: 'VT-04',
    name: 'Lantern Causeway',
    district: 'Quest Island',
    x: 185,
    z: 11,
    base: 0,
    yaw: -Math.PI / 2,
    width: 8.5,
    height: 3.6,
    format: 'Waterfront billboard',
  },
  {
    id: 'VT-05',
    name: 'Watch Bridge Landing',
    district: 'Tournament Island',
    x: -182,
    z: 6.9,
    base: 0,
    yaw: Math.PI / 2,
    width: 9.2,
    height: 3.8,
    format: 'Entertainment billboard',
  },
  {
    id: 'VT-06',
    name: 'Bazaar Approach',
    district: 'Southwatch Bazaar',
    x: 12.5,
    z: 178.5,
    base: 0,
    yaw: Math.PI,
    width: 9.6,
    height: 3.9,
    format: 'Market gateway',
  },
  {
    id: 'VT-07',
    name: 'Showcase Terrace',
    district: 'Brand Showcase Island',
    x: 21.5,
    z: 39,
    base: SHOWCASE_ISLAND.y,
    yaw: 0,
    width: 9.2,
    height: 3.8,
    format: 'Elevated billboard',
  },
] as const satisfies readonly Placement[];

export type BillboardId = (typeof BILLBOARD_SITES)[number]['id'];
export const BILLBOARD_THEMES = ['lagoon', 'coral', 'citrus', 'midnight'] as const;
export type BillboardTheme = (typeof BILLBOARD_THEMES)[number];
export const BILLBOARD_MAX_DAYS = 365;
export const BILLBOARD_MAX_BRAND = 36;
export const BILLBOARD_MAX_LINE = 70;
export const BILLBOARD_POST_HEIGHT = 4.65;
const DAY = 86_400_000;

export type BillboardCampaign = {
  site: BillboardId;
  brand: string;
  line: string;
  theme: BillboardTheme;
  expiresAt: number;
};

export const BILLBOARD_COLORS: Record<
  BillboardTheme,
  { bg: string; mid: string; ink: string; accent: string }
> = {
  lagoon: { bg: '#082d33', mid: '#12514f', ink: '#f4f8df', accent: '#92efd7' },
  coral: { bg: '#4e222f', mid: '#883d46', ink: '#fff5e0', accent: '#ffb184' },
  citrus: { bg: '#352a16', mid: '#634a22', ink: '#fff5d8', accent: '#ffd477' },
  midnight: { bg: '#1e2447', mid: '#3d4275', ink: '#f2efff', accent: '#b9b4ff' },
};

export const HOUSE_ADS: readonly Omit<BillboardCampaign, 'site' | 'expiresAt'>[] = [
  { brand: 'AFTERGLOW FM', line: 'Good nights. Better radio.', theme: 'midnight' },
  { brand: 'LOW TIDE SURF', line: 'The coast is calling.', theme: 'lagoon' },
  { brand: 'MANGO SOCIAL', line: 'Fresh press. No dress code.', theme: 'citrus' },
  { brand: 'PALMLINE MOTEL', line: 'Check in. Drift off.', theme: 'coral' },
  { brand: 'UNION CINEMA', line: 'See you after sunset.', theme: 'midnight' },
  { brand: 'COASTAL TRANSIT', line: 'A better way across the bay.', theme: 'lagoon' },
  { brand: 'NIGHT MARKET', line: 'Take the long way home.', theme: 'coral' },
];

export function billboardSite(id: string | undefined) {
  return BILLBOARD_SITES.find((site) => site.id === id);
}

export function sampleBillboard(id: BillboardId, now: number) {
  const place = BILLBOARD_SITES.findIndex((site) => site.id === id);
  const offset = place * 9_700;
  const slot = (Math.floor((now + offset) / 38_000) + place * 3) % HOUSE_ADS.length;
  return HOUSE_ADS[slot];
}

export function billboardPosts(site: Placement): { x: number; z: number }[] {
  return [-1, 1].map((side) => ({
    x: site.x + Math.cos(site.yaw) * site.width * 0.31 * side,
    z: site.z - Math.sin(site.yaw) * site.width * 0.31 * side,
  }));
}

export const BILLBOARD_BLOCKS: Block[] = BILLBOARD_SITES.flatMap((site) =>
  billboardPosts(site).map(({ x, z }) => ({
    x,
    z,
    y: site.base + BILLBOARD_POST_HEIGHT / 2,
    w: 0.46,
    d: 0.46,
    h: BILLBOARD_POST_HEIGHT,
    material: 'collision',
  })),
);

function adText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return;
  const text = value.trim().replace(/ +/g, ' ');
  if (!text || text.length > max || /[\p{C}<>]/u.test(text)) return;
  return text;
}

export function makeBillboardCampaign(
  site: BillboardId,
  draft: unknown,
  now: number,
): BillboardCampaign | undefined {
  if (!draft || typeof draft !== 'object') return;
  const { brand, line, theme, days } = draft as Record<string, unknown>;
  const name = adText(brand, BILLBOARD_MAX_BRAND);
  const copy = adText(line, BILLBOARD_MAX_LINE);
  if (
    !name ||
    !copy ||
    !BILLBOARD_THEMES.includes(theme as BillboardTheme) ||
    typeof days !== 'number' ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > BILLBOARD_MAX_DAYS
  )
    return;
  return { site, brand: name, line: copy, theme: theme as BillboardTheme, expiresAt: now + days * DAY };
}

export function validSavedBillboards(data: unknown, savedAt: number): data is BillboardCampaign[] {
  return (
    Array.isArray(data) &&
    data.length <= BILLBOARD_SITES.length &&
    restoreBillboards(data, savedAt).length === data.length
  );
}

export function restoreBillboards(data: unknown, now: number): BillboardCampaign[] {
  if (!Array.isArray(data)) return [];
  const campaigns = new Map<BillboardId, BillboardCampaign>();
  for (const candidate of data.slice(0, BILLBOARD_SITES.length)) {
    if (!candidate || typeof candidate !== 'object') continue;
    const site = billboardSite(candidate.site);
    const valid = site && makeBillboardCampaign(site.id, { ...candidate, days: 1 }, now);
    if (
      valid &&
      Number.isSafeInteger(candidate.expiresAt) &&
      candidate.expiresAt > now &&
      candidate.expiresAt <= now + BILLBOARD_MAX_DAYS * DAY
    )
      campaigns.set(valid.site, { ...valid, expiresAt: candidate.expiresAt });
  }
  return [...campaigns.values()];
}
