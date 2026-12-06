import type { Block, Box } from './types.ts';

export const WORLD_EXTENT = 302;
export const DECK_RIM_INSET = 0.58;

export const MAINLAND = { id: 'mainland', name: 'Union District', x: 0, z: 0, radius: 135 } as const;

export const ISLANDS = [
  { id: 'airport', name: 'Airport Island', x: 0, z: -230, radius: 62 },
  { id: 'garden', name: 'Quest Island', x: 210, z: 0, radius: 47 },
  { id: 'police', name: 'Tournament Island', x: -210, z: 0, radius: 44 },
  { id: 'prison', name: 'Southwatch Bazaar', x: 0, z: 211, radius: 45 },
] as const;

export const WORLD_DECKS = [MAINLAND, ...ISLANDS] as const;
export type WorldDeck = (typeof WORLD_DECKS)[number];

export const BRIDGES = [
  { id: 'airport', name: 'Airport Bridge', axis: 'z', start: -173, end: -130, width: 10 },
  { id: 'garden', name: 'Lantern Bridge', axis: 'x', start: 130, end: 168, width: 10 },
  { id: 'police', name: 'Watch Bridge', axis: 'x', start: -171, end: -130, width: 10 },
  { id: 'prison', name: 'Southwatch Bridge', axis: 'z', start: 130, end: 171, width: 10 },
] as const;
export type SkyBridge = (typeof BRIDGES)[number];

export const RUNWAYS = [
  { id: 'mainland', name: 'Union Airfield', axis: 'z', x: -113, z: 0, w: 10, d: 76, number: ['18', '36'] },
  { id: 'airport', name: 'Union Airport', axis: 'x', x: 0, z: -242, w: 100, d: 14, number: ['09', '27'] },
] as const;

// Surface routes are shared by the generated walkways and both map views.
export const ISLAND_PATHS = [
  [100, 0, 70, 12], [-100, 0, 70, 12], [0, 103, 14, 64], [0, -103, 18, 64],
  [187, 0, 40, 10], [203, 9, 11, 23], [201, -12, 6, 24], [211, -24, 30, 5],
  [-185, 0, 42, 11], [-201, -5, 9, 17], [-216, 17, 20, 5],
  [0, 185, 11, 42], [5, 197, 20, 10], [14, 230, 21, 5],
  [0, -191, 10, 48], [12, -197, 31, 10], [-23, -224, 50, 8],
  [-33, -247, 6, 41], [1, -266, 72, 29],
  [-209, 16, 5, 33], [-185, -10, 6, 21],
  [234, -11, 24, 26], [221, -2, 28, 6],
  [-20, 207, 36, 7], [-23, 216, 6, 23], [-16, 230, 25, 5],
  [-104, 21, 14, 11],
  [193, -18, 4.5, 36], [202, -31, 21, 4.5], [208, 27, 35, 4.5], [188, 15, 4.5, 25],
  [0, 206, 6.5, 25], [-205, 0, 36, 8], [196, 0, 38, 8],
] as const;

export const SKY_GARDENS = { x: 201, z: -18 } as const;

export const TOWN_WASTE = { x: 11, y: 0.91, z: 131.2, w: 3.18, h: 1.82, d: 1.86 } as const;

export function bridgeAt(x: number, z: number, bridges: readonly SkyBridge[] = BRIDGES, margin = 0): SkyBridge | undefined {
  return bridges.find((bridge) => {
    const [along, across] = bridge.axis === 'x' ? [x, z] : [z, x];
    return along > bridge.start - 0.1 && along < bridge.end + 0.1 &&
      Math.abs(across) < bridge.width / 2 - margin;
  });
}

export function deckAt(x: number, z: number, margin = 0): WorldDeck | undefined {
  return WORLD_DECKS.find((deck) => (x - deck.x) ** 2 + (z - deck.z) ** 2 <= (deck.radius - margin) ** 2);
}

export function worldDeckContains(x: number, z: number, margin = 0): boolean {
  const inset = margin > 0 ? margin + DECK_RIM_INSET + 0.12 : 0;
  return Boolean(deckAt(x, z, inset) || bridgeAt(x, z, BRIDGES, margin));
}

export const WORLD_FLOORS: Box[] = WORLD_DECKS.flatMap((deck) => {
  const count = Math.ceil(deck.radius * 2 / 4);
  const depth = 2 * deck.radius / count;
  return Array.from({ length: count }, (_, i) => {
    const offset = (i + 0.5) * depth - deck.radius;
    const edge = Math.abs(offset) + depth / 2;
    // A chord at the middle of the edge strip also supports cardinal bridge transitions.
    const chord = Math.min(edge, deck.radius - depth * 0.35);
    return {
      x: deck.x, y: -0.5, z: deck.z + offset, w: 2 * Math.sqrt(deck.radius ** 2 - chord ** 2),
      h: 1, d: depth + 0.002,
    };
  });
});

export const BRIDGE_RAILS: Block[] = [];
for (const bridge of BRIDGES) {
  const along = (bridge.start + bridge.end) / 2;
  const length = bridge.end - bridge.start;
  const eastWest = bridge.axis === 'x';
  WORLD_FLOORS.push({
    x: eastWest ? along : 0,
    y: -0.5,
    z: eastWest ? 0 : along,
    w: eastWest ? length : bridge.width,
    h: 1,
    d: eastWest ? bridge.width : length,
  });
  for (const side of [-1, 1]) {
    const edge = side * (bridge.width / 2 - 0.12);
    BRIDGE_RAILS.push({
      x: eastWest ? along : edge,
      y: 0.61,
      z: eastWest ? edge : along,
      w: eastWest ? length : 0.28,
      h: 1.22,
      d: eastWest ? 0.28 : length,
      material: 'collision',
    });
    for (const fraction of [0.16, 0.84]) {
      const pier = bridge.start + length * fraction;
      BRIDGE_RAILS.push({
        x: eastWest ? pier : edge,
        y: 1.3,
        z: eastWest ? edge : pier,
        w: 1.15,
        h: 2.6,
        d: 1.15,
        material: 'collision',
      });
    }
  }
}
