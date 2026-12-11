import type { BRAND_ROOMS } from './showcase.ts';
import type { Block } from './types.ts';

export type Pavilion = (typeof BRAND_ROOMS)[number];
export type PavilionStyle = Pavilion['style'];
type Knot = readonly [number, number];

// Section drawings: x is the fraction of half-span, y is metres above the room
// envelope. Vertical lines model clerestory risers. Both roof skin and physics
// consume this same section; the existing Room Studio ceiling is below it.
const barrel = (rise: number, span: number, shoulder: number): Knot[] =>
  Array.from({ length: span + 1 }, (_, i) => {
    const t = (i * 2) / span - 1;
    return [t, shoulder + rise * Math.cos((t * Math.PI) / 2)];
  });
const sections: Record<PavilionStyle, readonly Knot[]> = {
  canvas: [
    [-1, 0.12],
    [-0.4, 1.74],
    [-0.4, 0.2],
    [0.26, 1.94],
    [0.26, 0.2],
    [1, 2.13],
  ],
  launch: [
    [-1, 0.18],
    [-0.62, 0.32],
    [0.55, 2.21],
    [0.79, 2.32],
    [1, 1.8],
  ],
  broadcast: [
    [-1, 0.31],
    [-0.75, 0.31],
    [-0.75, 0.65],
    [-0.48, 0.65],
    [-0.48, 0.98],
    [-0.26, 1.3],
    [0, 1.42],
    [0.26, 1.3],
    [0.48, 0.98],
    [0.48, 0.65],
    [0.75, 0.65],
    [0.75, 0.31],
    [1, 0.31],
  ],
  training: barrel(1.86, 16, 0.16),
  commons: [
    [-1, 0.12],
    [-0.48, 0.95],
    [-0.48, 1.35],
    [-0.24, 1.72],
    [0.24, 1.72],
    [0.48, 1.35],
    [0.48, 0.95],
    [1, 0.12],
  ],
  retreat: [
    [-1, 0.19],
    [-0.26, 0.72],
    [0.24, 1.28],
    [0.36, 1.31],
    [1, 0.24],
  ],
  gallery: [
    [-1, 1.48],
    [-0.12, 0.16],
    [0.12, 0.16],
    [1, 2.26],
  ],
  exchange: [
    [-1, 0.18],
    [-0.77, 0.18],
    [-0.77, 0.63],
    [-0.48, 0.63],
    [-0.48, 1.12],
    [-0.24, 1.12],
    [-0.24, 2.2],
    [0.24, 2.2],
    [0.24, 1.12],
    [0.48, 1.12],
    [0.48, 0.63],
    [0.77, 0.63],
    [0.77, 0.18],
    [1, 0.18],
  ],
  workshop: [
    [-1, 0.16],
    [-0.68, 1.68],
    [-0.37, 0.26],
    [-0.03, 2.26],
    [0.31, 0.26],
    [0.67, 1.69],
    [1, 0.16],
  ],
  archive: [
    [-1, 0.13],
    [-0.57, 0.78],
    [-0.57, 1.0],
    ...barrel(1.09, 10, 1.0).map(([t, y]) => [t * 0.49, y] as const),
    [0.57, 1.0],
    [0.57, 0.78],
    [1, 0.13],
  ],
};

// All entries keep the approach open at least as wide as the 2.8 m doorway.
export const pavilionForms = {
  canvas: {
    eave: 0.48,
    canopy: 1.25,
    width: 0.78,
    level: 3.38,
    wall: '#d1c7ab',
    trim: '#436664',
    roof: '#647674',
    inside: '#c3b79d',
  },
  launch: {
    eave: 0.45,
    canopy: 1.42,
    width: 0.85,
    level: 3.6,
    wall: '#9eaba6',
    trim: '#30534e',
    roof: '#748481',
    inside: '#bcbeb0',
  },
  broadcast: {
    eave: 0.48,
    canopy: 1.72,
    width: 0.91,
    level: 3.36,
    wall: '#b96f65',
    trim: '#853d43',
    roof: '#5e5a58',
    inside: '#d3b8a3',
  },
  training: {
    eave: 0.57,
    canopy: 1.27,
    width: 0.74,
    level: 3.25,
    wall: '#c3c2a4',
    trim: '#4d6855',
    roof: '#73836e',
    inside: '#c5c3a6',
  },
  commons: {
    eave: 0.7,
    canopy: 1.52,
    width: 0.93,
    level: 3.37,
    wall: '#c39a75',
    trim: '#815d40',
    roof: '#98715c',
    inside: '#ceb998',
  },
  retreat: {
    eave: 0.72,
    canopy: 1.6,
    width: 0.94,
    level: 3.06,
    wall: '#cabea1',
    trim: '#725a48',
    roof: '#675f55',
    inside: '#d1c5ac',
  },
  gallery: {
    eave: 0.58,
    canopy: 1.18,
    width: 0.7,
    level: 3.62,
    wall: '#d8d4c3',
    trim: '#656274',
    roof: '#8c8994',
    inside: '#d7d3c9',
  },
  exchange: {
    eave: 0.34,
    canopy: 1.08,
    width: 0.65,
    level: 3.5,
    wall: '#8f9d99',
    trim: '#51706c',
    roof: '#657573',
    inside: '#c0bfad',
  },
  workshop: {
    eave: 0.46,
    canopy: 1.23,
    width: 0.69,
    level: 3.31,
    wall: '#a47562',
    trim: '#594b52',
    roof: '#616774',
    inside: '#d0b8a6',
  },
  archive: {
    eave: 0.62,
    canopy: 1.52,
    width: 0.84,
    level: 3.4,
    wall: '#c3aa88',
    trim: '#907353',
    roof: '#8b8273',
    inside: '#d1bda1',
  },
} as const;

export function roofSection(room: Pavilion): readonly Knot[] {
  const half = room.width / 2 + pavilionForms[room.style].eave;
  return sections[room.style].map(([t, rise]) => [t * half, rise]);
}

export function pavilionRoofBlocks(room: Pavilion): Block[] {
  const f = pavilionForms[room.style];
  const section = roofSection(room);
  const blocks: Block[] = [];
  const block = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    blocks.push({
      x: room.x + x * room.front,
      y: room.y + y,
      z: room.z + z * room.front,
      w,
      h,
      d,
      material: 'collision',
    });
  for (let i = 1; i < section.length; i++) {
    const [a, ay] = section[i - 1];
    const [b, by] = section[i];
    if (b <= a) continue; // upright faces have no walkable area
    const steps = Math.max(1, Math.ceil(Math.abs(by - ay) / 0.3));
    for (let j = 0; j < steps; j++) {
      const t = (j + 0.5) / steps;
      const top = ay + (by - ay) * t;
      block(a + (b - a) * t, room.height + top / 2, 0, (b - a) / steps, top, room.depth + f.eave * 2);
    }
  }
  // The door has a lintel above its open passage. The shaded porch is a
  // thin slab outside the room and leaves all editable interior space free.
  block(0, (room.height - 0.36 + 2.99) / 2, room.depth / 2 - 0.15, 2.8, room.height - 0.36 - 2.99, 0.3);
  block(0, f.level - 0.11, room.depth / 2 + f.canopy / 2, room.width * f.width, 0.22, f.canopy);
  const postsAt = room.depth / 2 + f.canopy - 0.21;
  if (['commons', 'training', 'archive', 'retreat'].includes(room.style)) {
    const thickness = room.style === 'archive' ? 0.45 : 0.29;
    for (const side of [-1, 1])
      block(
        side * ((room.width * f.width) / 2 - 0.26),
        (f.level - 0.22) / 2,
        postsAt,
        thickness,
        f.level - 0.22,
        thickness,
      );
  }
  if (room.style === 'commons')
    for (const side of [-1, 1])
      block(side * room.width * 0.255, (f.level - 0.21) / 2, postsAt, 0.31, f.level - 0.21, 0.31);
  if (room.style === 'retreat') block(room.width * 0.23 + 0.72, 1.51, postsAt, 1.5, 2.94, 0.108);
  return blocks;
}
