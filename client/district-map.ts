import { BLOCKS, BUILDINGS, FLOOR_HEIGHT, LOOP_ROAD_WIDTH, toWorld } from '../shared/map.ts';
import { BRIDGES, ISLAND_PATHS, RUNWAYS, WORLD_DECKS, WORLD_EXTENT } from '../shared/sky-district.ts';
import { THEATER_SITE } from '../shared/theater.ts';
import { ARENA, BRAND_ROOMS, ISLAND_STREETS, MEETUP, BAZAAR_SHOPS, SHOWCASE } from '../shared/island-venues.ts';
import { SHOWCASE_ISLAND, SHOWCASE_PAD } from '../shared/showcase.ts';
import type { Vec3 } from '../shared/types.ts';

export const MAP_RADIUS = WORLD_EXTENT + 12;
export const SHOWCASE_MAP_RADIUS = 71;
export const MAP_ASPECT = 135 / 106;

export type MapPose = Vec3 & { yaw: number };

export function playerMapPose({ x, y, z, yaw }: MapPose, roadHeading?: number): MapPose {
  // Road vehicles face +Z at heading zero, while on-foot yaw zero faces -Z.
  return { x, y, z, yaw: roadHeading === undefined ? yaw : roadHeading + Math.PI };
}

const angle = -0.14;
const cosine = Math.cos(angle);
const sine = Math.sin(angle);
const incline = 0.73;
const rise = Math.sqrt(1 - incline * incline);

export function mapPosition(x: number, z: number, y = 0, upper = false): { x: number; y: number } {
  const width = 2 * (upper ? SHOWCASE_MAP_RADIUS : MAP_RADIUS);
  return {
    x: 0.5 + (x * cosine - z * sine) / width,
    y: 0.5 + (((x * sine + z * cosine) * incline - y * rise) / width) * MAP_ASPECT,
  };
}

export function mapHeading(yaw: number): number {
  const front = mapPosition(-Math.sin(yaw), -Math.cos(yaw));
  return Math.atan2(front.x - 0.5, (0.5 - front.y) / MAP_ASPECT);
}

type Point = { x: number; z: number };
type Volume = { corners: Point[]; height: number };

/** One cached drawing of the live district footprints, road centerlines and roof heights. */
export function createDistrictMap(upper = false): HTMLCanvasElement {
  const size = 1600;
  const image = document.createElement('canvas');
  image.width = size;
  image.height = Math.round(size / MAP_ASPECT);
  const ctx = image.getContext('2d')!;
  const scale = size / (2 * MAP_RADIUS);
  const world = (point: Point, height = 0) => {
    const projected = mapPosition(point.x, point.z, height, upper);
    return { x: projected.x * size, y: projected.y * image.height };
  };
  const polygon = (corners: (Point & { height?: number })[], fill: string, stroke?: string) => {
    ctx.beginPath();
    for (const [i, corner] of corners.entries()) {
      const p = world(corner, corner.height);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }
  };
  const rect = (x: number, z: number, w: number, d: number): Point[] => [
    { x: x - w / 2, z: z - d / 2 },
    { x: x + w / 2, z: z - d / 2 },
    { x: x + w / 2, z: z + d / 2 },
    { x: x - w / 2, z: z + d / 2 },
  ];

  ctx.fillStyle = '#191a1c';
  ctx.fillRect(0, 0, image.width, image.height);
  const outline = (x: number, z: number, radius: number, height = 0) =>
    Array.from({ length: 96 }, (_, i) => {
      const heading = (i / 96) * Math.PI * 2;
      return { x: x + radius * Math.cos(heading), z: z + radius * Math.sin(heading), height };
    });
  if (upper) {
    polygon(outline(0, 0, SHOWCASE_ISLAND.radius - 1.3, -3), '#23262d', '#41444c');
    polygon(outline(0, 0, SHOWCASE_ISLAND.radius), '#333c39', '#727a71');
    polygon(rect(0, 0, 91, 10), '#555b5e');
    polygon(rect(SHOWCASE_PAD.x, 28.5, 5.5, 57), '#555b5e');
    polygon(rect(SHOWCASE_PAD.x, SHOWCASE_PAD.z, SHOWCASE_PAD.width, SHOWCASE_PAD.depth), '#464955', '#b48c64');
    polygon(rect(SHOWCASE.x, SHOWCASE.z, SHOWCASE.width, SHOWCASE.depth), '#594b43', '#9a8d80');
    for (const room of BRAND_ROOMS) {
      const corners = rect(room.x, room.z, room.width, room.depth);
      const roof = corners.map((p) => ({ ...p, height: room.height }));
      for (const edge of [1, 2]) {
        const next = (edge + 1) % corners.length;
        polygon([corners[edge], corners[next], roof[next], roof[edge]], '#272a31');
      }
      polygon(roof, room.color, '#918777');
      polygon(rect(room.x, room.z + room.front * (room.depth / 2 + 2), 2.8, 4.2), '#ada292');
    }
    return image;
  }
  for (const deck of WORLD_DECKS) polygon(outline(deck.x, deck.z, deck.radius - 1.6, -6), '#212326', '#2c2e32');
  for (const bridge of BRIDGES) {
    const center = (bridge.start + bridge.end) / 2;
    const span = bridge.end - bridge.start;
    const footprint = bridge.axis === 'x'
      ? rect(center, 0, span, bridge.width)
      : rect(0, center, bridge.width, span);
    polygon(footprint.map(p => ({ ...p, height: -2.1 })), '#222427', '#35373a');
    polygon(footprint, '#575b5f', '#85898a');
  }
  for (const deck of WORLD_DECKS) polygon(outline(deck.x, deck.z, deck.radius), '#2a2b2e', '#66696d');
  for (const [x, z, w, d] of ISLAND_PATHS) polygon(rect(x, z, w, d), '#676b6d');
  for (const [x, z, w, d] of ISLAND_STREETS) polygon(rect(x, z, w, d), '#53565c');
  for (const runway of RUNWAYS) {
    polygon(rect(runway.x, runway.z, runway.w, runway.d), '#41464b', '#929797');
    ctx.beginPath();
    const span = runway.axis === 'x' ? runway.w : runway.d;
    const ends = [-0.43, 0.43].map((side) => world({
      x: runway.x + (runway.axis === 'x' ? side * span : 0),
      z: runway.z + (runway.axis === 'z' ? side * span : 0),
    }));
    ctx.moveTo(ends[0].x, ends[0].y);
    ctx.lineTo(ends[1].x, ends[1].y);
    ctx.setLineDash([3.7 * scale, 4.1 * scale]);
    ctx.strokeStyle = '#babdbd';
    ctx.lineWidth = 0.35 * scale;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Dimensions follow the perimeter lanes, central avenue and plaza shown by City.ground.
  for (const x of [-67, 67]) polygon(rect(x, 0, LOOP_ROAD_WIDTH, 214), '#777a7d');
  for (const z of [-66, 66]) polygon(rect(0, z, 214, LOOP_ROAD_WIDTH), '#777a7d');
  polygon(rect(0, -36.5, 14, 59), '#828487');
  polygon(rect(0, 43.5, 14, 41), '#828487');
  polygon(rect(-40.5, -29, 51, 9), '#777a7d');
  polygon(rect(40.5, -29, 51, 9), '#777a7d');
  polygon(rect(0, 8, 28, 25), '#727578', '#929497');

  const streetLine = (x: number, z: number, endX: number, endZ: number) => {
    const start = world({ x, z });
    const end = world({ x: endX, z: endZ });
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  };
  ctx.beginPath();
  for (const x of [-67, 67]) streetLine(x, -104, x, 104);
  for (const z of [-66, 66]) streetLine(-104, z, 104, z);
  streetLine(0, -66, 0, -7);
  streetLine(0, 25, 0, 64);
  ctx.strokeStyle = '#b7b9b9b0';
  ctx.lineWidth = 0.23 * scale;
  ctx.setLineDash([3 * scale, 4 * scale]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Draw the near faces over the far ones. Coordinates come from the same map as collisions.
  const volumes: Volume[] = BUILDINGS.map((b) => ({
    corners: rect(0, 0, b.w, b.d).map(({ x, z }) => toWorld(b, x, 0, z)),
    height: b.floors * FLOOR_HEIGHT,
  }));
  volumes.push({ corners: rect(THEATER_SITE.x, THEATER_SITE.z, THEATER_SITE.width, THEATER_SITE.depth), height: 5.6 });
  for (const room of BAZAAR_SHOPS)
    volumes.push({ corners: rect(room.x, room.z, room.width, room.depth), height: room.height });
  for (const venue of [ARENA, MEETUP])
    polygon(rect(venue.x, venue.z, venue.width, venue.depth), '#4e5459', '#9a8d80');
  volumes.push({ corners: rect(0, -0.2, 18, 11.65), height: 4.2 });
  for (const b of BLOCKS.filter((block) => block.h >= 30 || ['fountain', 'planter'].includes(block.material)))
    volumes.push({ corners: rect(b.x, b.z, b.w, b.d), height: b.h });
  const depth = (volume: Volume) =>
    volume.corners.reduce((sum, p) => sum + p.x * sine + p.z * cosine, 0) / volume.corners.length;
  volumes.sort((a, b) => depth(a) - depth(b));

  for (const { corners, height } of volumes) {
    polygon(
      corners.map((p) => ({ x: p.x + height * 0.12, z: p.z + height * 0.23 })),
      '#141518b8',
    );
    const roof = corners.map((p) => ({ ...p, height }));
    for (let i = 0; i < corners.length; i++) {
      const next = (i + 1) % corners.length;
      const dx = corners[next].x - corners[i].x;
      const dz = corners[next].z - corners[i].z;
      if (dz * sine - dx * cosine > 0)
        polygon(
          [corners[i], corners[next], roof[next], roof[i]],
          Math.abs(dx) > Math.abs(dz) ? '#343539' : '#222326',
        );
    }
    polygon(roof, '#494b4e', '#66686a');
    if (height >= FLOOR_HEIGHT) {
      const x = corners.reduce((sum, p) => sum + p.x, 0) / 4;
      const z = corners.reduce((sum, p) => sum + p.z, 0) / 4;
      polygon(
        roof.map((p) => ({ x: x + (p.x - x) * 0.87, z: z + (p.z - z) * 0.87, height })),
        '#4a4c4f',
        '#3d3f42',
      );
    }
  }
  ctx.font = '650 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#c1c4c7';
  ctx.strokeStyle = '#252629';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  for (const [label, x, z] of [
    ['AIRPORT ISLAND', 0, -284],
    ['UNION AIRPORT', 12, -228],
    ['QUEST ISLAND', 206, -40],
    ['MEETUP COMMONS', 234, -14],
    ['THE CLOUD TABLE', 218, 24],
    ['TOURNAMENT ISLAND', -214, -28],
    ['SOUTHWATCH BAZAAR', -11, 246],
    ['MAINLAND AIRFIELD', -110, -38],
    ['UNION HOSPITAL', 32, -26],
  ] as const) {
    const p = world({ x, z });
    ctx.strokeText(label, p.x, p.y);
    ctx.fillText(label, p.x, p.y);
  }
  return image;
}
