import { BUILDINGS, toWorld, type Building } from './map.ts';
import { eyes, rayBox } from './movement.ts';
import { ISLAND_QUESTS } from './quest-island.ts';
import { DISTRICT_EVENTS, districtEventTime, type DistrictEvent } from './district-events.ts';
import type { Box, Vec3 } from './types.ts';

export const TOWN_INTERACT_RADIUS = 2.85;
type Visitor = Vec3 & { crouch?: boolean };
type Style = 'mayor' | 'dentist' | 'reception' | 'nurse' | 'runner' | 'weaver' | 'gardener';
type PatrolLeg = { from: Vec3; to: Vec3; heading: number; length: number };
type Patrol = { legs: PatrolLeg[]; length: number; speed: number; offset: number };

export interface TownNpc {
  id: string;
  name: string;
  role: string;
  style: Style;
  line: string;
  position: Vec3;
  heading: number;
  patrol?: Patrol;
  quest?: 'giver' | 'contact';
  event?: DistrictEvent;
}

export interface TownNpcPose extends Vec3 {
  heading: number;
  stride: number;
}

const hall = BUILDINGS.find(({ id }) => id === 'police')!;
const clinic = BUILDINGS.find(({ id }) => id === 'clinic')!;
const market = BUILDINGS.find(({ id }) => id === 'north-market')!;
const floor = (building: Building, x: number, z: number) => toWorld(building, x, 0.08, z);
const pavement = (x: number, z: number): Vec3 => ({ x, y: 0.04, z });

function patrol(points: Vec3[], speed: number, offset: number): Patrol {
  const legs = points.map((from, index) => {
    const to = points[(index + 1) % points.length];
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    return { from, to, heading: Math.atan2(dx, dz), length: Math.hypot(dx, dz) };
  });
  return { legs, length: legs.reduce((total, leg) => total + leg.length, 0), speed, offset };
}

const weaverPatrol = patrol(
  [
    pavement(-5.9, 6),
    pavement(-6.7, 15),
    pavement(-5.2, 24),
    pavement(-3, 28),
    pavement(-1.5, 18),
    pavement(-4.8, 14),
  ],
  1.22,
  11,
);
const gardenerPatrol = patrol(
  [
    pavement(5.5, -12),
    pavement(7.8, -4),
    pavement(6.35, 3.5),
    pavement(6.25, 14.5),
    pavement(3.6, 23.5),
    pavement(2.5, 17.5),
    pavement(5.35, 10),
    pavement(5.2, -2),
  ],
  1.08,
  27,
);
const nursePatrol = patrol(
  [floor(clinic, 0.4, -1), floor(clinic, 1.8, -1.1), floor(clinic, 1.9, 1.7), floor(clinic, 0.4, 2.3)],
  0.82,
  4,
);

const gardenPatrol = patrol([pavement(187, 0), pavement(201, 0), pavement(203, 9), pavement(205, 10)], 1.09, 12);
const airlinePatrol = patrol([pavement(0, -181), pavement(0, -192), pavement(15, -192), pavement(15, -196), pavement(13, -192)], 1.18, 8);
const watchPatrol = patrol([pavement(-182, 0), pavement(-198, 0), pavement(-201, -8)], 1.02, 6);
const supplyPatrol = patrol([pavement(0, 185), pavement(0, 198), pavement(5, 200)], 1.04, 18);

const islandQuestNpcs = ISLAND_QUESTS.flatMap(({ giver, contact, title }, index): TownNpc[] => {
  const route = patrol(giver.route.map(([x, z]) => pavement(x, z)), 0.85, index * 3);
  return [
    {
      id: giver.id, name: giver.name, role: title, style: (['weaver', 'reception', 'runner', 'gardener', 'nurse'] as const)[index],
      position: route.legs[0].from, heading: 0, patrol: route, quest: 'giver',
      line: 'There’s always something happening on Quest Island.',
    },
    {
      id: contact.id, name: contact.name, role: contact.place, style: 'runner',
      position: pavement(contact.x, contact.z), heading: -Math.PI / 4, quest: 'contact',
      line: 'The mainland quest guides can point you toward something to do here.',
    },
  ];
});

const eventGuests = DISTRICT_EVENTS.flatMap((event): TownNpc[] => {
  const names = ({
    party: ['Noa', 'Rory', 'Oona', 'Ashwin', 'Davi'],
    wedding: ['Elle', 'Nico', 'The officiant', 'Mara', 'Frankie', 'Wren'],
    fair: ['Moss', 'Elio', 'Fae', 'Cleo'],
    lanterns: ['Gabi', 'Reese', 'Lio'],
  })[event.kind];
  return names.map((name, i) => {
    const angle = (i / names.length) * 2 * Math.PI;
    const couple = event.kind === 'wedding' && i < 3;
    const x = event.x + (couple ? (i - 1) * 0.85 : Math.sin(angle) * 3);
    const z = event.z + (couple ? -1.65 - (i === 1 ? 0.6 : 0) : Math.cos(angle) * 3.7 + 1.8);
    const position = pavement(x, z);
    return {
      id: event.id + '-guest-' + i, name, role: event.name,
      style: (['weaver', 'reception', 'gardener', 'runner'] as const)[i % 4],
      line: event.kind === 'wedding' ? 'We’re about to start the ceremony. There’s room beside the aisle.'
        : 'Glad you made it. Stay a while!',
      position, heading: Math.atan2(event.x - x, event.z - z),
      patrol: event.kind === 'fair' || event.kind === 'lanterns'
        ? patrol([position, pavement(x + 1.2, z - 0.8), pavement(x - 0.8, z - 0.6)], 0.69, i * 2)
        : undefined,
      event,
    };
  });
});

const walkers = [
  { label: 'Showcase visitor', route: [[-30, -266], [-21, -265], [0, -265], [25, -265], [27, -267], [-30, -267]], names: ['Rae', 'Inez', 'Nico', 'Cora', 'Will', 'Jules', 'Lina', 'Bo'] },
  { label: 'Tournament spectator', route: [[-180, -3], [-187, -6], [-195, -2], [-195, 6], [-181, 6]], names: ['Pia', 'Tao', 'Moe', 'Sela', 'Zed', 'Ali'] },
  { label: 'Meetup visitor', route: [[219, -2.25], [221, -2.25], [223, 3], [240, 3], [246, 2], [246, -16], [241, -23], [222, -23], [220, -15]], names: ['Ash', 'Io', 'Finn', 'Wren', 'Luz', 'Sol', 'Eli', 'Nova'] },
  { label: 'Bazaar shopper', route: [[-3, 195], [-15, 194], [-26, 194], [-26, 197], [-25, 211], [-17, 223], [-11, 228], [-10, 225], [-10, 208], [-11, 199]], names: ['Kit', 'Oli', 'Aya', 'Cam', 'Sam', 'Kai', 'Mina', 'Ren'] },
  { label: 'District resident', route: [[-5, 29], [-5, 49], [-5, 56], [4.6, 56], [4.6, 43], [4.6, 30]], names: ['Sio', 'Cai', 'Lio', 'Freya', 'Aro', 'Nia'] },
  { label: 'Southbank pedestrian', route: [[-6, 33], [-6, 62], [-12, 62], [-12, 45], [-10, 33]], names: ['Tala', 'Nori', 'Asha', 'June'] },
].flatMap(({ label, route, names }, district) => names.map((name, index): TownNpc => {
  const path = patrol(route.map(([x, z]) => pavement(x, z)), 1.05 + (index % 3) * 0.07, index * 7 + district);
  return {
    id: `visitor-${district}-${index}`,
    name, role: label, style: (['runner', 'weaver', 'gardener', 'reception'] as const)[index % 4],
    position: path.legs[0].from, heading: 0, patrol: path,
    line: 'I’m taking a walk through the district.',
  };
}));

export const TOWN_NPCS: readonly TownNpc[] = [
  {
    id: 'mayor',
    name: 'Mayor Sable',
    role: 'City Hall',
    style: 'mayor',
    position: floor(hall, 3.15, -0.9),
    heading: -0.27,
    line: 'When the clinic needs a hand, City Hall listens. Thank you for taking the dispatch over.',
  },
  {
    id: 'dentist',
    name: 'Dr. Aster Reed',
    role: 'Dentist',
    style: 'dentist',
    position: floor(clinic, 8.6, -4.7),
    heading: clinic.rotation - 0.35,
    line: 'The supply cabinet is stocked again. That means I can open a second appointment this afternoon.',
  },
  {
    id: 'nurse-mira',
    name: 'Mira Vale',
    role: 'Reception nurse',
    style: 'reception',
    position: floor(clinic, -3.3, -3.65),
    heading: clinic.rotation,
    line: 'Welcome to Union Hospital. The dental clinic is on the other side of the lobby.',
  },
  {
    id: 'nurse-lark',
    name: 'Lark Fen',
    role: 'Clinic nurse',
    style: 'nurse',
    position: nursePatrol.legs[0].from,
    heading: clinic.rotation,
    patrol: nursePatrol,
    line: 'I’m checking the rooms before the next round. Mira can help you at reception.',
  },
  {
    id: 'hospital-guide',
    name: 'Bri Han',
    role: 'Hospital guide',
    style: 'nurse',
    position: floor(clinic, -3.2, 1.35),
    heading: clinic.rotation,
    line: 'Check in with Mira at reception. Dr. Reed sees dental patients through the lobby.',
  },
  {
    id: 'square-host',
    name: 'Nila Vara',
    role: 'Union Square host',
    style: 'weaver',
    position: pavement(-7.7, 20),
    heading: 0.3,
    line: 'Welcome to Union Square. If you want to show someone your project, take the north bridge to the Brand Showcase.',
  },
  {
    id: 'meetup-host',
    name: 'Dev Imani',
    role: 'Community host',
    style: 'runner',
    position: pavement(12.75, 17.4),
    heading: -0.45,
    line: 'Planning a group discussion? Cross the east bridge to Meetup Commons and claim an open stall.',
  },
  {
    id: 'market-runner',
    name: 'Tavi Wren',
    role: 'Market runner',
    style: 'runner',
    position: toWorld(market, 2.45, 0.04, market.d / 2 + 1.8),
    heading: market.rotation + 0.45,
    line: 'I’m out front until the last market orders go out.',
  },
  {
    id: 'weaver',
    name: 'Iona Briar',
    role: 'Weaver',
    style: 'weaver',
    position: weaverPatrol.legs[0].from,
    heading: 0,
    patrol: weaverPatrol,
    line: 'I’m testing the dye in daylight. The wool looks different out here than it did at the loom.',
  },
  {
    id: 'gardener',
    name: 'Rowan Pike',
    role: 'Gardener',
    style: 'gardener',
    position: gardenerPatrol.legs[0].from,
    heading: 0,
    patrol: gardenerPatrol,
    line: 'The beds by the fountain get the morning sun. I planted the mint there this week.',
  },
  {
    id: 'park-guide', name: 'Esme Fern', role: 'Sky Gardens guide', style: 'gardener',
    position: gardenPatrol.legs[0].from, heading: 0, patrol: gardenPatrol,
    line: 'I take the bridge route every morning. The gardens look different once the lanterns come on.',
  },
  {
    id: 'airport-porter', name: 'Jonah Gale', role: 'Airport porter', style: 'runner',
    position: airlinePatrol.legs[0].from, heading: 0, patrol: airlinePatrol,
    line: 'Flights are free. Find the lighted boarding ring and choose a destination.',
  },
  {
    id: 'watch-guide', name: 'Anika Flint', role: 'Watch Island guide', style: 'weaver',
    position: watchPatrol.legs[0].from, heading: 0, patrol: watchPatrol,
    line: 'I check the public paths once in the morning and once at dusk.',
  },
  {
    id: 'southwatch-caretaker', name: 'Marin Ash', role: 'Southwatch caretaker', style: 'runner',
    position: supplyPatrol.legs[0].from, heading: 0, patrol: supplyPatrol,
    line: 'Have a look at the old stonework on the way past the bridge.',
  },
  {
    id: 'restaurant-host', name: 'Ari Rowan', role: 'Restaurant host', style: 'reception',
    position: pavement(208, 18), heading: 1.15,
    line: 'We set the tables out when the garden lights come on.',
  },
  ...walkers,
  ...islandQuestNpcs,
  ...eventGuests,
];

const townNpcById = new Map(TOWN_NPCS.map((npc) => [npc.id, npc]));

export function townNpcFor(id: string): TownNpc | undefined {
  return townNpcById.get(id);
}

export function townNpcActive(npc: TownNpc, time: number): boolean {
  return !npc.event || districtEventTime(npc.event, time).live;
}

export function townNpcPose(npc: TownNpc, time: number): TownNpcPose {
  const route = npc.patrol;
  if (!route) return { ...npc.position, heading: npc.heading, stride: 0 };

  const traveled = (time / 1000) * route.speed + route.offset;
  let remaining = ((traveled % route.length) + route.length) % route.length;
  for (let i = 0; i < route.legs.length; i++) {
    const leg = route.legs[i];
    if (remaining >= leg.length) {
      remaining -= leg.length;
      continue;
    }
    const progress = remaining / leg.length;
    const previous = route.legs[(i + route.legs.length - 1) % route.legs.length].heading;
    const turn = Math.atan2(Math.sin(leg.heading - previous), Math.cos(leg.heading - previous));
    return {
      x: leg.from.x + (leg.to.x - leg.from.x) * progress,
      y: leg.from.y + (leg.to.y - leg.from.y) * progress,
      z: leg.from.z + (leg.to.z - leg.from.z) * progress,
      heading: previous + turn * Math.min(1, remaining / 0.38),
      stride: ((traveled % 1.12) / 1.12) * 2 * Math.PI,
    };
  }
  return { ...npc.position, heading: npc.heading, stride: 0 };
}

export function townNpcAimHeight(npc: TownNpc): number {
  return npc.style === 'mayor' ? 1.28 : 1.6;
}

export function withinTownNpcReach(
  npc: TownNpc,
  pose: TownNpcPose,
  visitor: Visitor,
  colliders: Box[],
): boolean {
  if (
    Math.abs(visitor.y - pose.y) > 0.95 ||
    Math.hypot(visitor.x - pose.x, visitor.z - pose.z) > TOWN_INTERACT_RADIUS
  )
    return false;

  const from = eyes(visitor);
  const dx = pose.x - from.x;
  const dy = pose.y + townNpcAimHeight(npc) - from.y;
  const dz = pose.z - from.z;
  const range = Math.hypot(dx, dy, dz);
  if (range < 0.07) return true;
  const direction = { x: dx / range, y: dy / range, z: dz / range };
  return !colliders.some((box) => rayBox(from, direction, box, range - 0.04) !== null);
}
