import { BILLBOARD_BLOCKS } from './billboards.ts';
import type { Block, Box, Door, Player, Vec3 } from './types.ts';
import { PLAYER_RADIUS } from './catalog.ts';
import { bridgeAt, BRIDGE_RAILS, deckAt, TOWN_WASTE } from './sky-district.ts';
import { GAS_BLOCKS } from './roadside.ts';
import { EXPEDITION_CONSOLE_DESK } from './expedition.ts';

export const MAP_NAME = 'Union District';
export const MAP_BOUND = 120;
export const FLOOR_HEIGHT = 3.4;
export const LOOP_ROAD_WIDTH = 12;
export const FOUNTAIN = { x: 0, z: 9, radius: 4.15, floor: 0.14, water: 0.165 };
export const UNION_SQUARE_PLANTERS = [-10, 10].map((x) => {
  // Keep the east and west house entrances south of the planted area.
  const z = 5;
  return {
    x, z, w: 2.3, h: 0.64, d: 7,
    treeZ: [z - 2, z + 2],
    benchX: x - Math.sign(x) * 2.4,
    benchZ: z - 0.7,
  };
});
export const DISTRICT_PARKED_CARS = [
  { x: -10, z: -20, color: '#407e76', yaw: 0 },
  { x: 11.5, z: 42.5, color: '#ad734f', yaw: Math.PI },
  { x: 8.5, z: -29, color: '#58749e', yaw: Math.PI / 2 },
] as const;
export const DISTRICT_TREE_LAMP = { offsetX: 1.5, height: 2.88, topRadius: 0.06, baseRadius: 0.098 } as const;
export const DISTRICT_TREES: readonly [number, number][] = [
  [-56, -51],
  [56, -51],
  [-56, 51],
  [56, 51],
  [-53, -78],
  [53, -78],
  [-53, 78],
  [53, 78],
  [-74, -46],
  [74, -46],
  [-74, 53],
  [74, 53],
];

export const SPAWNS: Vec3[] = [
  { x: 0, y: 0.12, z: 24 },
  { x: 2, y: 0.12, z: 25 },
  { x: -2, y: 0.12, z: 25 },
  { x: 4, y: 0.12, z: 24 },
  { x: -4, y: 0.12, z: 24 },
];
export const JAIL = { x: -5, y: 0.15, z: -43 };
export const SOUTHWATCH_JAIL = { x: 24, y: 0.15, z: 231 };
export const LEGACY_BOUNDARY_BLOCKS: Block[] = [
  { x: 0, y: 2.5, z: -MAP_BOUND, w: MAP_BOUND * 2, h: 5, d: 1, material: 'brick' },
  { x: 0, y: 2.5, z: MAP_BOUND, w: MAP_BOUND * 2, h: 5, d: 1, material: 'brick' },
  { x: -MAP_BOUND, y: 2.5, z: 0, w: 1, h: 5, d: MAP_BOUND * 2, material: 'brick' },
  { x: MAP_BOUND, y: 2.5, z: 0, w: 1, h: 5, d: MAP_BOUND * 2, material: 'brick' },
];
export const LEGACY_CELL_BLOCKS: Block[] = [
  { x: -8, y: 1.5, z: -42, w: 0.25, h: 3, d: 8, material: 'metal' },
  { x: -2, y: 1.5, z: -42, w: 0.25, h: 3, d: 8, material: 'metal' },
  { x: -6.9, y: 1.5, z: -38, w: 2.2, h: 3, d: 0.15, material: 'bars' },
  { x: -3.1, y: 1.5, z: -38, w: 2.2, h: 3, d: 0.15, material: 'bars' },
  { x: -5, y: 2.9, z: -38, w: 1.65, h: 0.2, d: 0.15, material: 'metal' },
];
export interface Building {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  rotation: number;
  material: string;
  sign: string;
  accent: string;
  price: number;
  use: string;
  layout?: 'apartments' | 'rooms';
}
export const BUILDINGS: Building[] = [
  {
    id: 'police',
    name: 'City Hall',
    x: 0,
    z: -37,
    w: 23,
    d: 20,
    floors: 3,
    rotation: 0,
    material: 'stone',
    sign: 'CITY HALL',
    accent: '#425d6c',
    price: 0,
    use: 'police',
  },
  {
    id: 'cafe',
    name: 'Union Café',
    x: -26,
    z: 12,
    w: 20,
    d: 19,
    floors: 3,
    rotation: Math.PI / 2,
    material: 'brick',
    sign: 'UNION CAFÉ',
    accent: '#4f7264',
    price: 200,
    use: 'cafe',
  },
  {
    id: 'hardware',
    name: 'District Supply',
    x: 27,
    z: 10,
    w: 18,
    d: 20,
    floors: 3,
    rotation: -Math.PI / 2,
    material: 'plaster',
    sign: 'DISTRICT SUPPLY',
    accent: '#997349',
    price: 200,
    use: 'shop',
  },
  {
    id: 'arms',
    name: 'Marlow Arms',
    x: -27,
    z: -13,
    w: 21,
    d: 20,
    floors: 4,
    rotation: Math.PI / 2,
    material: 'plaster',
    sign: 'MARLOW ARMS',
    accent: '#766f52',
    price: 250,
    use: 'arms',
  },
  {
    id: 'clinic',
    name: 'Union Hospital',
    x: 28,
    z: -15,
    w: 21,
    d: 21,
    floors: 3,
    rotation: -Math.PI / 2,
    material: 'brick',
    sign: 'UNION HOSPITAL',
    accent: '#668b82',
    price: 200,
    use: 'clinic',
  },
  {
    id: 'apartment-a',
    name: 'Apartment 01',
    x: -25,
    z: 38,
    w: 20,
    d: 18,
    floors: 4,
    rotation: Math.PI / 2,
    material: 'plaster',
    sign: 'THE ALDER · RESIDENCES',
    accent: '#6d7779',
    price: 100,
    use: 'apartment',
  },
  {
    id: 'apartment-b',
    name: 'Apartment 02',
    x: 26,
    z: 37,
    w: 21,
    d: 20,
    floors: 4,
    rotation: -Math.PI / 2,
    material: 'brick',
    sign: '24 · UNION STREET',
    accent: '#6f665b',
    price: 100,
    use: 'apartment',
  },
  {
    id: 'warehouse',
    name: 'Warehouse 06',
    x: -30,
    z: -48,
    w: 23,
    d: 20,
    floors: 2,
    rotation: Math.PI / 2,
    material: 'industrial',
    sign: '06 / UNION STORAGE',
    accent: '#7c7966',
    price: 350,
    use: 'warehouse',
  },
  {
    id: 'pawn',
    name: 'Second Chance',
    x: 31,
    z: -49,
    w: 23,
    d: 22,
    floors: 2,
    rotation: -Math.PI / 2,
    material: 'industrial',
    sign: 'SECOND CHANCE · PAWN',
    accent: '#916b57',
    price: 150,
    use: 'shop',
  },
];
BUILDINGS.push(
  ...[
    ['alder-court', 'Alder Court', -88, 32, Math.PI / 2, 'plaster', '#657a70'],
    ['linden-house', 'Linden House', 88, 32, -Math.PI / 2, 'brick', '#8b705d'],
    ['mercer-court', 'Mercer Court', -88, -18, Math.PI / 2, 'brick', '#7b7569'],
    ['canal-house', 'Canal House', 88, -18, -Math.PI / 2, 'plaster', '#5f7786'],
  ].map(([id, name, x, z, rotation, material, accent]) => ({
    id: String(id),
    name: String(name),
    x: Number(x),
    z: Number(z),
    rotation: Number(rotation),
    material: String(material),
    accent: String(accent),
    sign: `${String(name).toUpperCase()} · APARTMENTS`,
    w: 30,
    d: 24,
    floors: 3,
    price: 0,
    use: 'apartment',
    layout: 'apartments' as const,
  })),
  ...[
    ['north-market', 'North Market', -25, -88, 0, 'shop', '#776c50'],
    ['foundry', 'Union Foundry', 26, -88, 0, 'warehouse', '#747873'],
    ['south-studio', 'Southbank Studio', -27, 88, Math.PI, 'shop', '#7d6c7f'],
    ['south-bakery', 'Southbank Bakery', 27, 88, Math.PI, 'cafe', '#87694b'],
  ].map(([id, name, x, z, rotation, use, accent]) => ({
    id: String(id),
    name: String(name),
    x: Number(x),
    z: Number(z),
    rotation: Number(rotation),
    use: String(use),
    accent: String(accent),
    material: 'brick',
    sign: String(name).toUpperCase(),
    w: 26,
    d: 22,
    floors: 2,
    price: 300,
    layout: 'rooms' as const,
  })),
);
BUILDINGS.push(
  {
    id: 'airport-terminal', name: 'Union Airport Terminal', sign: 'UNION AIRPORT',
    x: 21, z: -206, w: 25, d: 14, floors: 2, rotation: 0,
    material: 'plaster', accent: '#385c77', price: 0, use: 'airport',
  },
  {
    id: 'sky-restaurant', name: 'The Cloud Table', sign: 'THE CLOUD TABLE',
    x: 218, z: 18, w: 23, d: 13, floors: 2, rotation: -Math.PI / 2,
    material: 'plaster', accent: '#955d4b', price: 0, use: 'restaurant',
  },
  {
    id: 'police-station', name: 'Watch Island Police Station', sign: 'POLICE STATION',
    x: -213, z: -22, w: 24, d: 17, floors: 2, rotation: Math.PI / 2,
    material: 'stone', accent: '#395d82', price: 0, use: 'watch',
  },
  {
    id: 'prison', name: 'Southwatch Prison', sign: 'SOUTHWATCH PRISON',
    x: 18, z: 226, w: 26, d: 19, floors: 2, rotation: Math.PI,
    material: 'stone', accent: '#58664d', price: 0, use: 'prison',
  },
);
export function toWorld(b: Building, x: number, y: number, z: number): Vec3 {
  return {
    x: b.x + x * Math.cos(b.rotation) + z * Math.sin(b.rotation),
    y,
    z: b.z - x * Math.sin(b.rotation) + z * Math.cos(b.rotation),
  };
}
const LANDMARK_NAMES = new Map<string, string>([
  ['police', 'City Hall'],
  ['clinic', 'Union Hospital'],
  ['north-market', 'North Market'],
  ['foundry', 'Union Foundry'],
  ['south-studio', 'Southbank Studio'],
  ['airport-terminal', 'Union Airport Terminal'],
  ['sky-restaurant', 'The Cloud Table'],
  ['police-station', 'Watch Island Police Station'],
  ['prison', 'Southwatch Prison'],
]);

export const HOUSE_RING_RADIUS = 1.05;
export const HOUSES = BUILDINGS.filter((building) => !LANDMARK_NAMES.has(building.id)).map(
  (building, index) => ({
    id: building.id,
    name: 'House ' + String(index + 1).padStart(2, '0'),
    entrance: toWorld(building, 0, 0.04, building.d / 2 + 1.55),
  }),
);
const houseById = new Map(HOUSES.map((house) => [house.id, house]));
const buildingById = new Map(BUILDINGS.map((building) => [building.id, building]));

export function houseFor(id: string) {
  return houseById.get(id);
}

export function houseRoof(b: Building, number: number, floorHeight = b.layout === 'apartments' ? FLOOR_HEIGHT : 3.2) {
  return {
    eave: b.floors * floorHeight + (b.layout === 'apartments' ? 0.08 : 0.375) + 0.17,
    halfDepth: b.d / 2 + 0.51,
    rise: Math.min(5.55, 3.8 + b.d * 0.045 + (number % 3) * 0.25),
  };
}

export function buildingDisplayName(building: Building): string {
  return LANDMARK_NAMES.get(building.id) ?? houseFor(building.id)?.name ?? building.name;
}

export function onHouseRing(
  position: Vec3,
  house: (typeof HOUSES)[number],
  radius = HOUSE_RING_RADIUS,
): boolean {
  return (
    position.y <= 0.65 && Math.hypot(position.x - house.entrance.x, position.z - house.entrance.z) <= radius
  );
}

export function canEnterHouse(player: Pick<Player, 'id' | 'admin'>, door: Door, now = Date.now()): boolean {
  return Boolean(player.admin || door.owner === player.id || door.coowners.includes(player.id) ||
    (door.renter === player.id && (door.rentedUntil ?? 0) > now));
}

export function houseContains(id: string, position: Vec3): boolean {
  const building = buildingById.get(id);
  if (!building) return false;
  const dx = position.x - building.x;
  const dz = position.z - building.z;
  const sin = Math.sin(building.rotation);
  const cos = Math.cos(building.rotation);
  return (
    Math.abs(dx * cos - dz * sin) < building.w / 2 - 0.15 &&
    Math.abs(dx * sin + dz * cos) < building.d / 2 - 0.15
  );
}

// An open door stays solid for an uninvited visitor approaching from outside.
export function houseEntryBarriers(player: Player, position: Vec3, doors: Door[], now = Date.now()): Box[] {
  const barriers: Box[] = [];
  for (const door of doors) {
    if (!door.open || !houseFor(door.id) || canEnterHouse(player, door, now) || houseContains(door.id, position))
      continue;
    const box = doorBox(door);
    const axis = box.w < box.d ? 'x' : 'z';
    const sign = Math.sign(axis === 'x' ? Math.sin(door.rotation) : Math.cos(door.rotation));
    const outside = (position[axis] - box[axis]) * sign;
    const clearance = (axis === 'x' ? box.w : box.d) / 2 + PLAYER_RADIUS;
    // Once outside, finish clearing the door without letting the resident turn back inside.
    if (outside > 0 && outside < clearance) box[axis] -= (clearance - outside) * sign;
    barriers.push(box);
  }
  return barriers;
}

export function localBox(
  b: Building,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  material: string,
): Block {
  const p = toWorld(b, x, y, z),
    side = Math.abs(Math.sin(b.rotation)) > 0.5;
  return { ...p, w: side ? d : w, h, d: side ? w : d, material };
}
export const MAINFRAMES = HOUSES.map((house) => {
  const building = BUILDINGS.find((candidate) => candidate.id === house.id)!;
  const desk = localBox(building, 2.45, 0.51, building.d / 2 - 3.4, 1.28, 0.86, 0.66, 'metal');
  const screen = localBox(building, 2.45, 1.29, building.d / 2 - 3.52, 0.99, 0.54, 0.24, 'metal');
  return { id: house.id, rotation: building.rotation, desk, screen };
});

export const VIBE_MAINFRAMES = HOUSES.map((house) => {
  const building = buildingById.get(house.id)!;
  const screen = localBox(building, 2.45, 1.44, building.d / 2 + 0.09, 0.99, 0.54, 0.18, 'metal');
  return { id: house.id, rotation: building.rotation, screen };
});

export const BLOCKS: Block[] = [];
export const INITIAL_DOORS: Door[] = [];
export const ROOMS: { name: string; building: string; property: string; box: Box }[] = [];
const legacyHouseBlocks = new Set<Block>();
const legacyHouseDoors = new Set<string>();
const houseShells: Block[] = [];

export const PUBLIC_FURNITURE = {
  dentalChairs: [[6.3, -4.6], [6.3, -7.5]],
  diningTables: [[-6.7, 2], [-6.7, -2.6], [5.9, 2], [5.9, -2.6]],
  parkTrees: [[188, -10], [198, -22], [208, -28], [211, -12], [232, 11], [189, 13]],
  parkBenches: [[202, -12], [202, -24]],
  parkColumns: [[199, -20], [199, -16], [203, -20], [203, -16]],
  parkBeds: [[188, -8], [194, -12], [207, -18], [213, -15], [198, -27], [201, -29]],
  pathLamps: [[13.45, 129.8], [201, 3.8], [197, -18], [213, -25], [-194, 4.2], [-201, -13],
    [-221, 16], [4.3, 190], [-4.3, 200], [13, 227], [4.25, -189], [10, -195], [-37, -220], [-100.4, 21]],
} as const;

/** A partition with a real opening, optionally fitted with a property door. */
function partition(
  b: Building,
  level: number,
  x: number,
  z: number,
  length: number,
  alongX: boolean,
  gap = 0,
  property?: { id: string; name: string },
) {
  const base = level * FLOOR_HEIGHT;
  const add = (offset: number, y: number, span: number, h: number) =>
    BLOCKS.push(
      localBox(
        b,
        x + (alongX ? offset : 0),
        base + y,
        z + (alongX ? 0 : offset),
        alongX ? span : 0.2,
        h,
        alongX ? 0.2 : span,
        'plaster',
      ),
    );
  const opening = 1.65;
  for (const [lo, hi] of [
    [-length / 2, gap - opening / 2],
    [gap + opening / 2, length / 2],
  ])
    if (hi > lo) add((lo + hi) / 2, 1.7, hi - lo, 3.4);
  add(gap, 3.1, opening, 0.6);
  if (property) {
    const at = toWorld(b, x + (alongX ? gap : 0), base + 0.08, z + (alongX ? 0 : gap));
    INITIAL_DOORS.push({
      ...at,
      ...property,
      width: 1.62,
      height: 2.72,
      rotation: b.rotation + (alongX ? 0 : Math.PI / 2),
      price: 180 + level * 40,
      owner: null,
      coowners: [],
      locked: false,
      open: false,
    });
  }
}

function interiors(b: Building) {
  const room = (name: string, property: string, level: number, x: number, z: number, w: number, d: number) =>
    ROOMS.push({
      name,
      property,
      building: b.id,
      box: localBox(b, x, level * FLOOR_HEIGHT + 1.7, z, w, 3.3, d, 'floor'),
    });
  if (b.layout === 'rooms') {
    partition(b, 0, 0, -2, b.w - 0.8, true, 0);
    partition(b, 0, 0, -7.2, 7.2, false, 2.6);
    room('Front room', b.id, 0, 0, 4.5, b.w - 1, 12.6);
    room('Workshop', b.id, 0, -6.5, -6.4, 12.5, 8.2);
    room('Back office', b.id, 0, 6.5, -6.4, 12.5, 8.2);
  }
  if (b.layout !== 'apartments') return;
  for (let level = 0; level < b.floors; level++) {
    const base = level * FLOOR_HEIGHT;
    // Split upper floor slabs around the stairwell; side galleries connect each landing to the hall.
    if (level > 0) {
      BLOCKS.push(localBox(b, -8.05, base + 0.04, 0, 13.9, 0.08, b.d, 'floor'));
      BLOCKS.push(localBox(b, 8.05, base + 0.04, 0, 13.9, 0.08, b.d, 'floor'));
      BLOCKS.push(localBox(b, 0, base + 0.04, 5.6, 2.2, 0.08, 12.8, 'floor'));
      BLOCKS.push(localBox(b, 0, base + 0.04, -10.3, 2.2, 0.08, 3.4, 'floor'));
      for (const side of [-1, 1]) {
        BLOCKS.push(localBox(b, side * 1.06, base + 1.08, -4.7, 0.06, 0.06, 7.8, 'metal'));
        for (const z of [-1.2, -3.6, -6, -8.4])
          BLOCKS.push(localBox(b, side * 1.06, base + 0.56, z, 0.05, 1.04, 0.05, 'metal'));
      }
    }
    for (const side of [-1, 1]) {
      const number = `${level + 1}0${side < 0 ? 1 : 2}`;
      const property = { id: `${b.id}-${number}`, name: `${b.name} ${number}` };
      partition(b, level, side * 2.3, 0, b.d - 0.8, false, 4.5, property);
      partition(b, level, side * 8.45, -2, 12.3, true, -side * 2);
      partition(b, level, side * 10, -6.8, 9.6, false, 2.6);
      room('Living room / kitchen', property.id, level, side * 8.5, 4.75, 11.9, 12.8);
      room('Bedroom', property.id, level, side * 6.15, -6.8, 7.3, 9.1);
      room('Bathroom', property.id, level, side * 12.4, -6.8, 4.3, 9.1);
      // A fixed kitchenette leaves the rest of each apartment free for player furnishings.
      BLOCKS.push(localBox(b, side * 13.9, base + 0.5, 7.8, 1.1, 1, 4, 'wood'));
    }
    if (level < b.floors - 1)
      for (let step = 1; step <= 20; step++) {
        const y = base + 0.08 + (step * FLOOR_HEIGHT) / 20;
        const z = -1 - (step - 0.5) * 0.38;
        BLOCKS.push(localBox(b, 0, y - 0.085, z, 1.9, 0.17, 0.38, 'concrete'));
        if (step % 4 === 0)
          for (const side of [-1, 1])
            BLOCKS.push(localBox(b, side * 1.035, y + 0.48, z, 0.05, 0.96, 0.05, 'metal'));
      }
  }
}
for (const b of BUILDINGS) {
  const add = (x: number, y: number, z: number, w: number, h: number, d: number, m = b.material) =>
    BLOCKS.push(localBox(b, x, y, z, w, h, d, m));
  const firstBlock = BLOCKS.length;
  add(0, 0.04, 0, b.w, 0.08, b.d, 'floor');
  // Ground floors are hollow, with one real doorway per building.
  add(-b.w / 2 + 0.2, 1.7, 0, 0.4, 3.4, b.d);
  add(b.w / 2 - 0.2, 1.7, 0, 0.4, 3.4, b.d);
  add(0, 1.7, -b.d / 2 + 0.2, b.w, 3.4, 0.4);
  const wing = (b.w - 1.65) / 2;
  add(-(b.w + 1.65) / 4, 1.7, b.d / 2 - 0.2, wing, 3.4, 0.4);
  add((b.w + 1.65) / 4, 1.7, b.d / 2 - 0.2, wing, 3.4, 0.4);
  add(0, 3.06, b.d / 2 - 0.2, 1.65, 0.68, 0.4);
  if (b.layout === 'apartments') {
    for (let level = 1; level < b.floors; level++) {
      const y = level * FLOOR_HEIGHT + 1.7;
      add(-b.w / 2 + 0.2, y, 0, 0.4, 3.4, b.d);
      add(b.w / 2 - 0.2, y, 0, 0.4, 3.4, b.d);
      add(0, y, -b.d / 2 + 0.2, b.w, 3.4, 0.4);
      add(0, y, b.d / 2 - 0.2, b.w, 3.4, 0.4);
    }
    add(0, b.floors * FLOOR_HEIGHT + 0.04, 0, b.w, 0.08, b.d, 'concrete');
  } else {
    add(0, 3.4 + (b.floors - 1) * 1.6, 0, b.w, (b.floors - 1) * 3.2, b.d);
    add(0, b.floors * 3.2 + 0.2, 0, b.w + 0.45, 0.35, b.d + 0.45, 'concrete');
  }
  const dp = toWorld(b, 0, 0, b.d / 2 - 0.18);
  INITIAL_DOORS.push({
    id: b.id,
    name: b.name,
    x: dp.x,
    z: dp.z,
    width: 1.62,
    height: 2.72,
    rotation: b.rotation,
    price: b.price,
    owner: null,
    coowners: [],
    locked: false,
    open: false,
    ...(b.use === 'police' ? { group: 'government' as const } : {}),
    ...(b.layout === 'apartments' ? { public: true, name: `${b.name} lobby` } : {}),
    ...(['clinic', 'airport', 'restaurant', 'watch', 'prison'].includes(b.use) ? { public: true } : {}),
  });
  const firstInteriorDoor = INITIAL_DOORS.length;
  interiors(b);
  if (['shop', 'arms', 'clinic', 'cafe'].includes(b.use))
    add(-3.3, 0.6, b.layout ? 4 : -2.5, 4.5, 1.2, 0.9, 'wood');
  const house = houseFor(b.id);
  if (!house) continue;
  for (const block of BLOCKS.slice(firstBlock)) legacyHouseBlocks.add(block);
  for (const door of INITIAL_DOORS.slice(firstInteriorDoor)) legacyHouseDoors.add(door.id);
  const { eave, halfDepth, rise } = houseRoof(b, HOUSES.indexOf(house) + 1);
  const shell = (x: number, y: number, z: number, w: number, h: number, d: number, material = b.material) =>
    houseShells.push(localBox(b, x, y, z, w, h, d, material));
  shell(0, 0.04, 0, b.w, 0.08, b.d, 'floor');
  for (const sign of [-1, 1]) {
    shell(sign * (b.w / 2 - 0.2), eave / 2, 0, 0.4, eave, b.d);
    shell(sign * ((b.w + 1.65) / 4 - 0.2), eave / 2, b.d / 2 - 0.2, wing - 0.4, eave, 0.4);
  }
  shell(0, eave / 2, -b.d / 2 + 0.2, b.w - 0.8, eave, 0.4);
  shell(0, (eave + 2.72) / 2, b.d / 2 - 0.2, 1.65, eave - 2.72, 0.4);
  // Thin collision strips follow the pitched roof without adding an interior slab.
  const strips = 20;
  const width = b.d / strips;
  for (let i = 0; i < strips; i++) {
    const z = (i + 0.5) * width - b.d / 2;
    const gable = rise * (1 - (Math.abs(z) + width / 2) / halfDepth);
    shell(0, eave + gable + 0.08, z, b.w, 0.3, width + 0.01, 'collision');
    for (const sign of [-1, 1])
      shell(sign * (b.w / 2 - 0.2), eave + gable / 2, z, 0.4, gable, width + 0.01, 'collision');
  }
}

const hospital = buildingById.get('clinic')!;
partition(hospital, 0, 3.2, -3.6, 13.1, false, 2.7);
BLOCKS.push(localBox(hospital, 6.8, 1.7, 2.9, 7.1, 3.4, 0.22, 'plaster'));
ROOMS.push({
  name: 'Dental Clinic', building: hospital.id, property: hospital.id,
  box: localBox(hospital, 6.85, 1.7, -3.6, 7.1, 3.2, 12.6, 'floor'),
});
for (const [x, z] of PUBLIC_FURNITURE.dentalChairs)
  BLOCKS.push(localBox(hospital, x, 0.60, z, 1.28, 1.2, 1.8, 'collision'));
BLOCKS.push(localBox(hospital, 8.3, 0.83, -8.9, 3.15, 1.66, 0.80, 'collision'));
const restaurant = buildingById.get('sky-restaurant')!;
for (const [x, z] of PUBLIC_FURNITURE.diningTables) {
  BLOCKS.push(localBox(restaurant, x, 0.43, z, 1.74, 0.86, 1.24, 'collision'));
  for (const side of [-1, 1])
    BLOCKS.push(localBox(restaurant, x, 0.54, z + side * 1.0, 0.59, 1.08, 0.61, 'collision'));
}
for (const [x, z] of PUBLIC_FURNITURE.parkTrees)
  BLOCKS.push({ x, y: 1.2, z, w: 0.48, h: 2.4, d: 0.48, material: 'collision' });
for (const [x, z] of PUBLIC_FURNITURE.parkBenches)
  BLOCKS.push({ x, y: 0.49, z, w: 2.5, h: 0.98, d: 0.66, material: 'collision' });
for (const [x, z] of PUBLIC_FURNITURE.parkColumns)
  BLOCKS.push({ x, y: 1.61, z, w: 0.29, h: 3.22, d: 0.29, material: 'collision' });
for (const [x, z] of PUBLIC_FURNITURE.parkBeds)
  BLOCKS.push({ x, y: 0.15, z, w: 1.36, h: 0.30, d: 1.36, material: 'collision' });
for (const [x, z] of PUBLIC_FURNITURE.pathLamps)
  BLOCKS.push({ x, y: 1.48, z, w: 0.23, h: 2.96, d: 0.23, material: 'collision' });
for (const id of ['police-station', 'prison', 'airport-terminal']) {
  const facility = buildingById.get(id)!;
  BLOCKS.push(localBox(facility, 4.8, 0.58, -1.3, 4.35, 1.16, 0.92, 'collision'));
}
for (const mainframe of MAINFRAMES) {
  for (const box of [mainframe.desk, mainframe.screen]) {
    const block = { ...box, material: 'collision' };
    BLOCKS.push(block);
    legacyHouseBlocks.add(block);
  }
}

// The cell is inside Southwatch Prison. Its original door ID continues to identify the lock.
const prison = buildingById.get('prison')!;
const cell = toWorld(prison, -6, 0, -2.2);
export const SOUTHWATCH_CELL_BLOCKS: Block[] = [
  localBox(prison, -9, 1.55, -5.8, 0.25, 3.1, 7.2, 'stone'),
  localBox(prison, -3, 1.55, -5.8, 0.25, 3.1, 7.2, 'stone'),
  localBox(prison, -7.9, 1.5, -2.2, 2.2, 3, 0.15, 'bars'),
  localBox(prison, -4.1, 1.5, -2.2, 2.2, 3, 0.15, 'bars'),
  localBox(prison, -6, 2.9, -2.2, 1.65, 0.2, 0.15, 'metal'),
  localBox(prison, -6.6, 0.36, -7.55, 2.12, 0.72, 0.84, 'collision'),
];
BLOCKS.push(...SOUTHWATCH_CELL_BLOCKS);
export const LEGACY_CELL_DOOR: Door = {
  id: 'cell',
  name: 'Holding cell',
  x: -5,
  z: -38,
  width: 1.6,
  height: 2.8,
  rotation: 0,
  price: 0,
  owner: null,
  coowners: [],
  locked: true,
  open: false,
  group: 'government',
};
INITIAL_DOORS.push({ ...LEGACY_CELL_DOOR, x: cell.x, z: cell.z, rotation: prison.rotation });
// Fountain/plaza, planters, and bridge rails also exist on the server.
BLOCKS.push(
  { x: 0, y: 16, z: -83, w: 8, h: 32, d: 8, material: 'collision' },
  { x: FOUNTAIN.x, y: 1.32, z: FOUNTAIN.z, w: 1.1, h: 2.64, d: 1.1, material: 'collision' },
  ...BRIDGE_RAILS,
);
// Residents step onto these low curbs; road vehicles can roll across them.
for (const x of [-13.7, 13.7])
  BLOCKS.push({ x, y: 0.05, z: 8, w: 0.25, h: 0.1, d: 25, material: 'concrete' });
// The covered waste bin on the walkable side of the south wall.
const theater = THEATER_SITE;
BLOCKS.push({ x: theater.x, y: 2.7, z: theater.z - theater.depth / 2, w: theater.width, h: 5.4, d: 0.35, material: 'collision' });
for (const side of [-1, 1]) {
  BLOCKS.push(
    { x: theater.x + side * theater.width / 2, y: 2.7, z: theater.z, w: 0.4, h: 5.4, d: theater.depth, material: 'collision' },
    { x: theater.x + side * (theater.width / 4 + 1.125), y: 2.7, z: theater.z + theater.depth / 2, w: theater.width / 2 - 2.25, h: 5.4, d: 0.4, material: 'collision' },
  );
  for (let row = 0; row < 5; row++)
    BLOCKS.push({ x: theater.x + side * 5.65, y: 0.42, z: theater.z - 1.78 + row * 1.61, w: 6.76, h: 0.84, d: 0.58, material: 'collision' });
}
BLOCKS.push({ x: theater.x, y: 5.32, z: theater.z, w: theater.width, h: 0.28, d: theater.depth, material: 'collision' });
BLOCKS.push({ ...TOWN_WASTE, material: 'collision' });

// The shallow water floor is built from fitted strips so players can step into the basin.
for (let strip = -5; strip <= 5; strip++) {
  const dz = (2 * FOUNTAIN.radius) / 11;
  const z = strip * dz;
  const edge = Math.abs(z) + dz / 2;
  const width = 2 * Math.sqrt(FOUNTAIN.radius ** 2 - edge ** 2);
  if (width > 0.01)
    BLOCKS.push({
      x: FOUNTAIN.x,
      y: FOUNTAIN.floor / 2,
      z: FOUNTAIN.z + z,
      w: width,
      h: FOUNTAIN.floor,
      d: dz + 0.002,
      material: 'collision',
    });
}
const { offsetX: lampOffset, height: lampHeight, baseRadius: lampRadius } = DISTRICT_TREE_LAMP;
for (const [x, z] of DISTRICT_TREES) {
  BLOCKS.push({ x, y: 1, z, w: 0.44, h: 2, d: 0.44, material: 'collision' });
  BLOCKS.push({
    x: x + lampOffset,
    y: lampHeight / 2,
    z,
    w: lampRadius * 2,
    h: lampHeight,
    d: lampRadius * 2,
    material: 'collision',
  });
}

// The client builds these meshes from the same prop positions.
for (const { x, z, yaw } of DISTRICT_PARKED_CARS) {
  const side = Math.abs(Math.sin(yaw)) > 0.5;
  BLOCKS.push({ x, y: 0.7, z, w: side ? 4.2 : 1.7, h: 1.4, d: side ? 1.7 : 4.2, material: 'collision' });
}
for (const { x, z, w, h, d, treeZ, benchX, benchZ } of UNION_SQUARE_PLANTERS) {
  BLOCKS.push({ x, y: h / 2, z, w, h, d, material: 'planter' });
  BLOCKS.push({
    x: benchX,
    y: 0.57,
    z: benchZ + 0.025,
    w: 2.1,
    h: 1.14,
    d: 0.77,
    material: 'collision',
  });
  for (const tree of treeZ) BLOCKS.push({ x, y: 2.1, z: tree, w: 0.3, h: 3.6, d: 0.3, material: 'collision' });
}
for (const b of BUILDINGS) {
  const first = BLOCKS.length;
  if (b.use === 'cafe')
    for (const x of [-6, 5]) {
      BLOCKS.push(localBox(b, x, 0.39, 2, 1.25, 0.78, 1.25, 'collision'));
      for (const z of [0.7, 3.3]) BLOCKS.push(localBox(b, x, 0.52, z, 0.6, 1.04, 0.6, 'collision'));
    }
  if (b.use === 'warehouse')
    for (const x of [-7, 7]) BLOCKS.push(localBox(b, x, 1.25, -4, 1.6, 2.5, 1.2, 'collision'));
  if (houseFor(b.id)) for (const block of BLOCKS.slice(first)) legacyHouseBlocks.add(block);
}

export const VIBE_BLOCKS = [
  ...BILLBOARD_BLOCKS,
  ...BLOCKS.filter((block) => !legacyHouseBlocks.has(block)),
  { ...EXPEDITION_CONSOLE_DESK, material: 'collision' as const },
  ...houseShells,
  ...SHOWCASE_FLOORS,
  ...[...BRAND_ROOMS, ...BAZAAR_SHOPS].flatMap(venueBox),
  ...BRAND_ROOMS.flatMap(pavilionRoofBlocks),
  ...GAS_BLOCKS,
];
export const VIBE_ROOMS = ROOMS.filter(({ building }) => !houseFor(building));
export const isVibeDoor = (door: Door) => !legacyHouseDoors.has(door.id);
export function doorBox(d: Door): Box {
  const side = Math.abs(Math.sin(d.rotation)) > 0.5;
  return {
    x: d.x,
    y: (d.y ?? 0) + d.height / 2,
    z: d.z,
    w: side ? 0.22 : d.width,
    h: d.height,
    d: side ? d.width : 0.22,
  };
}
export function doorSolid(d: Door): Box | null {
  return d.open ? null : doorBox(d);
}
export function getStaticColliders(doors: Door[]): Box[] {
  return [...VIBE_BLOCKS, ...doors.filter((d) => !d.open && isVibeDoor(d)).map(doorBox)];
}
export function insideBuilding(position: Vec3): boolean {
  return [...BRAND_ROOMS, ...BAZAAR_SHOPS].some((room) => atVenue(position, room)) || BUILDINGS.some((b) => {
    const side = Math.abs(Math.sin(b.rotation)) > 0.5;
    return (
      Math.abs(position.x - b.x) < (side ? b.d : b.w) / 2 &&
      Math.abs(position.z - b.z) < (side ? b.w : b.d) / 2 &&
      position.y < b.floors * FLOOR_HEIGHT
    );
  });
}

export function districtAt(x: number, z: number, y = 0): string {
  const venue = ISLAND_VENUES.find((place) => atVenue({ x, y, z }, place));
  if (venue) return venue.name;
  if (onShowcaseLevel(x, y, z)) return SHOWCASE_ISLAND.name;
  const room = VIBE_ROOMS.find(
    ({ box }) =>
      Math.abs(x - box.x) < box.w / 2 &&
      Math.abs(z - box.z) < box.d / 2 &&
      Math.abs(y + 0.8 - box.y) < box.h / 2,
  );
  if (room) return `${INITIAL_DOORS.find((d) => d.id === room.property)?.name} · ${room.name}`;
  const inside = BUILDINGS.find((b) => {
    const s = Math.abs(Math.sin(b.rotation)) > 0.5;
    return Math.abs(x - b.x) < (s ? b.d : b.w) / 2 && Math.abs(z - b.z) < (s ? b.w : b.d) / 2;
  });
  const deck = deckAt(x, z);
  return (
    (inside ? buildingDisplayName(inside) : undefined) ??
    (deck?.id !== 'mainland' ? deck?.name ?? bridgeAt(x, z)?.name : undefined) ??
    (Math.abs(x) > 50
      ? x < 0
        ? 'West Alder'
        : 'Canal Quarter'
      : z > 64
        ? 'Southbank'
        : z < -64
          ? 'Foundry Ward'
          : z < -27
            ? 'Industrial Quarter'
            : z > 28
              ? 'Alder Row'
              : Math.abs(x) > 37
                ? 'Back Alleys'
                : 'Union Square')
  );
}
import { THEATER_SITE } from './theater.ts';
import { BRAND_ROOMS, BAZAAR_SHOPS, ISLAND_VENUES, atVenue, venueBox } from './island-venues.ts';
import { onShowcaseLevel, SHOWCASE_FLOORS, SHOWCASE_ISLAND } from './showcase.ts';
import { pavilionRoofBlocks } from './showcase-architecture.ts';
