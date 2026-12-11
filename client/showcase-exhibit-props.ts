import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EXHIBIT_FIXTURES, type ExhibitFixture } from '../shared/showcase-exhibit-footprints.ts';
import type { BRAND_ROOMS } from '../shared/showcase.ts';

type Pavilion = (typeof BRAND_ROOMS)[number];
type P = readonly [number, number, number];
type Tile = (typeof tiles)[number];
const tiles = [
  'white',
  'bakery',
  'florist',
  'clay',
  'harbour',
  'timer',
  'canvas',
  'release',
  'camera',
  'inbox',
  'folio',
  'club',
] as const;
const stone = '#e6decb',
  paper = '#fff3d9',
  ink = '#272d31',
  iron = '#465350',
  alloy = '#a7b6b2',
  oak = '#b98556',
  walnut = '#674331',
  brass = '#ce9f5f',
  moss = '#537456',
  sea = '#467d83',
  rose = '#b87776',
  linen = '#ead8b6',
  jade = '#74af99',
  plum = '#685165',
  brick = '#ad644b';
const HPI = Math.PI / 2;

// Original, offline miniatures. The swatches share one atlas with a white
// cell used by all coloured solids; each independently editable station costs one draw call.
function paintTile(g: CanvasRenderingContext2D, key: Tile): void {
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const ellipse = (x: number, y: number, rx: number, ry: number, color: string, a = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    g.fill();
  };
  const path = (points: readonly (readonly [number, number])[], color: string, weight = 0) => {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (weight) {
      g.strokeStyle = color;
      g.lineWidth = weight;
      g.stroke();
    } else {
      g.fillStyle = color;
      g.closePath();
      g.fill();
    }
  };
  const label = (words: string, x: number, y: number, size = 11, color = ink, serif = false) => {
    g.fillStyle = color;
    g.font = (serif ? 'italic ' : 'bold ') + size + 'px ' + (serif ? 'Georgia,serif' : 'Arial,sans-serif');
    g.fillText(words, x, y);
  };
  const lines = (x: number, y: number, count: number, width: number, col: string) => {
    for (let n = 0; n < count; n++) rect(x, y + n * 7, width * (n % 3 === 2 ? 0.69 : 1), 2, col);
  };
  rect(0, 0, 256, 128, paper);
  switch (key) {
    case 'white':
      rect(0, 0, 256, 128, '#ffffff');
      break;
    case 'bakery': {
      rect(0, 0, 256, 128, '#f6e9cf');
      rect(0, 0, 256, 19, '#7b4832');
      label('DAILY CRUMB   /   BAKESHOP', 9, 13, 9, paper);
      label('Slow-rise', 10, 57, 25, '#613a2f', true);
      label('sourdough.', 10, 83, 24, '#613a2f', true);
      rect(10, 97, 56, 14, '#b56643');
      label('OUR LOAVES', 17, 107, 7, paper);
      ellipse(193, 77, 49, 35, '#dfc193', -0.2);
      ellipse(190, 72, 47, 29, '#ae703f', -0.22);
      ellipse(188, 66, 44, 24, '#dba265', -0.21);
      for (let i = 0; i < 4; i++) ellipse(161 + i * 15, 72 - i * 3, 11, 2.6, '#fcdfad', -0.9);
      break;
    }
    case 'florist': {
      rect(0, 0, 256, 128, '#e3ebd5');
      rect(9, 10, 240, 1, '#617959');
      label('FERN & STEM', 11, 30, 10, '#37573f');
      label('The market', 11, 68, 22, '#3c553c', true);
      label('bouquet', 11, 91, 23, '#3c553c', true);
      lines(12, 103, 2, 60, '#72816d');
      for (let i = 0; i < 6; i++) {
        const x = 155 + (i % 3) * 27 + (i > 2 ? 8 : 0),
          y = 36 + Math.floor(i / 3) * 33 - (i % 2) * 10;
        path(
          [
            [185, 117],
            [x, y + 3],
          ],
          '#638268',
          2,
        );
        for (let j = 0; j < 5; j++) {
          const a = j * Math.PI * 0.4;
          ellipse(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 6, 5, i % 2 ? '#ce7c83' : '#fcdd8d', a);
        }
        ellipse(x, y, 3, 3, '#8c5a38');
      }
      break;
    }
    case 'clay': {
      rect(0, 0, 256, 128, '#e8d2bb');
      label('KILN NO. 3', 11, 26, 11, '#683f35');
      label('Objects', 12, 63, 26, '#734d41', true);
      label('in clay.', 12, 87, 23, '#734d41', true);
      lines(12, 103, 2, 54, '#946d56');
      ellipse(186, 100, 43, 6, '#b18f73');
      ellipse(214, 68, 16, 18, '#985b46');
      ellipse(214, 68, 10, 12, '#e8d2bb');
      path(
        [
          [151, 49],
          [211, 49],
          [205, 88],
          [198, 96],
          [164, 96],
          [156, 87],
        ],
        '#b8735b',
      );
      ellipse(181, 49, 30, 7, '#814936');
      ellipse(181, 49, 25, 4, '#5b3931');
      break;
    }
    case 'harbour': {
      rect(0, 0, 256, 128, '#efe2bd');
      rect(6, 6, 244, 116, '#1e5c66');
      rect(11, 11, 234, 106, '#e9d6b1');
      ellipse(178, 37, 17, 17, '#bf644b');
      path(
        [
          [11, 84],
          [42, 64],
          [66, 75],
          [93, 54],
          [126, 84],
          [164, 68],
          [201, 82],
          [245, 65],
          [245, 117],
          [11, 117],
        ],
        '#4d7b78',
      );
      for (let i = 0; i < 4; i++)
        path(
          [
            [12, 91 + i * 6],
            [69, 90 + i * 6],
            [107, 94 + i * 6],
            [145, 91 + i * 6],
            [198, 92 + i * 6],
            [245, 88 + i * 6],
          ],
          '#d9ceb0',
          2,
        );
      path(
        [
          [82, 76],
          [97, 35],
          [98, 76],
        ],
        paper,
      );
      path(
        [
          [100, 73],
          [101, 45],
          [119, 73],
        ],
        '#c77d5f',
      );
      path(
        [
          [78, 78],
          [122, 78],
          [114, 85],
          [85, 85],
        ],
        '#233f47',
      );
      label('TIDE   /   01', 19, 28, 9, '#28545a');
      break;
    }
    case 'timer': {
      rect(0, 0, 256, 128, '#c8abb0');
      ellipse(186, 32, 14, 14, '#f3d297');
      path(
        [
          [0, 75],
          [37, 57],
          [73, 61],
          [94, 42],
          [144, 70],
          [170, 58],
          [218, 68],
          [256, 47],
          [256, 128],
          [0, 128],
        ],
        '#829298',
      );
      path(
        [
          [0, 94],
          [55, 73],
          [83, 88],
          [133, 66],
          [164, 81],
          [217, 72],
          [256, 87],
          [256, 128],
          [0, 128],
        ],
        '#486a68',
      );
      path(
        [
          [0, 109],
          [43, 96],
          [96, 104],
          [157, 87],
          [230, 99],
          [256, 92],
          [256, 128],
          [0, 128],
        ],
        '#2d514d',
      );
      label('FOCUS', 14, 21, 9, '#423e50');
      label('25:00', 14, 53, 28, '#383548');
      break;
    }
    case 'canvas': {
      rect(0, 0, 256, 128, '#dce8dd');
      for (let x = 5; x < 256; x += 11) for (let y = 6; y < 128; y += 11) rect(x, y, 1.25, 1.25, '#7d9e91');
      path(
        [
          [36, 87],
          [73, 52],
          [166, 67],
          [214, 38],
        ],
        '#467a73',
        3,
      );
      for (const [x, y, w, h, c] of [
        [17, 66, 48, 30, '#e7b578'],
        [59, 20, 62, 37, '#8cc1bb'],
        [147, 59, 50, 36, '#cf9fa7'],
        [198, 14, 44, 28, '#89a9c1'],
      ] as const) {
        rect(x + 3, y + 4, w, h, '#9ca99d');
        rect(x, y, w, h, c);
        lines(x + 7, y + 8, 2, w - 15, '#546a61');
      }
      break;
    }
    case 'release':
    case 'inbox': {
      const deploy = key === 'release';
      rect(0, 0, 256, 128, deploy ? '#183d3d' : '#e1eae5');
      rect(0, 0, 256, 23, deploy ? '#296955' : '#355966');
      label(deploy ? 'RELEASE LOG' : 'RECEPTION    /    SHARED INBOX', 12, 16, 10, paper);
      (deploy
        ? ['01   Source received', '02   Build complete', '03   Site available']
        : ['New voice message', 'Route to reception', 'Reply in one place']
      ).forEach((v, i) => {
        const y = 43 + 28 * i;
        ellipse(18, y - 3, 5, 5, deploy ? '#88d1a0' : ['#bc7565', '#69928e', '#ccae78'][i]);
        label(v, 31, y, 12, deploy ? '#d7ecdb' : '#385565');
        rect(12, y + 8, 229, 1, deploy ? '#44736a' : '#a1b4ac');
      });
      break;
    }
    case 'camera': {
      rect(0, 0, 256, 128, '#292a36');
      rect(8, 8, 169, 89, '#586977');
      rect(14, 14, 157, 69, '#64788b');
      path(
        [
          [24, 79],
          [65, 38],
          [90, 56],
          [111, 30],
          [160, 79],
        ],
        '#8fa4a3',
      );
      ellipse(136, 33, 11, 11, '#d9a982');
      rect(14, 86, 50, 7, '#af5260');
      label('PREVIEW', 19, 92, 6, paper);
      for (let i = 0; i < 8; i++)
        rect(185 + i * 8, 81 - (i % 4) * 12, 4, 12 + (i % 4) * 12, i < 6 ? '#8dbb99' : '#dea672');
      for (let i = 0; i < 18; i++)
        rect(10 + i * 13, 106 - (i % 3) * 2, 8, 6 + (i % 3) * 4, i % 3 ? '#668595' : '#b47788');
      break;
    }
    case 'folio': {
      rect(0, 0, 256, 128, '#ddc893');
      rect(4, 4, 248, 120, '#eee0af');
      rect(8, 8, 240, 112, '#a08050');
      rect(10, 10, 236, 108, '#f1e1b5');
      label('A', 17, 51, 35, '#964e43', true);
      lines(48, 26, 4, 74, '#8d7154');
      lines(19, 61, 7, 102, '#8d7154');
      path(
        [
          [140, 96],
          [140, 34],
          [222, 34],
          [222, 91],
          [154, 91],
          [154, 47],
          [208, 47],
          [208, 77],
          [168, 77],
          [168, 59],
          [196, 59],
        ],
        '#aa7653',
        4,
      );
      label('A R C H I V E', 147, 111, 9, '#7c614c');
      break;
    }
    case 'club': {
      rect(0, 0, 256, 128, '#eedfc1');
      rect(9, 9, 238, 110, '#a9654e');
      rect(13, 13, 230, 102, '#f4e9c8');
      label('DEMO', 23, 57, 32, '#4e6054');
      label('NIGHT', 23, 92, 32, '#945b48');
      for (let i = 0; i < 3; i++) {
        ellipse(169 + i * 19, 64 - (i % 2) * 16, 24, 24, ['#5e8b82', '#dcab63', '#bd776b'][i]);
      }
      break;
    }
  }
}

let material: THREE.MeshStandardMaterial | undefined;
function roomMaterial(): THREE.MeshStandardMaterial {
  if (material) return material;
  let map: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 1024, 512);
      tiles.forEach((key, i) => {
        ctx.save();
        ctx.translate((i % 4) * 256, Math.floor(i / 4) * 128);
        ctx.beginPath();
        ctx.rect(0, 0, 256, 128);
        ctx.clip();
        paintTile(ctx, key);
        ctx.restore();
      });
      map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
    }
  }
  return (material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map,
    roughness: 0.77,
    metalness: 0.035,
  }));
}

const unitBox = new THREE.BoxGeometry(),
  softBox = new RoundedBoxGeometry(1, 1, 1, 1, 0.14),
  ball = new THREE.SphereGeometry(1, 12, 8),
  pebble = new THREE.IcosahedronGeometry(1, 0),
  face = new THREE.PlaneGeometry(),
  Y = new THREE.Vector3(0, 1, 0);
const turned = new Map<string, THREE.BufferGeometry>(),
  loops = new Map<string, THREE.BufferGeometry>();
function spindle(top: number, base: number, sides: number): THREE.BufferGeometry {
  const r = Math.max(top, base),
    key = `${(top / r).toFixed(3)}:${(base / r).toFixed(3)}:${sides}`;
  let mesh = turned.get(key);
  if (!mesh) {
    mesh = new THREE.CylinderGeometry(top / r, base / r, 1, sides);
    turned.set(key, mesh);
  }
  return mesh;
}

/** Indexed vertices are transformed once when the house is built, not every frame. */
class Model {
  readonly fixtures: THREE.Mesh[] = [];
  private xyz: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];
  private frame = new THREE.Matrix4();
  private unit = new THREE.Object3D();
  private matrix = new THREE.Matrix4();
  private normalMatrix = new THREE.Matrix3();
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private tint = new THREE.Color();
  private orientation = new THREE.Quaternion();
  private axis = new THREE.Vector3();
  site(f: ExhibitFixture, fn: () => void, yaw = 0) {
    const prev = this.frame;
    this.frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(f.x, 0, f.z);
    fn();
    this.frame = prev;
    const fixture = this.finish();
    fixture.userData.exhibitFixture = this.fixtures.length;
    this.fixtures.push(fixture);
    this.xyz = [];
    this.normal = [];
    this.color = [];
    this.uv = [];
    this.indices = [];
  }
  private put(
    g: THREE.BufferGeometry,
    tone: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0,
    tile?: Tile,
    q?: THREE.Quaternion,
  ): void {
    const t = this.unit;
    t.position.set(x, y, z);
    t.scale.set(sx, sy, sz);
    t.rotation.set(rx, ry, rz, 'YXZ');
    if (q) t.quaternion.copy(q);
    t.updateMatrix();
    this.matrix.multiplyMatrices(this.frame, t.matrix);
    this.normalMatrix.getNormalMatrix(this.matrix);
    this.tint.set(tone);
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv'),
      base = this.xyz.length / 3;
    const index = tile ? tiles.indexOf(tile) : 0,
      col = index % 4,
      row = Math.floor(index / 4);
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(this.matrix);
      this.xyz.push(this.v.x, this.v.y, this.v.z);
      this.n.fromBufferAttribute(n, i).applyNormalMatrix(this.normalMatrix);
      this.normal.push(this.n.x, this.n.y, this.n.z);
      this.color.push(this.tint.r, this.tint.g, this.tint.b);
      // Sample only the middle of the white tile for solids; inset artwork
      // by two pixels to avoid neighbours bleeding through at a grazing angle.
      this.uv.push(
        tile ? (col + (2 + uv.getX(i) * 252) / 256) / 4 : 0.125,
        tile ? 1 - (row + (2 + (1 - uv.getY(i)) * 124) / 128) / 4 : 0.875,
      );
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.indices.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.indices.push(base + i);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    soft = false,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.put(soft ? softBox : unitBox, c, x, y, z, w, h, d, rx, ry, rz);
  }
  cyl(
    x: number,
    y: number,
    z: number,
    top: number,
    base: number,
    h: number,
    c: string,
    rx = 0,
    ry = 0,
    rz = 0,
    sides = 12,
  ) {
    const r = Math.max(top, base);
    this.put(spindle(top, base, sides), c, x, y, z, r, h, r, rx, ry, rz);
  }
  blob(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    c: string,
    tilt = 0,
    rough = false,
    turn = 0,
  ) {
    this.put(rough ? pebble : ball, c, x, y, z, rx, ry, rz, 0, turn, tilt);
  }
  tube(a: P, b: P, r: number, c: string, end = r, sides = 9) {
    this.axis.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const h = this.axis.length();
    if (!h) return;
    this.orientation.setFromUnitVectors(Y, this.axis.divideScalar(h));
    const max = Math.max(r, end);
    this.put(
      spindle(end, r, sides),
      c,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      max,
      h,
      max,
      0,
      0,
      0,
      undefined,
      this.orientation,
    );
  }
  ring(
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    c: string,
    rx = 0,
    ry = 0,
    rz = 0,
    arc = 2 * Math.PI,
  ) {
    const ratio = t / r,
      key = ratio.toFixed(3) + ':' + arc.toFixed(2);
    let g = loops.get(key);
    if (!g) {
      g = new THREE.TorusGeometry(1, ratio, 6, 22, arc);
      loops.set(key, g);
    }
    this.put(g, c, x, y, z, r, r, r, rx, ry, rz);
  }
  art(x: number, y: number, z: number, w: number, h: number, tile: Tile, rx = 0, ry = 0, rz = 0) {
    this.put(face, '#ffffff', x, y, z, w, h, 1, rx, ry, rz, tile);
  }
  private finish(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    for (const [field, values, d] of [
      ['position', this.xyz, 3],
      ['normal', this.normal, 3],
      ['color', this.color, 3],
      ['uv', this.uv, 2],
    ] as const)
      g.setAttribute(field, new THREE.Float32BufferAttribute(values, d));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, roomMaterial());
    mesh.receiveShadow = true;
    return mesh;
  }
}

function table(b: Model, f: ExhibitFixture, top = oak, base = iron, drawer = false) {
  const { w, d, h } = f,
    leg = 0.048,
    dx = w / 2 - 0.13,
    dz = d / 2 - 0.12;
  b.box(0, h - 0.068, 0, w, 0.136, d, top, true);
  for (const s of [-1, 1])
    for (const j of [-1, 1]) {
      b.tube(
        [s * (dx + 0.035), 0.035, j * (dz + 0.025)],
        [s * dx, h - 0.1, j * dz],
        leg * 0.78,
        base,
        leg,
        8,
      );
      b.cyl(s * (dx + 0.035), 0.033, j * (dz + 0.025), 0.054, 0.059, 0.035, ink);
    }
  for (const j of [-1, 1]) b.box(0, h - 0.174, j * dz, w - 0.25, 0.125, 0.061, base);
  for (const j of [-1, 1]) b.box(j * dx, h - 0.174, 0, 0.061, 0.125, d - 0.22, base);
  if (drawer) {
    b.box(w * 0.225, h - 0.275, 0, w * 0.42, 0.27, d * 0.74, walnut, true);
    b.box(w * 0.225, h - 0.259, d * 0.38, w * 0.401, 0.196, 0.05, top, true);
    b.box(w * 0.225, h - 0.25, d * 0.42, 0.22, 0.035, 0.045, brass, true);
  }
}
function plinth(b: Model, f: ExhibitFixture, top = stone, base = '#787c72') {
  b.box(0, 0.068, 0, f.w * 0.91, 0.136, f.d * 0.91, base, true);
  b.box(0, f.h * 0.5, 0, f.w * 0.82, f.h - 0.14, f.d * 0.82, base);
  b.box(0, f.h - 0.073, 0, f.w, 0.146, f.d, top, true);
  b.box(0, f.h - 0.185, 0, f.w * 0.875, 0.045, f.d * 0.875, brass);
}
function stool(b: Model, f: ExhibitFixture, fabric: string, back = false) {
  const r = Math.min(f.w, f.d) * 0.46,
    h = f.h;
  b.cyl(0, h - 0.07, 0, r, r * 0.95, 0.14, fabric, 0, 0, 0, 20);
  b.cyl(0, h - 0.151, 0, r * 0.84, r * 0.87, 0.038, oak);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.25 + i * 0.5),
      x = Math.cos(a),
      z = Math.sin(a);
    b.tube([x * r * 0.94, 0.045, z * r * 0.94], [x * r * 0.69, h - 0.14, z * r * 0.69], 0.032, walnut, 0.042);
  }
  b.ring(0, h * 0.36, 0, r * 0.82, 0.021, brass, HPI);
  if (back) {
    for (const x of [-r * 0.56, r * 0.56]) b.tube([x, h - 0.1, r * 0.5], [x, h + 0.39, r * 0.8], 0.025, iron);
    b.box(0, h + 0.37, r * 0.82, r * 1.67, 0.26, 0.081, fabric, true, 0.16);
  }
}
function monitor(b: Model, x: number, base: number, z: number, w: number, tile: Tile, body = ink) {
  const height = w * 0.565,
    cy = base + w * 0.52;
  b.box(x, base + 0.03, z + 0.036, w * 0.35, 0.06, w * 0.23, body, true);
  b.box(x, base + w * 0.19, z - 0.044, w * 0.093, w * 0.28, 0.085, alloy, true);
  b.box(x, cy, z, w, height, 0.082, body, true);
  b.art(x, cy + 0.012, z + 0.044, w * 0.937, height * 0.872, tile);
  b.blob(x + w * 0.4, cy - height * 0.46, z + 0.045, 0.008, 0.006, 0.004, jade);
}
function keyboard(b: Model, x: number, y: number, z: number, w = 0.78) {
  b.box(x, y + 0.019, z, w, 0.038, w * 0.34, ink, true);
  const pitch = w / 12;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 11; i++)
      b.box(
        x + (i - 5) * pitch,
        y + 0.041,
        z + (row - 1.15) * pitch * 0.74,
        pitch * 0.78,
        0.014,
        pitch * 0.54,
        i === 10 ? alloy : '#68756e',
      );
  }
  b.box(x, y + 0.041, z + w * 0.132, w * 0.39, 0.014, 0.025, alloy);
}
function books(b: Model, x: number, y: number, z: number, w: number, count: number) {
  for (let i = 0; i < count; i++) {
    const a = ((i % 3) - 1) * 0.09,
      cy = y + i * 0.055;
    b.box(x, cy + 0.026, z, w, 0.047, w * 0.71, [plum, sea, oak, rose][i % 4], false, 0, a);
    b.box(x, cy + 0.029, z + 0.012, w - 0.025, 0.025, w * 0.71 - 0.015, paper, false, 0, a);
  }
}
function notebook(b: Model, x: number, y: number, z: number, size: number, tile: Tile) {
  b.box(x, y + 0.026, z, size * 1.055, 0.048, size * 0.61, walnut, true);
  b.box(x, y + 0.054, z, size, 0.032, size * 0.58, paper);
  b.art(x, y + 0.074, z, size * 0.948, size * 0.527, tile, -HPI);
  b.box(x, y + 0.079, z, 0.017, 0.008, size * 0.56, brass);
}
function mug(b: Model, x: number, y: number, z: number, r: number, c: string) {
  b.cyl(x, y + r * 0.88, z, r, r * 0.75, r * 1.7, c, 0, 0, 0, 14);
  b.cyl(x, y + r * 1.74, z, r * 0.84, r * 0.87, 0.012, walnut, 0, 0, 0, 14);
  b.ring(x + r * 1.1, y + r * 0.92, z, r * 0.53, r * 0.13, c);
}
function lamp(b: Model, x: number, y: number, z: number, h: number, shade: string) {
  b.cyl(x, y + 0.025, z, 0.15, 0.19, 0.05, brass);
  b.tube([x, y + 0.04, z], [x - 0.09, y + h * 0.55, z - 0.025], 0.025, iron, 0.035);
  b.tube([x - 0.09, y + h * 0.55, z - 0.025], [x + 0.21, y + h * 0.86, z - 0.025], 0.026, brass);
  b.cyl(x + 0.205, y + h * 0.8, z - 0.025, 0.07, 0.17, 0.17, shade);
  b.cyl(x + 0.205, y + h * 0.8 - 0.086, z - 0.025, 0.145, 0.14, 0.01, paper);
}
function plant(b: Model, x: number, y: number, z: number, r: number, n = 7, pot = brick) {
  b.cyl(x, y + r * 0.67, z, r * 0.8, r * 0.56, r * 1.28, pot);
  b.cyl(x, y + r * 1.29, z, r * 0.73, r * 0.73, 0.019, walnut);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4,
      dx = Math.cos(a) * r,
      dz = Math.sin(a) * r,
      ey = y + r * (2 + 0.26 * (i % 3));
    b.tube([x, y + r * 1.25, z], [x + dx * 0.69, ey, z + dz * 0.69], r * 0.046, moss);
    b.blob(
      x + dx * 0.72,
      ey,
      z + dz * 0.72,
      r * 0.34,
      r * 0.65,
      r * 0.21,
      i % 2 ? moss : jade,
      -Math.cos(a) * 0.58,
      true,
      a,
    );
  }
}
function vessel(b: Model, x: number, y: number, z: number, scale: number, color: string) {
  // Foot, belly and shoulder make a ceramic profile with a visibly open rim.
  const bands = [
    [0, 0.2],
    [0.08, 0.25],
    [0.15, 0.22],
    [0.24, 0.31],
    [0.41, 0.34],
    [0.53, 0.28],
    [0.62, 0.16],
    [0.7, 0.155],
    [0.74, 0.18],
  ] as const;
  for (let i = 1; i < bands.length; i++) {
    const [y1, r1] = bands[i - 1],
      [y2, r2] = bands[i];
    b.cyl(x, y + ((y1 + y2) * scale) / 2, z, r2 * scale, r1 * scale, (y2 - y1) * scale, color, 0, 0, 0, 20);
  }
  b.cyl(x, y + 0.742 * scale, z, 0.143 * scale, 0.143 * scale, 0.006, walnut, 0, 0, 0, 20);
  for (const h of [0.34, 0.37, 0.52])
    b.ring(x, y + h * scale, z, (h > 0.5 ? 0.281 : 0.329) * scale, 0.009 * scale, linen, HPI);
}

function vitality(b: Model, [rack, water, recovery]: readonly ExhibitFixture[]) {
  b.site(rack, () => {
    b.box(0, 0.049, 0, rack.w, 0.048, rack.d, '#495e50', true);
    for (const sign of [-1, 1]) {
      const x = sign * 0.94;
      b.box(x, 0.14, -0.16, 0.19, 0.12, 1.62, iron, true);
      b.box(x, 1.14, -0.48, 0.107, 2.04, 0.117, iron, true);
      for (let k = 0; k < 7; k++) b.cyl(x, 0.7 + k * 0.18, -0.415, 0.018, 0.018, 0.014, ink, HPI);
      b.box(x, 1.39, -0.355, 0.14, 0.13, 0.24, alloy);
      b.tube([x, 0.22, 0.36], [x, 0.73, -0.46], 0.042, iron);
    }
    b.tube([-0.97, 2.14, -0.48], [0.97, 2.14, -0.48], 0.048, alloy);
    b.tube([-1.35, 1.49, -0.293], [1.35, 1.49, -0.293], 0.04, alloy);
    for (const s of [-1, 1]) {
      // Full-size bumper plates are transverse to the bar, not boxes on its ends.
      for (const [j, r, c] of [
        [0, 0.262, '#315a52'],
        [1, 0.244, '#537e68'],
        [2, 0.202, '#59695b'],
      ] as const) {
        const x = s * (1.025 + j * 0.077);
        b.cyl(x, 1.49, -0.293, r, r, 0.071, c, 0, 0, HPI, 20);
        b.ring(x + s * 0.038, 1.49, -0.293, r * 0.82, 0.011, alloy, 0, HPI);
      }
      b.cyl(s * 1.258, 1.49, -0.293, 0.071, 0.071, 0.06, alloy, 0, 0, HPI);
    }
    b.box(0, 0.263, 0.15, 0.09, 0.134, 1.35, iron);
    for (const z of [-0.43, 0.79]) {
      b.box(0, 0.134, z, 0.69, 0.083, 0.113, iron, true);
      b.box(0, 0.289, z, 0.094, 0.3, 0.106, iron);
    }
    b.box(0, 0.575, -0.02, 0.57, 0.16, 0.99, '#547361', true, -0.26);
    b.box(0, 0.475, 0.67, 0.56, 0.14, 0.35, '#53725d', true);
    b.box(0, 0.67, -0.24, 0.49, 0.018, 0.051, '#9cac8c', true, -0.26);
  });
  b.site(water, () => {
    table(b, water, '#a79d82', '#576c62', true);
    const h = water.h;
    const x = -0.44;
    b.box(x, h + 0.245, -0.12, 0.57, 0.49, 0.47, '#d9e2d4', true);
    b.box(x, h + 0.246, 0.113, 0.37, 0.26, 0.029, iron, true);
    b.box(x, h + 0.13, 0.18, 0.42, 0.027, 0.19, alloy, true);
    for (const s of [-1, 1])
      b.box(x + s * 0.087, h + 0.34, 0.147, 0.062, 0.047, 0.081, s > 0 ? sea : rose, true);
    b.cyl(x, h + 0.53, -0.13, 0.16, 0.11, 0.07, '#56968f');
    b.cyl(x, h + 0.64, -0.13, 0.239, 0.155, 0.145, '#82c0b6');
    b.cyl(x, h + 0.849, -0.13, 0.238, 0.239, 0.276, '#89cabc', 0, 0, 0, 18);
    b.cyl(x, h + 1.012, -0.13, 0.166, 0.238, 0.07, '#a3d6c7');
    for (const y of [0.74, 0.91]) b.ring(x, h + y, -0.13, 0.24, 0.014, '#6eaba7', HPI);
    for (let i = 0; i < 2; i++) {
      const sx = 0.017 + i * 0.205;
      b.cyl(sx, h + 0.122, 0.235, 0.078, 0.058, 0.23, '#b7d2c6');
      b.cyl(sx, h + 0.235, 0.235, 0.068, 0.065, 0.01, '#72aca9');
      b.ring(sx, h + 0.24, 0.235, 0.072, 0.007, paper, HPI);
    }
    // A lunch plate with rice, beans and a cut orange sits beside the refill tap.
    b.cyl(0.51, h + 0.029, -0.1, 0.252, 0.204, 0.055, stone, 0, 0, 0, 20);
    b.blob(0.435, h + 0.104, -0.08, 0.105, 0.069, 0.127, linen);
    for (let i = 0; i < 8; i++)
      b.blob(
        0.543 + Math.cos(i * 2.39) * 0.063,
        h + 0.087 + (i % 2) * 0.012,
        -0.16 + Math.sin(i * 2.39) * 0.052,
        0.035,
        0.022,
        0.02,
        '#844d3b',
        0.22,
      );
    b.blob(0.6, h + 0.108, -0.022, 0.071, 0.065, 0.074, '#d58b42');
  });
  b.site(recovery, () => {
    const h = recovery.h;
    table(b, recovery, iron, iron);
    b.box(0, h + 0.049, 0, recovery.w * 0.97, 0.115, recovery.d * 0.97, '#859f7e', true);
    // Kettlebell, towel rolls with exposed concentric ends.
    b.blob(-0.59, h + 0.32, -0.02, 0.204, 0.224, 0.176, iron);
    b.ring(-0.59, h + 0.545, -0.02, 0.129, 0.036, iron);
    for (const [i, dx] of [
      [0, 0.33],
      [1, 0.61],
    ] as const) {
      b.cyl(dx, h + 0.215, -0.023, 0.112, 0.112, 0.41, i ? linen : '#aabbb0', HPI);
      b.ring(dx, h + 0.215, 0.19, 0.071, 0.015, i ? '#bda98e' : '#79998d');
    }
  });
}

function designWorkshop(b: Model, [digital, models, seat]: readonly ExhibitFixture[]) {
  b.site(digital, () => {
    table(b, digital, '#be956e', '#615662', true);
    const h = digital.h;
    monitor(b, -0.15, h, -0.245, 1.49, 'bakery', '#4b4350');
    keyboard(b, -0.2, h, 0.31, 0.84);
    b.blob(0.45, h + 0.038, 0.3, 0.075, 0.037, 0.11, '#7a8178');
    b.box(0.808, h + 0.046, -0.12, 0.345, 0.061, 0.32, '#5b575a', true);
    b.box(0.806, h + 0.306, -0.13, 0.297, 0.5, 0.041, '#42484b', true, -0.08);
    b.art(0.806, h + 0.302, -0.101, 0.257, 0.397, 'florist', -0.08);
    b.cyl(-0.98, h + 0.145, -0.084, 0.106, 0.086, 0.29, sea);
    for (const [j, tone] of [walnut, rose, brass].entries()) {
      const x = -1.01 + j * 0.045;
      b.tube([x, h + 0.14, -0.083], [x + (j - 1) * 0.032, h + 0.41 + j * 0.054, -0.079], 0.015, tone);
    }
  });
  b.site(models, () => {
    table(b, models, '#c9a374', '#796751');
    const h = models.h;
    // A miniature shopfront: glazed door, display windows, awning, pavement.
    b.box(-0.24, h + 0.039, -0.12, 1.45, 0.076, 0.86, '#9a9784', true);
    b.box(-0.24, h + 0.45, -0.147, 1.21, 0.77, 0.54, '#d9b48b');
    b.box(-0.24, h + 0.85, -0.145, 1.32, 0.083, 0.64, '#726452', true);
    b.box(-0.24, h + 0.65, 0.14, 1.18, 0.111, 0.067, '#725751');
    b.box(-0.09, h + 0.36, 0.141, 0.37, 0.495, 0.055, '#48615d');
    b.box(-0.09, h + 0.42, 0.172, 0.289, 0.281, 0.017, '#a9c7bc');
    b.box(0.03, h + 0.29, 0.189, 0.028, 0.056, 0.02, brass);
    for (const dx of [-0.6, 0.192]) {
      b.box(dx, h + 0.39, 0.143, 0.277, 0.385, 0.061, '#5d6557');
      b.box(dx, h + 0.405, 0.181, 0.226, 0.274, 0.022, '#bad3be');
      b.box(dx, h + 0.381, 0.196, 0.229, 0.023, 0.022, paper);
      b.box(dx, h + 0.243, 0.194, 0.337, 0.04, 0.093, '#526f60');
    }
    for (let i = 0; i < 9; i++) {
      const x = -0.819 + i * 0.144,
        tone = i % 2 ? '#d5af84' : '#a05f4f';
      b.box(x, h + 0.63, 0.24, 0.145, 0.041, 0.29, tone, false, 0.24);
      b.box(x, h + 0.566, 0.375, 0.144, 0.083, 0.032, tone, true);
    }
    b.art(-0.235, h + 0.749, 0.132, 0.78, 0.125, 'bakery');
    // Sample board and a ceramic prop let the digital and physical crafts read together.
    b.box(0.75, h + 0.22, -0.26, 0.54, 0.414, 0.071, walnut, true);
    b.art(0.75, h + 0.224, -0.221, 0.47, 0.335, 'clay');
    vessel(b, 0.77, h, 0.23, 0.47, brick);
    for (let i = 0; i < 4; i++)
      b.box(
        -0.93 + i * 0.19,
        h + 0.018,
        0.52,
        0.177,
        0.026,
        0.19,
        [moss, rose, brass, plum][i],
        false,
        0,
        (i - 1) * 0.035,
      );
  });
  b.site(
    seat,
    () => {
      const h = seat.h;
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4,
          x = Math.sin(a) * 0.36,
          z = Math.cos(a) * 0.36;
        b.tube([0, 0.2, 0], [x, 0.104, z], 0.029, iron);
        b.blob(x, 0.083, z, 0.068, 0.063, 0.064, ink);
      }
      b.cyl(0, h * 0.54, 0, 0.048, 0.073, h * 0.66, alloy);
      b.box(0, h - 0.017, 0, 0.71, 0.14, 0.62, '#746278', true);
      for (const x of [-0.252, 0.252]) b.tube([x, h - 0.06, 0.146], [x, h + 0.48, 0.23], 0.029, iron);
      b.box(0, h + 0.45, 0.252, 0.68, 0.39, 0.114, '#806b83', true, 0.1);
    },
    -0.22,
  );
}

function atelier(b: Model, [draft, model, chair]: readonly ExhibitFixture[]) {
  b.site(draft, () => {
    table(b, draft, '#c09d77', walnut, true);
    const h = draft.h;
    b.box(-0.12, h + 0.19, -0.065, 1.49, 0.084, 0.9, walnut, true, 0.28);
    b.art(-0.12, h + 0.235, -0.051, 1.37, 0.78, 'canvas', -HPI + 0.28);
    b.box(-0.12, h + 0.09, 0.385, 1.53, 0.035, 0.061, brass);
    b.cyl(0.89, h + 0.149, -0.27, 0.12, 0.098, 0.3, '#72908c');
    for (let i = 0; i < 4; i++)
      b.tube(
        [0.84 + i * 0.033, h + 0.08, -0.275],
        [0.799 + i * 0.059, h + 0.47 + (i % 2) * 0.055, -0.269 + i * 0.009],
        0.013,
        [oak, rose, brass, sea][i],
      );
    for (let i = 0; i < 2; i++) {
      b.cyl(-0.86 + i * 0.16, h + 0.11, 0.01, 0.092, 0.092, 0.76, paper, Math.PI / 2);
      b.ring(-0.86 + i * 0.16, h + 0.11, 0.397, 0.058, 0.009, oak);
    }
  });
  b.site(model, () => {
    table(b, model, '#b58b68', sea);
    const h = model.h;
    b.box(0, h + 0.064, 0, 1.86, 0.11, 1.11, '#d1c39b', true);
    b.box(0, h + 0.125, 0.045, 1.71, 0.025, 0.117, '#9f9681');
    for (const [x, z, w, d, ht, col] of [
      [-0.59, -0.27, 0.35, 0.28, 0.24, rose],
      [-0.1, -0.27, 0.31, 0.23, 0.39, sea],
      [0.47, -0.27, 0.47, 0.23, 0.24, brass],
      [-0.24, 0.31, 0.46, 0.22, 0.19, sea],
      [0.4, 0.31, 0.32, 0.24, 0.29, rose],
    ] as const) {
      b.box(x, h + 0.15 + ht / 2, z, w, ht, d, col);
      b.box(x, h + 0.16 + ht, z, w + 0.03, 0.046, d + 0.03, paper);
      for (let j = 0; j < 3; j++)
        b.box(
          x + (j - 1) * w * 0.23,
          h + 0.16 + ht * 0.6,
          z + d / 2 + 0.006,
          0.032,
          ht * 0.24,
          0.01,
          '#54706a',
        );
    }
    for (const [x, z] of [
      [-0.71, 0.3],
      [0.7, 0.22],
      [0.17, -0.28],
    ]) {
      b.cyl(x, h + 0.21, z, 0.016, 0.019, 0.16, walnut);
      b.blob(x, h + 0.33, z, 0.09, 0.13, 0.09, moss, 0, true);
    }
  });
  b.site(chair, () => stool(b, chair, '#71948a', true), 0.26);
}

function launchLab(b: Model, [rack, model, consoleDesk]: readonly ExhibitFixture[]) {
  b.site(rack, () => {
    const { w, d, h } = rack;
    b.box(0, 0.095, 0, w * 0.95, 0.14, d * 0.94, iron, true);
    b.box(0, h * 0.51, 0, w * 0.89, h - 0.16, d * 0.86, '#28423f');
    for (const s of [-1, 1]) b.box(s * w * 0.45, h * 0.51, d * 0.43, 0.08, h * 0.94, 0.08, alloy);
    for (let i = 0; i < 5; i++) {
      const y = 0.29 + i * 0.32;
      b.box(0, y, d * 0.447, w * 0.83, 0.259, 0.094, '#536861', true);
      for (let j = 0; j < 7; j++) b.box(-0.44 + j * 0.098, y + 0.004, d * 0.493, 0.037, 0.11, 0.018, ink);
      for (let j = 0; j < 2; j++)
        b.blob(0.34 + j * 0.088, y + 0.025, d * 0.499, 0.025, 0.025, 0.012, j ? jade : '#e9b369');
      b.box(0.386, y - 0.065, d * 0.499, 0.155, 0.013, 0.017, stone);
    }
    for (let i = 0; i < 3; i++) {
      const x = -0.46 + i * 0.133;
      b.tube([x, 1.685, d * 0.49], [x - 0.088, 1.606, d * 0.54], 0.012, [jade, brass, rose][i]);
    }
  });
  b.site(model, () => {
    plinth(b, model, '#83948a', '#466359');
    const h = model.h;
    b.cyl(0, h + 0.045, 0, 0.51, 0.55, 0.086, '#537d70', 0, 0, 0, 20);
    const cx = 0.06;
    b.cyl(cx, h + 0.596, -0.07, 0.18, 0.195, 0.87, stone, 0, 0, 0, 18);
    b.cyl(cx, h + 1.194, -0.07, 0.012, 0.18, 0.36, '#4d9d8e', 0, 0, 0, 18);
    b.cyl(cx, h + 0.298, -0.07, 0.199, 0.199, 0.086, jade);
    b.ring(cx, h + 0.815, 0.097, 0.078, 0.015, '#6f8f86');
    b.cyl(cx, h + 0.815, 0.103, 0.061, 0.061, 0.018, '#426471', HPI);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + 0.14,
        dx = Math.cos(a),
        dz = Math.sin(a);
      b.tube(
        [cx + dx * 0.32, h + 0.105, -0.07 + dz * 0.32],
        [cx + dx * 0.138, h + 0.476, -0.07 + dz * 0.138],
        0.067,
        brick,
        0.036,
      );
    }
    b.cyl(cx, h + 0.165, -0.07, 0.12, 0.15, 0.12, iron);
  });
  b.site(consoleDesk, () => {
    table(b, consoleDesk, '#7e9b8c', iron);
    const h = consoleDesk.h;
    monitor(b, 0, h, -0.123, 0.86, 'release');
    keyboard(b, -0.07, h, 0.2, 0.61);
    b.cyl(0.5, h + 0.083, 0.12, 0.072, 0.083, 0.157, brick);
    b.cyl(0.5, h + 0.171, 0.12, 0.063, 0.069, 0.032, '#df8c70');
  });
}

function broadcast(b: Model, [desk, cam, chair]: readonly ExhibitFixture[]) {
  b.site(desk, () => {
    table(b, desk, '#986e67', '#503f49');
    const h = desk.h;
    monitor(b, -0.3, h, -0.32, 1.23, 'camera');
    monitor(b, 0.76, h, -0.3, 0.69, 'canvas');
    b.box(-0.15, h + 0.058, 0.208, 1.28, 0.085, 0.542, '#393942', true);
    for (let i = 0; i < 8; i++) {
      const x = -0.69 + i * 0.143;
      b.box(x, h + 0.106, 0.254, 0.015, 0.01, 0.255, alloy);
      b.box(x, h + 0.127, 0.234 + ((i % 3) - 1) * 0.07, 0.088, 0.047, 0.071, i < 5 ? '#c3b5a4' : rose, true);
      b.cyl(x, h + 0.126, 0.006, 0.032, 0.036, 0.045, jade);
    }
    b.cyl(-1.04, h + 0.033, -0.11, 0.15, 0.18, 0.061, ink);
    b.tube([-1.04, h + 0.04, -0.11], [-1.04, h + 0.82, -0.11], 0.028, alloy);
    b.tube([-1.04, h + 0.8, -0.11], [-0.76, h + 0.7, 0.1], 0.026, iron);
    b.blob(-0.73, h + 0.661, 0.15, 0.068, 0.109, 0.074, ink, 0.46);
    b.ring(-0.69, h + 0.661, 0.242, 0.101, 0.012, iron, 0, -0.22);
  });
  b.site(
    cam,
    () => {
      const h = cam.h;
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3 + 0.17,
          x = Math.sin(a) * 0.57,
          z = Math.cos(a) * 0.57;
        b.tube([x, 0.055, z], [x * 0.08, h - 0.22, z * 0.08], 0.036, iron, 0.054);
        b.blob(x, 0.064, z, 0.069, 0.043, 0.064, ink);
        b.tube([x * 0.66, 0.55, z * 0.66], [0, 0.68, 0], 0.018, alloy);
      }
      b.cyl(0, h - 0.13, 0, 0.076, 0.093, 0.27, alloy);
      b.box(0, h + 0.09, 0, 0.532, 0.346, 0.5, '#363b42', true);
      b.cyl(0, h + 0.083, 0.344, 0.155, 0.136, 0.253, iron, HPI, 0, 0, 18);
      b.cyl(0, h + 0.083, 0.49, 0.174, 0.172, 0.07, ink, HPI, 0, 0, 20);
      b.cyl(0, h + 0.083, 0.531, 0.132, 0.132, 0.01, '#6d929c', HPI);
      b.ring(0, h + 0.083, 0.539, 0.107, 0.011, '#9ab4b6');
      b.box(-0.276, h + 0.117, -0.065, 0.11, 0.293, 0.253, ink, true);
      b.box(0, h + 0.347, -0.105, 0.226, 0.117, 0.177, ink, true);
      b.box(0.12, h + 0.228, 0.259, 0.049, 0.032, 0.019, '#d87b73');
      b.tube([0.171, h - 0.12, -0.04], [0.29, h - 0.25, -0.39], 0.025, iron);
    },
    -0.46,
  );
  b.site(chair, () => stool(b, chair, '#92666b', true), 0.19);
}

function commons(b: Model, [left, right, coffee]: readonly ExhibitFixture[]) {
  for (const [i, sofa] of [left, right].entries())
    b.site(
      sofa,
      () => {
        const length = sofa.d,
          width = sofa.w;
        for (const s of [-1, 1])
          for (const j of [-1, 1])
            b.cyl(s * (length * 0.45), 0.14, j * width * 0.34, 0.055, 0.047, 0.205, walnut);
        b.box(0, 0.29, 0, length, 0.24, width * 0.93, walnut, true);
        b.box(0, 0.42, 0, length - 0.07, 0.2, width * 0.92, '#ac765a', true);
        b.box(0, 0.81, -width * 0.406, length - 0.06, 0.75, 0.224, rose, true, -0.09);
        for (let k = 0; k < 3; k++) {
          const x = (k - 1) * length * 0.282;
          b.box(x, 0.55, 0.045, length * 0.273, 0.197, width * 0.72, '#c99679', true);
          b.box(x, 0.865, -width * 0.305, length * 0.27, 0.426, 0.171, '#bd8370', true, -0.12);
        }
        for (const s of [-1, 1])
          b.box(s * (length / 2 - 0.1), 0.646, 0, 0.179, 0.39, width * 0.91, '#ac765e', true);
        b.box(-length * 0.31, 0.8, -0.088, 0.41, 0.4, 0.14, linen, true, -0.12, 0.08, 0.2);
      },
      i ? -HPI : HPI,
    );
  b.site(coffee, () => {
    const h = coffee.h;
    b.cyl(0, 0.07, 0, 0.29, 0.37, 0.105, walnut, 0, 0, 0, 20);
    b.cyl(0, h * 0.5, 0, 0.091, 0.146, h - 0.15, brass);
    b.cyl(0, h - 0.04, 0, coffee.w * 0.5, coffee.w * 0.47, 0.08, oak, 0, 0, 0, 24);
    notebook(b, -0.11, h, 0.075, 0.54, 'club');
    mug(b, 0.26, h, -0.145, 0.083, '#a76a55');
    plant(b, -0.19, h, -0.24, 0.1, 5, sea);
  });
}

function retreat(b: Model, [desk, seat, tea]: readonly ExhibitFixture[]) {
  b.site(desk, () => {
    table(b, desk, '#b58c69', walnut, true);
    const h = desk.h;
    // Mechanical clock: chapter ring, twelve ticks, separate hands and feet.
    const x = -0.38,
      y = h + 0.376,
      z = -0.13,
      r = 0.3;
    b.cyl(x, y, z, r, r, 0.154, '#a86558', HPI, 0, 0, 24);
    b.cyl(x, y, z + 0.082, r * 0.88, r * 0.88, 0.021, paper, HPI, 0, 0, 24);
    b.ring(x, y, z + 0.099, r * 0.87, 0.014, brass);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      b.tube(
        [x + Math.sin(a) * r * 0.73, y + Math.cos(a) * r * 0.73, z + 0.107],
        [x + Math.sin(a) * r * 0.62, y + Math.cos(a) * r * 0.62, z + 0.107],
        0.008,
        walnut,
      );
    }
    b.tube([x, y, z + 0.114], [x + 0.087, y + 0.067, z + 0.114], 0.012, walnut);
    b.tube([x, y, z + 0.117], [x + 0.014, y - 0.162, z + 0.117], 0.009, brick);
    for (const s of [-1, 1])
      b.tube([x + s * 0.19, h + 0.026, z], [x + s * 0.151, h + 0.192, z], 0.026, brass);
    lamp(b, 0.57, h, -0.27, 0.69, '#8b9b81');
    notebook(b, 0.22, h, 0.242, 0.59, 'timer');
  });
  b.site(
    seat,
    () => {
      for (const s of [-1, 1])
        for (const j of [-1, 1])
          b.tube([s * 0.41, 0.04, j * 0.42], [s * 0.37, 0.39, j * 0.37], 0.043, walnut, 0.056);
      b.box(0, 0.39, 0, 1.08, 0.215, 1.03, '#986f5c', true);
      b.box(0, 0.52, 0.05, 0.88, 0.192, 0.87, '#b18a72', true);
      b.box(0, 0.84, -0.397, 0.98, 0.76, 0.228, '#a07a68', true, -0.15);
      for (const s of [-1, 1]) b.box(s * 0.49, 0.64, 0, 0.16, 0.35, 1.01, '#a57c67', true);
      b.box(0.14, 0.781, -0.245, 0.41, 0.36, 0.13, '#bec5ad', true, -0.17, 0, -0.17);
    },
    -0.27,
  );
  b.site(tea, () => {
    const r = tea.w * 0.5,
      h = tea.h;
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3;
      b.tube(
        [Math.sin(a) * r * 0.83, 0.035, Math.cos(a) * r * 0.83],
        [Math.sin(a) * r * 0.6, h - 0.07, Math.cos(a) * r * 0.6],
        0.025,
        walnut,
        0.032,
      );
    }
    b.cyl(0, h - 0.043, 0, r, r * 0.92, 0.086, oak, 0, 0, 0, 18);
    books(b, -0.08, h, -0.09, 0.33, 2);
    mug(b, 0.14, h, 0.115, 0.083, sea);
  });
}

function gallery(b: Model, [print, materials, papers]: readonly ExhibitFixture[]) {
  b.site(print, () => {
    plinth(b, print, stone, '#798476');
    const h = print.h;
    // A print proof on a studio easel; the small oak lip physically supports it.
    for (const s of [-1, 1]) b.tube([s * 0.6, h + 0.01, 0.27], [s * 0.13, h + 1.31, -0.08], 0.039, oak);
    b.tube([0, h + 0.03, -0.33], [0, h + 1.08, -0.02], 0.04, walnut);
    b.box(0, h + 0.76, 0.113, 1.47, 0.89, 0.068, walnut, true, -0.11);
    b.art(0, h + 0.763, 0.153, 1.37, 0.79, 'harbour', -0.11);
    b.box(0, h + 0.3, 0.188, 1.52, 0.071, 0.13, oak, true);
  });
  b.site(materials, () => {
    plinth(b, materials, '#d1bb99', '#8a827b');
    const h = materials.h;
    // One small tabletop press, fed with a second two-colour proof.
    b.box(0, h + 0.064, 0, 1.55, 0.128, 0.84, '#918977', true);
    for (const x of [-0.58, 0.58]) {
      b.box(x, h + 0.314, -0.08, 0.103, 0.52, 0.4, '#54726c', true);
      b.blob(x, h + 0.553, -0.08, 0.108, 0.12, 0.133, '#436761');
    }
    b.cyl(0, h + 0.39, -0.06, 0.146, 0.146, 1.18, alloy, 0, 0, HPI, 18);
    b.cyl(0, h + 0.618, -0.06, 0.07, 0.07, 1.18, '#6f7f74', 0, 0, HPI);
    b.ring(0.76, h + 0.415, -0.06, 0.224, 0.022, walnut, 0, HPI);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      b.tube(
        [0.755, h + 0.415, -0.06],
        [0.755, h + 0.415 + Math.cos(a) * 0.211, -0.06 + Math.sin(a) * 0.211],
        0.012,
        brass,
      );
    }
    b.box(0, h + 0.139, 0.211, 1.04, 0.019, 0.48, paper);
    b.art(0, h + 0.15, 0.218, 0.95, 0.39, 'harbour', -HPI);
    for (const [j, tone] of ['#356a70', '#c57658'].entries()) {
      b.cyl(-0.849, h + 0.072, -0.2 + j * 0.36, 0.1, 0.087, 0.14, tone);
      b.cyl(-0.849, h + 0.149, -0.2 + j * 0.36, 0.104, 0.104, 0.022, brass);
    }
  });
  b.site(papers, () => {
    table(b, papers, '#ad9077', walnut);
    const h = papers.h;
    books(b, -0.25, h, -0.03, 0.61, 2);
    b.art(-0.25, h + 0.107, -0.022, 0.54, 0.36, 'harbour', -HPI);
    for (let i = 0; i < 4; i++)
      b.box(
        0.18 + i * 0.088,
        h + 0.014 + i * 0.003,
        0.03,
        0.172,
        0.027,
        0.361,
        [sea, brick, paper, '#c0ab87'][i],
        false,
        0,
        (i - 1.4) * 0.18,
      );
  });
}

function phone(b: Model, x: number, h: number, z: number, s = 1) {
  b.box(x, h + 0.077 * s, z, 0.66 * s, 0.154 * s, 0.415 * s, '#43565b', true);
  b.box(x, h + 0.166 * s, z + 0.018 * s, 0.425 * s, 0.053 * s, 0.264 * s, '#91a8a6', true);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      b.box(
        x + (i - 1) * 0.091 * s,
        h + 0.202 * s,
        z + (j - 1) * 0.064 * s + 0.018 * s,
        0.061 * s,
        0.029 * s,
        0.037 * s,
        stone,
        true,
      );
  b.tube(
    [x - 0.237 * s, h + 0.292 * s, z - 0.145 * s],
    [x + 0.237 * s, h + 0.292 * s, z - 0.145 * s],
    0.042 * s,
    ink,
  );
  for (const sign of [-1, 1]) {
    b.tube(
      [x + sign * 0.17 * s, h + 0.289 * s, z - 0.145 * s],
      [x + sign * 0.26 * s, h + 0.238 * s, z - 0.13 * s],
      0.047 * s,
      ink,
      0.071 * s,
    );
    b.blob(x + sign * 0.267 * s, h + 0.222 * s, z - 0.109 * s, 0.089 * s, 0.07 * s, 0.094 * s, ink);
  }
  // The coiled lead curls across the counter beside the receiver.
  for (let i = 0; i < 6; i++)
    b.ring(
      x + 0.366 * s + i * 0.021 * s,
      h + 0.063 * s,
      z - 0.036 * s + Math.sin(i * 0.7) * 0.033 * s,
      0.051 * s,
      0.009 * s,
      ink,
      0,
      HPI * 0.7,
    );
}
function exchange(b: Model, [counter, listen, bench]: readonly ExhibitFixture[]) {
  b.site(counter, () => {
    table(b, counter, '#8ea59e', iron, true);
    const h = counter.h;
    phone(b, 0.31, h, 0.183);
    monitor(b, -0.32, h, -0.201, 0.87, 'inbox', '#394f59');
    books(b, -0.7, h, 0.263, 0.32, 2);
  });
  b.site(listen, () => {
    const h = listen.h;
    table(b, listen, '#9b9d86', '#536866');
    // Felt fins only enclose the back of the station; its front remains open.
    b.box(0, h + 0.626, -0.43, 1.36, 1.24, 0.12, '#465b5d', true);
    for (let i = 0; i < 9; i++)
      b.box(-0.55 + i * 0.14, h + 0.63, -0.344, 0.081, 0.996, 0.078, i % 2 ? '#678783' : '#80928c', true);
    b.cyl(0, h + 0.025, 0.02, 0.158, 0.187, 0.05, iron);
    b.cyl(0, h + 0.28, 0.017, 0.033, 0.049, 0.47, brass);
    b.cyl(0, h + 0.502, 0.03, 0.076, 0.07, 0.27, walnut, HPI);
    b.ring(0, h + 0.526, 0.09, 0.291, 0.048, ink, 0, 0, 0, Math.PI);
    b.ring(0, h + 0.532, 0.085, 0.253, 0.016, brass, 0, 0, 0, Math.PI);
    for (const j of [-1, 1]) {
      b.box(j * 0.288, h + 0.483, 0.09, 0.062, 0.157, 0.068, alloy, true);
      b.blob(j * 0.272, h + 0.405, 0.09, 0.081, 0.128, 0.093, '#354b53');
      b.blob(j * 0.22, h + 0.408, 0.09, 0.04, 0.105, 0.079, '#859285');
    }
  });
  b.site(bench, () => {
    const h = bench.h;
    for (const x of [-0.41, 0.41])
      for (const z of [-0.27, 0.27]) b.tube([x, 0.036, z], [x * 0.92, h - 0.1, z * 0.89], 0.033, iron, 0.045);
    b.box(0, h - 0.15, 0, 1.08, 0.13, 0.76, walnut, true);
    b.box(0, h - 0.024, 0, 1.12, 0.15, 0.81, '#758b91', true);
    for (const x of [-0.38, 0.38]) b.tube([x, h - 0.12, -0.24], [x, h + 0.36, -0.36], 0.026, iron);
    b.box(0, h + 0.34, -0.351, 0.92, 0.242, 0.095, '#819594', true, -0.1);
  });
}

function archive(b: Model, [stacks, reading, relic]: readonly ExhibitFixture[]) {
  b.site(stacks, () => {
    const { w, d, h } = stacks;
    b.box(0, 0.081, 0, w, 0.162, d, walnut, true);
    b.box(0, h * 0.51, -0.39, w * 0.92, h - 0.215, 0.105, '#79604c');
    for (const side of [-1, 1]) b.box(side * (w / 2 - 0.072), h * 0.5, 0, 0.126, h, d * 0.96, walnut, true);
    for (let row = 0; row < 4; row++) {
      const y = 0.17 + row * 0.604;
      b.box(0, y, 0, w - 0.11, 0.077, d * 0.94, oak, true);
      if (row % 2 === 0) {
        for (let i = 0; i < 9; i++) {
          const x = -0.83 + i * 0.207,
            ht = 0.245 + ((i * 3 + row) % 5) * 0.045,
            c = [plum, moss, brick, '#99815d', sea][(i + row) % 5];
          b.box(x, y + 0.041 + ht / 2, -0.05, 0.146, ht, 0.417, c, false, 0, 0, i === 7 ? -0.09 : 0);
          b.box(x, y + 0.073 + ht * 0.68, 0.162, 0.118, 0.025, 0.013, brass);
          b.box(x, y + 0.073 + ht * 0.26, 0.162, 0.125, 0.014, 0.013, linen);
        }
      } else {
        for (let i = 0; i < 7; i++) {
          const x = -0.8 + i * 0.25,
            ry = y + 0.144 + (i % 2) * 0.017;
          b.cyl(x, ry, -0.006, 0.087, 0.087, 0.47, i % 2 ? linen : paper, HPI);
          b.ring(x, ry, 0.237, 0.053, 0.011, oak);
          b.ring(x, ry + 0.004, -0.071, 0.091, 0.015, '#977a57');
        }
        for (let i = 0; i < 5; i++) b.cyl(-0.65 + i * 0.26, y + 0.293, -0.06, 0.077, 0.077, 0.43, linen, HPI);
      }
    }
    b.box(0, h + 0.015, 0, w + 0.025, 0.093, d + 0.022, walnut, true);
  });
  b.site(reading, () => {
    table(b, reading, '#a37b54', walnut, true);
    const h = reading.h;
    b.box(0.085, h + 0.125, 0.106, 1.01, 0.16, 0.65, oak, true, 0.16);
    b.box(0.085, h + 0.208, 0.13, 1.04, 0.073, 0.659, '#815948', true, 0.16);
    b.art(0.085, h + 0.249, 0.135, 0.958, 0.533, 'folio', -HPI + 0.16);
    lamp(b, 0.77, h, -0.334, 0.83, '#77917b');
    // Copper magnifying glass and its wood handle.
    b.ring(-0.681, h + 0.037, 0.186, 0.119, 0.017, brass, HPI);
    b.tube([-0.731, h + 0.035, 0.28], [-0.854, h + 0.037, 0.48], 0.025, walnut, 0.041);
    books(b, -0.563, h, -0.258, 0.59, 2);
  });
  b.site(relic, () => {
    const h = relic.h;
    plinth(b, relic, '#c7b795', '#8a7866');
    vessel(b, 0, h, 0, 1.16, '#b77e57');
    for (const j of [-1, 1]) b.ring(j * 0.269, h + 0.584, 0, 0.133, 0.029, brick, 0, j * 0.45);
    b.ring(0, h + 0.269, 0, 0.348, 0.016, '#855f4e', HPI);
  });
}

/** The three child meshes match EXHIBIT_FIXTURES order. Studio may replace each independently. */
export function createShowcaseExhibitProps(room: Pavilion): THREE.Group {
  const group = new THREE.Group();
  group.name = 'showcase-exhibit-props:' + room.id;
  group.position.set(room.x, room.y, room.z);
  group.rotation.y = room.front === 1 ? 0 : Math.PI;
  const b = new Model(),
    build = {
      colateral: atelier,
      breezedeploy: launchLab,
      tommyyipxyz: broadcast,
      vital: vitality,
      dollarvibeclub: commons,
      'b2g-pomodoro': retreat,
      novafront: gallery,
      'hey-quad': exchange,
      yiplabs: designWorkshop,
      vestige: archive,
    }[room.id];
  build(b, EXHIBIT_FIXTURES[room.id]);
  for (const [i, mesh] of b.fixtures.entries()) {
    mesh.name = room.id + '-fixture-' + i;
    group.add(mesh);
  }
  return group;
}
