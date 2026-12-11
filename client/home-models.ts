import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { HomeFixture } from '../shared/resident-interiors.ts';

const timber = '#77523b', oak = '#b98758', paleOak = '#cda87e', ink = '#344148', brass = '#c9a569';
export const linen = '#ebdfc7', ivory = '#f5ecd7';
const leaf = '#457264', lightLeaf = '#789168';
export const homePalettes = [
  { fabric: '#417873', dark: '#2e5655', pop: '#c37656', print: '#a9bfac' },
  { fabric: '#647c91', dark: '#415b72', pop: '#c19a5d', print: '#acc2c4' },
  { fabric: '#a36850', dark: '#784d48', pop: '#73978a', print: '#ced0a7' },
] as const;
export type HomePalette = (typeof homePalettes)[number];

const cube = new THREE.BoxGeometry(1, 1, 1);
const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.12);
const leafShape = new THREE.IcosahedronGeometry(1, 0);
const tube = new Map<string, THREE.CylinderGeometry>();
const matrix = new THREE.Matrix4(), normalTransform = new THREE.Matrix3(), point = new THREE.Vector3();
const quat = new THREE.Quaternion(), scale = new THREE.Vector3(), euler = new THREE.Euler();
const tint = new THREE.Color();

/** Bakes an entire piece into a single indexed, vertex-coloured mesh, including all the small details. */
export class HomeModel {
  private pos: number[] = [];
  private norm: number[] = [];
  private rgb: number[] = [];
  private idx: number[] = [];

  shape(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    matrix.compose(point.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), scale.set(w, h, d));
    normalTransform.getNormalMatrix(matrix);
    tint.set(color);
    const p = geo.attributes.position, n = geo.attributes.normal, offset = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(point.x, point.y, point.z);
      point.fromBufferAttribute(n, i).applyNormalMatrix(normalTransform);
      this.norm.push(point.x, point.y, point.z);
      this.rgb.push(tint.r, tint.g, tint.b);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(offset + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(offset + i);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, rx = 0, ry = 0, rz = 0) {
    this.shape(cube, color, x, y, z, w, h, d, rx, ry, rz);
  }
  soft(x: number, y: number, z: number, w: number, h: number, d: number, color: string, rx = 0, ry = 0, rz = 0) {
    this.shape(rounded, color, x, y, z, w, h, d, rx, ry, rz);
  }
  cyl(x: number, y: number, z: number, top: number, bottom: number, h: number, color: string, sides = 12, rx = 0, rz = 0) {
    const ratio = top / bottom, key = ratio.toFixed(4) + ':' + sides;
    let g = tube.get(key);
    if (!g) { g = new THREE.CylinderGeometry(ratio, 1, 1, sides); tube.set(key, g); }
    this.shape(g, color, x, y, z, bottom, h, bottom, rx, 0, rz);
  }
  plant(x: number, y: number, z: number, s: number) {
    this.cyl(x, y + 0.14 * s, z, 0.16 * s, 0.117 * s, 0.28 * s, '#b16e4e');
    this.cyl(x, y + 0.267 * s, z, 0.168 * s, 0.168 * s, 0.041 * s, paleOak);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, dx = Math.sin(a), dz = Math.cos(a);
      this.shape(leafShape, i % 3 === 0 ? lightLeaf : leaf, x + dx * s * 0.12, y + s * (0.40 + (i % 3) * 0.05),
        z + dz * s * 0.12, s * 0.085, s * 0.213, s * 0.057, dz * 0.56, a, -dx * 0.56);
    }
  }
  book(x: number, y: number, z: number, color: string, yaw = 0) {
    this.box(x, y + 0.025, z, 0.32, 0.05, 0.22, color, 0, yaw);
    this.box(x, y + 0.029, z + 0.002, 0.306, 0.022, 0.221, linen, 0, yaw);
  }
  legs(x: number, z: number, wx: number, dz: number, h: number, width: number, color = timber) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      this.box(x + sx * wx, h / 2, z + sz * dz, width, h, width, color);
  }
  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: string) {
    const start = this.pos.length / 3, n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    tint.set(color);
    for (const v of [a, b, c]) {
      this.pos.push(v.x, v.y, v.z); this.norm.push(n.x, n.y, n.z); this.rgb.push(tint.r, tint.g, tint.b);
    }
    this.idx.push(start, start + 1, start + 2);
  }
  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

function loungeChair(m: HomeModel, p: HomePalette, sofa: boolean) {
  const w = sofa ? 2.74 : 0.94, n = sofa ? 3 : 1, cushion = (w - 0.34) / n;
  m.legs(0, 0, w / 2 - 0.15, 0.32, 0.17, 0.085);
  m.soft(0, 0.255, 0, w - 0.11, 0.22, 0.85, p.dark);
  m.soft(0, 0.66, -0.35, w - 0.16, 0.52, 0.21, p.dark, -0.10);
  for (const side of [-1, 1]) {
    m.soft((w / 2 - 0.10) * side, 0.50, -0.01, 0.20, 0.38, 0.94, p.fabric);
    if (!sofa) m.box((w / 2 - 0.10) * side, 0.71, -0.01, 0.18, 0.055, 0.91, oak);
  }
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * cushion;
    m.soft(x, 0.45, 0.095, cushion - 0.018, 0.19, 0.70, p.fabric);
    m.soft(x, 0.73, -0.27, cushion - 0.025, 0.46, 0.20, p.fabric, -0.14);
  }
  for (const sign of sofa ? [-1, 1] : [-1]) {
    const x = sofa ? sign * 0.81 : 0;
    m.soft(x, 0.69, -0.11, sofa ? 0.40 : 0.38, 0.35, 0.13, sign < 0 ? p.pop : linen, -0.24, sign * 0.11, sign * 0.21);
  }
}

function seat(m: HomeModel, x: number, z: number, sign: number, cloth: string) {
  m.legs(x, z, 0.165, 0.155, 0.43, 0.047);
  m.soft(x, 0.455, z, 0.46, 0.09, 0.45, cloth);
  for (const side of [-1, 1]) m.box(x + side * 0.165, 0.63, z + sign * 0.177, 0.043, 0.46, 0.045, oak);
  m.soft(x, 0.79, z + sign * 0.182, 0.45, 0.17, 0.055, oak);
}

export function fixtureModel(kind: HomeFixture, p: HomePalette): THREE.BufferGeometry {
  const m = new HomeModel();
  if (kind === 'sofa' || kind === 'armchair') loungeChair(m, p, kind === 'sofa');
  else if (kind === 'coffee-table') {
    m.legs(0, 0, 0.59, 0.24, 0.38, 0.065);
    m.soft(0, 0.397, 0, 1.48, 0.073, 0.74, oak);
    m.book(-0.29, 0.434, 0.03, p.dark, 0.08);
    m.book(-0.26, 0.485, 0.035, p.pop, -0.12);
    m.plant(0.37, 0.436, -0.03, 0.72);
  } else if (kind === 'floor-lamp') {
    m.cyl(0, 0.048, 0, 0.20, 0.214, 0.096, ink);
    m.cyl(0, 0.72, 0, 0.022, 0.029, 1.32, brass);
    m.cyl(0, 1.43, 0, 0.177, 0.306, 0.37, '#ead6aa', 16);
    m.cyl(0, 1.248, 0, 0.293, 0.293, 0.019, ivory, 16);
    m.cyl(0, 1.61, 0, 0.178, 0.178, 0.019, brass, 16);
  } else if (kind === 'bed') {
    m.legs(0, 0, 0.82, 0.91, 0.23, 0.13);
    m.soft(0, 0.308, 0, 2.02, 0.22, 2.29, oak);
    m.soft(0, 0.48, 0, 1.96, 0.22, 2.21, ivory);
    m.soft(0, 0.71, -1.09, 2.12, 0.92, 0.15, p.dark);
    for (let t = -3; t <= 3; t++)
      m.soft(t * 0.256, 0.86, -0.997, 0.243, 0.47, 0.047, p.fabric);
    m.soft(0, 0.592, 0.235, 2.012, 0.126, 1.76, linen);
    m.soft(0, 0.658, -0.49, 2.026, 0.086, 0.30, ivory);
    m.soft(0, 0.669, 0.685, 2.035, 0.064, 0.49, p.fabric);
    for (let i = 0; i < 3; i++) m.box(0, 0.705, 0.76 + i * 0.043, 1.98, 0.012, 0.015, paleOak);
    for (const s of [-1, 1]) m.soft(s * 0.47, 0.65, -0.75, 0.77, 0.20, 0.49, ivory, -0.13, s * 0.06);
  } else if (kind === 'nightstand') {
    m.legs(0, 0, 0.239, 0.19, 0.18, 0.07);
    m.box(0, 0.385, 0, 0.61, 0.42, 0.50, timber);
    m.box(0, 0.44, 0.253, 0.53, 0.19, 0.035, oak);
    m.box(0, 0.455, 0.285, 0.12, 0.024, 0.035, brass);
    m.soft(0, 0.615, 0, 0.66, 0.075, 0.56, paleOak);
    m.cyl(-0.08, 0.73, -0.04, 0.12, 0.09, 0.16, p.fabric);
    m.cyl(-0.08, 0.87, -0.04, 0.014, 0.02, 0.16, brass);
    m.cyl(-0.08, 1.017, -0.04, 0.105, 0.19, 0.24, ivory);
  } else if (kind === 'screen') {
    for (let slat = 0; slat < 11; slat++) m.box(0, 1.08, -1.16 + slat * 0.232, 0.13, 2.15, 0.094, oak);
    for (const y of [0.095, 2.11]) m.box(0, y, 0, 0.16, 0.095, 2.48, timber);
  } else if (kind === 'hearth') {
    m.box(0, 0.075, 0.038, 2.06, 0.14, 0.39, '#a6a298');
    m.box(0, 0.54, -0.03, 1.83, 0.86, 0.22, '#887e6e');
    m.box(0, 0.51, 0.091, 1.32, 0.64, 0.032, '#373b3a');
    m.box(0, 0.49, 0.116, 1.12, 0.48, 0.016, '#564338');
    for (const s of [-1, 1]) {
      m.box(s * 0.785, 0.54, 0.084, 0.25, 0.82, 0.21, '#c2b49c');
      for (const y of [0.26, 0.47, 0.67, 0.86]) m.box(s * 0.785, y, 0.193, 0.24, 0.015, 0.013, '#a49680');
    }
    m.box(0, 0.962, 0.025, 1.88, 0.13, 0.33, '#c2b49c');
    m.soft(0, 1.065, 0.025, 2.02, 0.093, 0.39, timber);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.16, h = 0.18 + (i % 3) * 0.082;
      m.cyl(x, 0.345 + h / 2, 0.139, 0.008, 0.071, h, i % 2 ? '#e7a14f' : '#c77145', 6, 0, (i % 3 - 1) * 0.16);
    }
    m.cyl(-0.13, 0.304, 0.147, 0.044, 0.055, 0.57, timber, 7, 0, Math.PI * 0.46);
    m.cyl(0.18, 0.307, 0.155, 0.050, 0.046, 0.53, '#85593d', 7, 0, Math.PI * 0.55);
    m.plant(-0.66, 1.112, 0, 0.72);
    m.book(0.55, 1.113, 0.04, p.fabric, 0.04);
    m.book(0.58, 1.164, 0.03, p.pop, -0.12);
  } else if (kind === 'bookcase') {
    m.box(0, 1.045, -0.188, 1.55, 2.06, 0.035, p.dark);
    for (const s of [-1, 1]) m.box(s * 0.742, 1.044, 0, 0.065, 2.07, 0.41, timber);
    for (let i = 0; i < 5; i++) m.box(0, 0.10 + i * 0.477, 0, 1.49, 0.045, 0.41, oak);
    for (let shelf = 0; shelf < 4; shelf++) {
      for (let i = 0; i < (shelf % 2 ? 6 : 5); i++) {
        const h = 0.205 + ((i + shelf) % 3) * 0.043;
        const x = (shelf % 2 ? -0.55 : -0.03) + 0.084 * i, y = 0.126 + shelf * 0.477;
        const color = [p.pop, linen, p.fabric, paleOak, p.print][(i + shelf) % 5];
        m.box(x, y + h / 2, 0.04, 0.072, h, 0.23, color, 0, 0, i === 5 ? -0.12 : 0);
        m.box(x, y + h * 0.72, 0.154, 0.058, 0.014, 0.004, brass);
      }
    }
    m.plant(-0.45, 1.555, 0.02, 0.60);
    m.cyl(0.39, 0.74, 0.04, 0.08, 0.123, 0.27, linen);
    m.cyl(0.39, 0.89, 0.04, 0.063, 0.08, 0.07, linen);
  } else if (kind === 'kitchen') {
    kitchen(m, p);
  } else if (kind === 'dining') {
    m.legs(0, 0, 0.65, 0.32, 0.756, 0.086);
    m.soft(0, 0.758, 0, 1.67, 0.09, 0.94, paleOak);
    m.box(0, 0.812, 0, 0.40, 0.014, 0.92, p.fabric);
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      seat(m, s * 0.47, t * 0.83, t, p.dark);
      m.cyl(s * 0.5, 0.811, t * 0.253, 0.124, 0.112, 0.018, ivory);
    }
    m.plant(0, 0.805, 0, 0.62);
  } else {
    m.legs(0, 0, 0.76, 0.24, 0.74, 0.07);
    m.soft(0, 0.758, 0, 1.84, 0.09, 0.68, oak);
    seat(m, 0.12, 0.76, 1, p.fabric);
    m.box(0, 0.82, -0.15, 0.31, 0.027, 0.18, ink);
    m.box(0, 0.92, -0.18, 0.045, 0.219, 0.045, ink);
    m.soft(0, 1.18, -0.17, 0.74, 0.43, 0.05, ink);
    m.box(0, 1.19, -0.137, 0.68, 0.344, 0.013, p.print);
    m.box(0, 0.821, 0.126, 0.52, 0.029, 0.16, ink);
    m.book(-0.59, 0.806, 0.04, p.pop, -0.08);
    m.plant(0.63, 0.806, -0.05, 0.62);
  }
  return m.finish();
}

function kitchen(m: HomeModel, p: HomePalette) {
  m.box(0.04, 0.115, -0.018, 4.68, 0.20, 0.65, ink);
  m.box(0.04, 0.52, 0, 4.72, 0.73, 0.73, p.dark);
  m.soft(0.04, 0.90, 0.025, 4.81, 0.08, 0.80, ivory);
  m.box(0.04, 1.30, -0.368, 4.77, 0.70, 0.035, p.print);
  for (let i = 0; i < 4; i++) {
    const x = -1.83 + i * 0.88;
    for (const j of [0, 1]) {
      const y = 0.345 + j * 0.345;
      m.soft(x, y, 0.371, 0.82, 0.316, 0.035, p.fabric);
      m.box(x, y + 0.083, 0.411, 0.21, 0.024, 0.038, brass);
    }
  }
  const oven = 1.74;
  m.box(oven, 0.529, 0.377, 0.91, 0.72, 0.052, ink);
  m.soft(oven, 0.48, 0.408, 0.73, 0.43, 0.028, '#515f62');
  m.box(oven, 0.71, 0.44, 0.73, 0.033, 0.063, paleOak);
  for (let i = 0; i < 4; i++) m.cyl(oven - 0.28 + i * 0.184, 0.824, 0.418, 0.027, 0.028, 0.038, brass, 10, Math.PI / 2);
  m.soft(oven, 0.946, 0.022, 0.91, 0.027, 0.63, ink);
  for (const x of [-0.212, 0.212]) for (const z of [-0.147, 0.147]) {
    m.cyl(oven + x, 0.963, z, 0.105, 0.105, 0.009, '#849496');
    m.cyl(oven + x, 0.970, z, 0.083, 0.083, 0.008, ink);
  }
  m.box(-1.28, 0.944, 0.04, 0.82, 0.025, 0.51, '#9ba7a3');
  m.soft(-1.28, 0.96, 0.04, 0.65, 0.013, 0.354, '#4b6268');
  m.cyl(-1.28, 1.095, -0.18, 0.025, 0.036, 0.29, '#a2ada9');
  m.box(-1.28, 1.22, -0.093, 0.047, 0.047, 0.213, '#a2ada9');
  m.cyl(-1.28, 1.183, 0.003, 0.025, 0.025, 0.082, '#a2ada9');
  m.plant(-2.10, 0.943, -0.06, 0.73);
  for (let i = 0; i < 5; i++) {
    const x = -1.86 + 0.76 * i;
    m.box(x, 1.88, -0.186, 0.735, 0.62, 0.39, oak);
    m.soft(x, 1.88, 0.023, 0.701, 0.57, 0.048, linen);
    m.box(x + 0.22, 1.70, 0.069, 0.103, 0.021, 0.036, brass);
  }
  m.box(oven, 1.89, -0.19, 0.35, 0.54, 0.28, '#879797');
  m.soft(oven, 1.62, -0.05, 0.92, 0.14, 0.61, '#a4afaa');
  m.box(0.52, 0.986, 0.054, 0.47, 0.045, 0.29, paleOak, 0, 0.08);
  // Tall fridge: two doors, recessed seams, and long contrasting handles.
  m.soft(-2.89, 1.01, -0.005, 0.90, 1.99, 0.78, '#829090');
  m.soft(-2.89, 1.32, 0.382, 0.87, 1.30, 0.055, '#c1c8be');
  m.soft(-2.89, 0.342, 0.382, 0.87, 0.59, 0.055, '#b3bcb4');
  for (const y of [0.45, 1.0]) m.box(-2.57, y, 0.43, 0.025, 0.31, 0.05, ink);
}
