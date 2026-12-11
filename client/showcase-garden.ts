import * as THREE from 'three';
import { BRAND_ROOMS, SHOWCASE_ISLAND } from '../shared/showcase.ts';
import type { City } from './world.ts';

type Point = readonly [number, number, number];
const tau = Math.PI * 2;
const pigments = new Map<string, THREE.Color>();
function pigment(hex: string) {
  let c = pigments.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    pigments.set(hex, c);
  }
  return c;
}

class Solids {
  private positions: number[] = [];
  private colors: number[] = [];
  triangle(a: Point, b: Point, c: Point, tone: string, tip = tone, ridge = tone) {
    this.positions.push(...a, ...b, ...c);
    for (const color of [tone, tip, ridge]) {
      const p = pigment(color);
      this.colors.push(p.r, p.g, p.b);
    }
  }
  band(lower: Point[], upper: Point[], tone: string, highlight = tone) {
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length;
      this.triangle(lower[i], upper[i], upper[j], tone, highlight, highlight);
      this.triangle(lower[i], upper[j], lower[j], tone, highlight, tone);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    return g;
  }
}

// Exponent 1 makes an ellipse, lower exponents give a rounded stone trough.
function ring(x: number, y: number, z: number, w: number, d: number, exponent: number, count = 20): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const t = (tau * i) / count,
      a = Math.cos(t),
      b = Math.sin(t);
    return [
      x + Math.sign(a) * Math.abs(a) ** exponent * w,
      y,
      z + Math.sign(b) * Math.abs(b) ** exponent * d,
    ];
  });
}

class Contact {
  private points: number[] = [];
  private rgba: number[] = [];
  footprint(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    reach: number,
    opacity: number,
    exponent: number,
  ) {
    // The open center is under a pot or a floor: only pay for the visible edge.
    const rings = [-0.04, reach * 0.16, reach * 0.49, reach].map((gap) =>
      ring(x, y, z, w + gap, d + gap, exponent, 24),
    );
    const alpha = [opacity, opacity * 0.7, opacity * 0.22, 0];
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < rings[0].length; i++) {
        const j = (i + 1) % rings[0].length;
        for (const [k, n] of [
          [0, i],
          [0, j],
          [1, j],
          [0, i],
          [1, j],
          [1, i],
        ]) {
          this.points.push(...rings[layer + k][n]);
          this.rgba.push(1, 1, 1, alpha[layer + k]);
        }
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgba, 4));
    return g;
  }
}

function sequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function vessel(
  s: Solids,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  power: number,
  body: string,
  lip: string,
) {
  const r = (size: number, level: number) => ring(x, level, z, w * size, d * size, power);
  const foot = r(0.77, 0.023),
    heel = r(0.82, 0.084),
    side = r(1, h - 0.068);
  const rim = r(1.017, h - 0.039),
    crown = r(1, h),
    inner = r(0.9, h),
    soil = r(0.86, h - 0.049);
  s.band(foot, heel, '#554e42', body);
  s.band(heel, side, body, body);
  s.band(side, rim, body, lip);
  s.band(rim, crown, lip);
  s.band(crown, inner, lip);
  s.band(inner, soil, '#6b604d', '#403a2c');
  const center: Point = [x, h - 0.051, z];
  for (let i = 0; i < soil.length; i++)
    s.triangle(center, soil[(i + 1) % soil.length], soil[i], '#514232', '#5c4a36', '#574632');
}

function blade(
  s: Solids,
  base: Point,
  angle: number,
  length: number,
  lean: number,
  width: number,
  low: string,
  high: string,
  mid: string,
) {
  const [x, y, z] = base,
    dx = Math.cos(angle),
    dz = Math.sin(angle),
    sideX = -dz * width,
    sideZ = dx * width;
  const edgeL: Point = [x + sideX * 0.37, y, z + sideZ * 0.37],
    edgeR: Point = [x - sideX * 0.37, y, z - sideZ * 0.37];
  const bx = x + dx * lean * 0.43,
    bz = z + dz * lean * 0.43;
  const l: Point = [bx + sideX, y + length * 0.64, bz + sideZ],
    r: Point = [bx - sideX, y + length * 0.64, bz - sideZ];
  const spine: Point = [bx - dx * width * 0.53, y + length * 0.67, bz - dz * width * 0.53];
  const tip: Point = [x + dx * lean + 0.053, y + length, z + dz * lean + 0.016];
  s.triangle(edgeL, spine, l, low, mid, mid);
  s.triangle(edgeL, edgeR, spine, low, low, mid);
  s.triangle(edgeR, r, spine, low, mid, mid);
  s.triangle(l, spine, tip, mid, high, high);
  s.triangle(spine, r, tip, high, mid, high);
}

// Tapered stalks and compact seed/flower heads use a few solid faces; no alpha cards.
function stem(s: Solids, start: Point, end: Point, thickness: number, color: string) {
  s.band(
    ring(start[0], start[1], start[2], thickness, thickness, 1, 4),
    ring(end[0], end[1], end[2], thickness * 0.47, thickness * 0.47, 1, 4),
    color,
  );
}
function head(s: Solids, p: Point, radius: number, height: number, lo: string, hi: string, petals: number) {
  const [x, y, z] = p,
    base: Point = [x, y, z],
    cap: Point = [x + 0.015, y + height, z];
  const mid = ring(x, y + height * 0.44, z, radius, radius * 0.82, 1, petals);
  for (let i = 0; i < mid.length; i++) {
    const j = (i + 1) % mid.length;
    s.triangle(base, mid[i], mid[j], lo, lo, hi);
    s.triangle(mid[i], cap, mid[j], lo, hi, hi);
  }
}

type Species = 'flax' | 'oat' | 'thrift';
function clump(s: Solids, x: number, y: number, z: number, kind: Species, size: number, rand: () => number) {
  const flax = kind === 'flax',
    flowering = kind === 'thrift';
  const count = flax ? 12 : flowering ? 11 : 17;
  const greens = flax
    ? ['#3d6155', '#81a288', '#b5bc87']
    : flowering
      ? ['#405c51', '#719180', '#a1ae95']
      : ['#686b47', '#a1a478', '#d0c287'];
  const rotation = rand() * tau;
  for (let i = 0; i < count; i++) {
    const angle = rotation + i * 2.4 + rand() * 0.36,
      reach = (flax ? 0.31 : flowering ? 0.2 : 0.28) * size * (0.7 + rand() * 0.75);
    const length = (flax ? 0.76 : flowering ? 0.21 : 0.45) * size * (0.55 + rand() * 0.74);
    const spread = (flax ? 0.061 : flowering ? 0.039 : 0.031) * size * (0.62 + rand() * 0.65);
    const root = 0.058 * rand() * size;
    blade(
      s,
      [x + Math.cos(angle) * root, y, z + Math.sin(angle) * root],
      angle,
      length,
      reach,
      spread,
      greens[0],
      i % 5 === 0 && flax ? '#bc9d73' : greens[2],
      greens[1],
    );
  }
  if (flowering || kind === 'oat') {
    const flowers = flowering ? 6 : 3;
    for (let i = 0; i < flowers; i++) {
      const a = i * 2.4 + rotation,
        reach = (0.09 + rand() * 0.16) * size;
      const p: Point = [
        x + Math.cos(a) * reach,
        y + (flowering ? 0.39 : 0.65) * size * (0.72 + 0.42 * rand()),
        z + Math.sin(a) * reach,
      ];
      stem(s, [x, y, z], p, 0.012 * size, flowering ? '#697d59' : '#a89c6a');
      head(
        s,
        p,
        (flowering ? 0.057 : 0.027) * size,
        (flowering ? 0.073 : 0.16) * size,
        flowering ? '#9a738c' : '#9b8058',
        flowering ? '#e2b6c0' : '#d8bd83',
        flowering ? 6 : 4,
      );
    }
  }
}

const beds = [
  // x, z, half width/depth, rim height, roundedness, body / rim, planting
  [-26.15, -5.48, 1.35, 0.51, 0.43, 0.33, '#a0a092', '#c4bdac', 'oat'],
  [-26.85, 5.61, 0.76, 0.64, 0.55, 1, '#a36a52', '#c28b69', 'flax'],
  [-8.72, -5.52, 0.79, 0.67, 0.48, 1, '#777f74', '#a3aa92', 'thrift'],
  [-9.7, 5.58, 1.41, 0.54, 0.42, 0.36, '#989a89', '#c0baaa', 'oat'],
  [8.96, -5.51, 1.19, 0.56, 0.46, 0.54, '#806352', '#b58a6e', 'flax'],
  [5.68, 5.61, 0.94, 0.56, 0.5, 0.78, '#b5a795', '#d4c5a9', 'thrift'],
  [26.12, -5.54, 0.83, 0.65, 0.57, 1, '#668078', '#a3ac94', 'flax'],
  [26.4, 5.64, 1.47, 0.53, 0.44, 0.31, '#95715d', '#b68d6c', 'thrift'],
] as const;

export function addShowcaseGarden(city: Pick<City, 'add'>): void {
  const solid = new Solids(),
    shade = new Contact();
  for (const room of BRAND_ROOMS)
    shade.footprint(room.x, 0.005, room.z, room.width * 0.5, room.depth * 0.5, 1.12, 0.39, 0.15);
  for (const [i, [x, z, w, d, h, power, body, lip, kind]] of beds.entries()) {
    vessel(solid, x, z, w, d, h, power, body, lip);
    shade.footprint(x, 0.036, z, w * 0.86, d * 0.86, 0.4, 0.46, power);
    const rand = sequence(0x8b3c + i * 8461),
      y = h - 0.044;
    if (w > 1) {
      clump(solid, x - w * 0.52, y, z + 0.035, kind, 0.88 + 0.1 * rand(), rand);
      clump(solid, x + 0.04, y, z - 0.04, i % 2 ? 'thrift' : 'oat', 0.71 + 0.14 * rand(), rand);
      clump(solid, x + w * 0.52, y, z + 0.015, kind, 0.74 + 0.12 * rand(), rand);
    } else {
      clump(solid, x - 0.12, y, z - 0.02, kind, kind === 'flax' ? 1.18 : 1, rand);
      clump(solid, x + w * 0.48, y, z + 0.12, 'thrift', 0.72, rand);
    }
    // Salt-worn river gravel shows through gaps between the clumps.
    for (let n = 0; n < 9; n++) {
      const a = rand() * tau,
        distance = 0.43 + rand() * 0.32,
        r = 0.035 + rand() * 0.036;
      head(
        solid,
        [x + w * Math.cos(a) * distance, y - 0.011, z + d * Math.sin(a) * distance],
        r,
        r * 0.71,
        n % 2 ? '#8f8977' : '#b2a995',
        n % 2 ? '#b0a58c' : '#cec8b0',
        5,
      );
    }
  }
  const origin = new THREE.Vector3(0, SHOWCASE_ISLAND.y, 0);
  city.add(
    solid.geometry(),
    new THREE.MeshStandardMaterial({
      name: 'Showcase / coastal planting',
      vertexColors: true,
      roughness: 1,
      side: THREE.DoubleSide,
    }),
    origin,
  );
  city.add(
    shade.geometry(),
    new THREE.MeshBasicMaterial({
      name: 'Showcase / soft ground contact',
      color: 0x192125,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    origin,
  );
}
