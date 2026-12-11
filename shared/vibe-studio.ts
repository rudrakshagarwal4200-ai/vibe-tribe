import { BUILDINGS, HOUSES, houseFor, houseRoof, localBox, toWorld } from './map.ts';
import type { Box } from './types.ts';
import { showcaseRoom } from './showcase.ts';
import { showcaseKit } from './showcase-interiors.ts';
import { showcaseExhibitColliders } from './showcase-exhibit-footprints.ts';

export { STUDIO_PROJECT_URL_LIMIT, validStudioProjectUrl } from './studio-project-url.ts';

export const STUDIO_SLOTS = ['front-left', 'front-right', 'left-wall', 'right-wall'] as const;
export const STUDIO_LAYOUT_LIMIT = 32;
export const STUDIO_DECOR = ['sofa', 'armchair', 'bed', 'dining-table', 'desk', 'plant', 'lamp', 'shelf', 'sign', 'terminal'] as const;
export const STUDIO_COLORS = ['#e2a362', '#72c6bd', '#7890bd', '#a97798', '#d5cbb3', '#739a65'] as const;
export const STUDIO_PARTS = {
  chassis: { name: 'Chassis', price: 280 },
  engine: { name: 'Engine', price: 325 },
  transmission: { name: 'Transmission', price: 225 },
  wheels: { name: 'Wheel set', price: 120 },
} as const;
export type StudioSlot = (typeof STUDIO_SLOTS)[number];
export type StudioDecorKind = (typeof STUDIO_DECOR)[number];
export type StudioPart = keyof typeof STUDIO_PARTS;
export const STUDIO_CRAFT_PARTS = {
  'steering-wheel': {
    name: 'Steering wheel',
    guidePrice: 65,
    materialCost: 1,
    variants: ['classic', 'sport', 'touring'],
  },
  engine: { name: 'Engine', guidePrice: 110, materialCost: 3, variants: ['V6', 'V7', 'V8', 'V9', 'V10'] },
  gearbox: { name: 'Gearbox', guidePrice: 90, materialCost: 2, variants: ['glide', 'shift', 'sync'] },
  wheels: { name: 'Wheels', guidePrice: 65, materialCost: 2, variants: ['mesh', 'disc', 'spoke'] },
} as const;
export const STUDIO_MATERIAL_PRICE = 45;
export type StudioCraftPart = keyof typeof STUDIO_CRAFT_PARTS;
export const STUDIO_VEHICLE_RECIPES = {
  car: { name: 'Car', parts: STUDIO_CRAFT_PARTS },
  bike: {
    name: 'Bike',
    parts: {
      'steering-wheel': { name: 'Handlebars', variants: ['flat', 'rise', 'drop'] },
      engine: { name: 'Crankset', variants: ['city', 'trail', 'sprint'] },
      gearbox: { name: 'Drivetrain', variants: ['single', 'touring', 'track'] },
      wheels: { name: 'Bike wheels', variants: ['mesh', 'disc', 'spoke'] },
    },
  },
  scooter: {
    name: 'Scooter',
    parts: {
      'steering-wheel': { name: 'Handlebar', variants: ['compact', 'wide', 'folding'] },
      engine: { name: 'Motor', variants: ['pulse', 'glide', 'spark'] },
      gearbox: { name: 'Drive', variants: ['city', 'urban', 'touring'] },
      wheels: { name: 'Scooter wheels', variants: ['disc', 'mesh', 'solid'] },
    },
  },
  shuttle: {
    name: 'Shuttle',
    parts: {
      'steering-wheel': { name: 'Flight controls', variants: ['yoke', 'console', 'stick'] },
      engine: { name: 'Power core', variants: ['aurora', 'nova', 'pulse'] },
      gearbox: { name: 'Vector drive', variants: ['orbit', 'glide', 'halo'] },
      wheels: { name: 'Landing gear', variants: ['skid', 'strut', 'ring'] },
    },
  },
} as const satisfies Record<
  string,
  { name: string; parts: Record<StudioCraftPart, { name: string; variants: readonly string[] }> }
>;
export type StudioVehicleCategory = keyof typeof STUDIO_VEHICLE_RECIPES;
export const STUDIO_CAR_RECIPE = [
  'steering-wheel',
  'engine',
  'gearbox',
  'wheels',
] as const satisfies readonly StudioCraftPart[];
export interface StudioPartDesign {
  id: string;
  part: StudioCraftPart;
  category?: StudioVehicleCategory;
  label: string;
  variant: string;
  color: (typeof STUDIO_COLORS)[number];
}
export interface StudioWorkshopInventory {
  guides: StudioCraftPart[];
  material: number;
  components: StudioPartDesign[];
}
export type StudioApp =
  | { kind: 'note'; text: string }
  | { kind: 'counter'; text: string }
  | { kind: 'poll'; text: string; options: [string, string] };
export interface StudioDecor {
  slot: StudioSlot;
  kind: StudioDecorKind;
  color: string;
  label: string;
  app?: StudioApp;
}
export interface StudioProposal {
  title: string;
  description: string;
  projectUrl?: string;
  decor: StudioDecor[];
  layout?: StudioLayoutPiece[];
}

export interface StudioLayoutPiece extends Box {
  color: string;
}

export function studioVolume(house: string) {
  const exhibit = showcaseRoom(house);
  if (exhibit) return {
    width: exhibit.width - 0.8,
    depth: exhibit.depth - 0.8,
    floor: 0.05,
    roof: { eave: exhibit.height - 0.36, rise: 0, halfDepth: exhibit.depth / 2 },
    entrance: { x: 0, y: 1.4, z: exhibit.depth / 2 - 1.4, w: 2.8, h: 2.8, d: 2.8 },
  };
  const building = BUILDINGS.find((candidate) => candidate.id === house);
  const index = HOUSES.findIndex((candidate) => candidate.id === house);
  if (!building || index < 0) return undefined;
  return {
    width: building.w - 0.8,
    depth: building.d - 0.8,
    floor: 0.08,
    roof: houseRoof(building, index + 1),
    entrance: { x: 0, y: 1.4, z: building.d / 2 - 1.4, w: 2.4, h: 2.8, d: 2.8 },
  };
}

export function studioLayoutFits(house: string, layout: readonly StudioLayoutPiece[]): boolean {
  const volume = studioVolume(house);
  if (!volume) return false;
  const { width, depth, floor, roof, entrance } = volume;
  return layout.every((piece) => {
    const farZ = Math.abs(piece.z) + piece.d / 2;
    const ceiling = roof.eave + roof.rise * (1 - Math.min((depth + 0.8) / 2, farZ + (depth + 0.8) / 20) / roof.halfDepth) - 0.08;
    return (
      Math.abs(piece.x) + piece.w / 2 <= width / 2 && farZ <= depth / 2 &&
      piece.y - piece.h / 2 >= floor - 0.001 && piece.y + piece.h / 2 <= ceiling &&
      (Math.abs(piece.x - entrance.x) >= (piece.w + entrance.w) / 2 ||
        Math.abs(piece.z - entrance.z) >= (piece.d + entrance.d) / 2 ||
        Math.abs(piece.y - entrance.y) >= (piece.h + entrance.h) / 2)
    );
  });
}

export function studioLayoutBoxes(house: string, layout: readonly StudioLayoutPiece[]) {
  const exhibit = showcaseRoom(house);
  if (exhibit) return layout.map(({ x, y, z, w, h, d, color }) => ({
    x: exhibit.x + x * exhibit.front, y: exhibit.y + y, z: exhibit.z + z * exhibit.front,
    w, h, d, material: color,
  }));
  const building = BUILDINGS.find((candidate) => candidate.id === house);
  if (!building) return [];
  return layout.map(({ x, y, z, w, h, d, color }) => localBox(building, x, y, z, w, h, d, color));
}
export interface StudioRoom {
  house: string;
  houseName: string;
  ownerName: string;
  revision: string;
  proposal: StudioProposal;
  profileUrl?: string;
  imageUrl?: string;
  hasImage?: boolean;
}
export interface StudioWorkspace {
  house: string;
  houseName: string;
  draft: StudioProposal | null;
  status: 'draft' | 'submitted' | 'returned' | 'approved';
  note: string;
  hasImage: boolean;
  hasApiKey: boolean;
  partDrafts: StudioPartDesign[];
}
export interface StudioCar {
  id: string;
  name: string;
  category?: StudioVehicleCategory;
  components?: StudioPartDesign[];
}
export type StudioStock =
  | { kind: 'part'; part: StudioPart }
  | { kind: 'car'; car: string }
  | { kind: 'component'; component: string };
export type StudioListing = {
  id: string;
  sellerName: string;
  own: boolean;
  price: number;
  shopName?: string;
} & (
  | { kind: 'part'; part: StudioPart; quantity: number }
  | { kind: 'car'; car: StudioCar }
  | { kind: 'component'; component: StudioPartDesign }
  | { kind: 'rental'; house: string; houseName: string; days: number }
);
export interface StudioRental {
  house: string;
  houseName: string;
  ownerName: string;
  renterName: string;
  expires: number;
}
export interface StudioView {
  rooms: StudioRoom[];
  owned: StudioWorkspace | null;
  showcase?: StudioWorkspace[];
  review: StudioRoom[];
  listings: StudioListing[];
  rentals: StudioRental[];
  inventory: { parts: Record<StudioPart, number>; cars: StudioCar[]; workshop: StudioWorkshopInventory };
  mcpConfigured: boolean;
}
export const STUDIO_ART_SHEET = '/vibe-tribe-room-template.pdf';

export type StudioIntegration =
  { kind: 'openai' | 'gemini'; apiKey: string } | { kind: 'mcp'; url: string; apiKey?: string };
export type StudioClientMessage = { type: 'studio' } & (
  | { action: 'state' }
  | { action: 'save-draft'; house: string; proposal: StudioProposal }
  | { action: 'generate'; house: string; prompt: string; integration: StudioIntegration }
  | {
      action: 'generate-part';
      house: string;
      part: StudioCraftPart;
      category?: StudioVehicleCategory;
      prompt: string;
      integration: StudioIntegration;
    }
  | { action: 'submit'; house: string }
  | { action: 'issue-key' | 'revoke-key'; house: string }
  | { action: 'review'; house: string; revision: string; approve: boolean; note?: string }
  | { action: 'run-app'; house: string; prop: StudioSlot; input?: number; revision?: string; terminalRequest?: number }
  | { action: 'buy-parts'; part: StudioPart; quantity: number }
  | { action: 'buy-guide'; part: StudioCraftPart }
  | { action: 'buy-material'; quantity: number }
  | { action: 'craft-part'; house: string; designId: string }
  | {
      action: 'craft-car';
      house: string;
      name: string;
      category?: StudioVehicleCategory;
      components?: [string, string, string, string];
    }
  | { action: 'list-item'; item: StudioStock; price: number; quantity?: number }
  | { action: 'list-rental'; house: string; price: number; days: number }
  | { action: 'cancel-listing' | 'buy-listing'; listing: string }
);
export type StudioServerMessage =
  | { type: 'studio-state'; studio: StudioView }
  | {
      type: 'studio-result';
      action: StudioClientMessage['action'];
      ok: boolean;
      message: string;
      apiKey?: string;
      house?: string;
      terminalRequest?: number;
      partDesign?: StudioPartDesign;
      app?:
        | { kind: 'note'; text: string }
        | { kind: 'counter'; text: string; count: number }
        | {
            kind: 'poll';
            text: string;
            options: [string, string];
            votes: [number, number];
            selected?: number;
          };
    };

export function studioPlacement(house: string, slot: StudioSlot) {
  const exhibit = showcaseRoom(house);
  if (exhibit) {
    const side = slot.endsWith('left') || slot.startsWith('left') ? -1 : 1;
    const front = slot.startsWith('front');
    const x = side * (exhibit.width / 2 - 1.15);
    const z = front ? exhibit.depth / 2 - 1.5 : -0.6;
    return {
      x: exhibit.x + x * exhibit.front, y: exhibit.y + 0.05, z: exhibit.z + z * exhibit.front,
      rotation: (exhibit.front < 0 ? Math.PI : 0) + (front ? Math.PI : -side * Math.PI / 2),
    };
  }
  const building = BUILDINGS.find((candidate) => candidate.id === house);
  if (!building || !houseFor(house)) return undefined;
  const side = slot.endsWith('left') || slot.startsWith('left') ? -1 : 1;
  const front = slot.startsWith('front');
  const x = side * (front ? Math.min(4.75, building.w / 2 - 1.6) : building.w / 2 - 1.2);
  const z = front ? building.d / 2 - 1.35 : Math.max(0.5, building.d / 2 - 5.2);
  return {
    ...toWorld(building, x, 0.08, z),
    rotation: building.rotation + (front ? Math.PI : (side * -Math.PI) / 2),
  };
}

// Furniture sizes in local metres. Only the public revision changes walkable space.
const furnitureFootprints: Partial<Record<StudioDecorKind, readonly [number, number, number]>> = {
  sofa: [1.96, 0.88, 0.85], armchair: [0.94, 0.88, 0.86], bed: [1.4, 0.56, 1.86],
  'dining-table': [1.47, 0.77, 0.98], desk: [1.4, 0.76, 0.73],
};

export function studioProposalColliders(house: string, proposal: StudioProposal) {
  const kit = showcaseKit(house, proposal.layout);
  const boxes = studioLayoutBoxes(house, kit?.extra ?? proposal.layout ?? []);
  if (kit?.fixtures.length) {
    const parts = showcaseExhibitColliders(house);
    for (const i of kit.fixtures) boxes.push(parts[i]);
  }
  for (const { kind, slot } of proposal.decor) {
    const size = furnitureFootprints[kind], at = studioPlacement(house, slot);
    if (!size || !at) continue;
    const [width, height, depth] = size, sideways = Math.abs(Math.sin(at.rotation)) > 0.5;
    boxes.push({ x: at.x, y: at.y + height / 2, z: at.z,
      w: sideways ? depth : width, h: height, d: sideways ? width : depth, material: 'collision' });
  }
  return boxes;
}
