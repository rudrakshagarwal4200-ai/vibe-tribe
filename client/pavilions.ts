import * as THREE from 'three';
import { pavilionForms, roofSection, type Pavilion } from '../shared/showcase-architecture.ts';
import { type Finish, type PavilionMaterials, signUV } from './pavilion-materials.ts';
import type { City } from './world.ts';

type P3 = readonly [number, number, number];
const ink = '#343f40',
  bronze = '#a0815d',
  cedar = '#a07a52',
  cool = '#91c6c5',
  amber = '#d4b484';
const white = '#dfd8c3';
const cs = new Map<string, THREE.Color>();
interface Face {
  yaw: number;
  x: number;
  z: number;
  length: number;
}
type WindowType = 'strip' | 'sash' | 'arc' | 'tall';
const glazing: Record<Pavilion['style'], WindowType> = {
  canvas: 'sash',
  launch: 'tall',
  broadcast: 'strip',
  training: 'sash',
  commons: 'arc',
  retreat: 'strip',
  gallery: 'strip',
  exchange: 'tall',
  workshop: 'sash',
  archive: 'arc',
};

function sectionShape(points: readonly (readonly [number, number])[]): THREE.Shape {
  const shape = new THREE.Shape().moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  return shape.closePath();
}

class Builder {
  readonly form: (typeof pavilionForms)[Pavilion['style']];
  readonly front: Face;
  readonly back: Face;
  readonly sides: Face[];
  private readonly world: THREE.Vector3;
  private readonly facing: THREE.Euler;
  constructor(
    private city: Pick<City, 'add'>,
    readonly room: Pavilion,
    private materials: PavilionMaterials,
  ) {
    this.form = pavilionForms[room.style];
    this.world = new THREE.Vector3(room.x, room.y, room.z);
    this.facing = new THREE.Euler(0, room.front === 1 ? 0 : Math.PI, 0);
    this.front = { yaw: 0, x: 0, z: room.depth / 2, length: room.width - 0.6 };
    this.back = { yaw: Math.PI, x: 0, z: -room.depth / 2, length: room.width - 0.6 };
    this.sides = [-1, 1].map((s) => ({
      yaw: (s * Math.PI) / 2,
      x: (s * room.width) / 2,
      z: 0,
      length: room.depth,
    }));
  }
  put(g: THREE.BufferGeometry, kind: Finish, pigment: string, x = 0, y = 0, z = 0, yaw = 0, roll = 0): void {
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv');
    const tint = cs.get(pigment) ?? new THREE.Color(pigment);
    cs.set(pigment, tint);
    const color = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      tint.toArray(color, i * 3);
      if (kind === 'label' || kind === 'glass') continue;
      const nx = Math.abs(n.getX(i)),
        ny = Math.abs(n.getY(i)),
        nz = Math.abs(n.getZ(i));
      const scale = kind === 'brick' ? 1.22 : kind === 'timber' ? 1.05 : 2.5;
      uv.setXY(
        i,
        (nx > nz && nx > ny ? p.getZ(i) : p.getX(i)) / scale,
        (ny > nx && ny > nz ? p.getZ(i) : p.getY(i)) / scale,
      );
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    const local = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ'));
    local.setPosition(x, y, z);
    g.applyMatrix4(local);
    this.city.add(g, this.materials[kind], this.world, this.facing);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    kind: Finish,
    color: string,
    yaw = 0,
    roll = 0,
  ): void {
    this.put(new THREE.BoxGeometry(w, h, d), kind, color, x, y, z, yaw, roll);
  }
  facePut(
    f: Face,
    g: THREE.BufferGeometry,
    kind: Finish,
    color: string,
    u: number,
    y: number,
    offset: number,
  ): void {
    const c = Math.cos(f.yaw),
      s = Math.sin(f.yaw);
    this.put(g, kind, color, f.x + u * c + offset * s, y, f.z - u * s + offset * c, f.yaw);
  }
  panel(
    f: Face,
    u: number,
    y: number,
    offset: number,
    w: number,
    h: number,
    d: number,
    k: Finish,
    color: string,
  ): void {
    this.facePut(f, new THREE.BoxGeometry(w, h, d), k, color, u, y, offset);
  }
  beam(a: P3, b: P3, width: number, depth: number, k: Finish, color: string): void {
    const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const g = new THREE.BoxGeometry(width, v.length(), depth);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
    this.put(g, k, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }
  horizontalRound(
    w: number,
    d: number,
    r: number,
    thickness: number,
    k: Finish,
    color: string,
    x: number,
    y: number,
    z: number,
  ): void {
    const a = w / 2,
      b = d / 2,
      sh = new THREE.Shape().moveTo(-a + r, -b);
    sh.lineTo(a - r, -b)
      .quadraticCurveTo(a, -b, a, -b + r)
      .lineTo(a, b - r)
      .quadraticCurveTo(a, b, a - r, b)
      .lineTo(-a + r, b)
      .quadraticCurveTo(-a, b, -a, b - r)
      .lineTo(-a, -b + r)
      .quadraticCurveTo(-a, -b, -a + r, -b)
      .closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 6,
    }).rotateX(-Math.PI / 2);
    this.put(g, k, color, x, y - thickness / 2, z);
  }
}

function windowBay(b: Builder, f: Face, left: number, right: number, style: WindowType): void {
  const { room: r, form } = b;
  const h = r.height - 0.36;
  const center = (left + right) / 2,
    span = right - left;
  const side = (style === 'tall' ? 0.23 : style === 'arc' ? 0.15 : 0.105) * span;
  const w = span - 2 * side,
    sill = style === 'strip' ? 1.08 : style === 'tall' ? 0.68 : 0.83;
  const head =
    style === 'strip' ? Math.min(h - 0.65, 3.18) : Math.min(h - 0.5, style === 'tall' ? 4.85 : 3.78);
  const height = head - sill;
  const masonry: Finish =
    r.style === 'archive' || r.style === 'workshop' || r.style === 'commons' ? 'brick' : 'lime';
  const wall = (u: number, y: number, w: number, h: number) =>
    b.panel(f, u, y, -0.15, w, h, 0.3, masonry, form.wall);
  // Deliberately model separate piers, sills and lintels; a transparent decal
  // over an uninterrupted wall would hide the real MCP-furnished interior.
  wall(left + side / 2, h / 2, side, h);
  wall(right - side / 2, h / 2, side, h);
  wall(center, sill / 2, w, sill);
  wall(center, (head + h) / 2, w, h - head);
  b.panel(f, center, sill - 0.045, 0.028, w + 0.16, 0.095, 0.14, 'lime', form.inside);
  const arc = style === 'arc';
  const spring = arc ? head - Math.min(w * 0.35, height * 0.42) : head;
  const rise = head - spring,
    half = w / 2;
  if (arc) {
    // Fill the spandrel above a genuine elliptical opening.
    const dome = new THREE.Shape().moveTo(-half, 0).lineTo(-half, rise).lineTo(half, rise).lineTo(half, 0);
    for (let i = 1; i <= 14; i++) {
      const a = (Math.PI * i) / 14;
      dome.lineTo(Math.cos(a) * half, Math.sin(a) * rise);
    }
    const crown = new THREE.ExtrudeGeometry(dome.closePath(), { depth: 0.3, bevelEnabled: false });
    b.facePut(f, crown, masonry, form.wall, center, spring, -0.3);
  }
  const glass = new THREE.Shape()
    .moveTo(-half, 0)
    .lineTo(half, 0)
    .lineTo(half, spring - sill);
  if (arc)
    for (let i = 1; i <= 14; i++) {
      const a = (Math.PI * i) / 14;
      glass.lineTo(Math.cos(a) * half, spring - sill + Math.sin(a) * rise);
    }
  else glass.lineTo(-half, height);
  b.facePut(
    f,
    new THREE.ShapeGeometry(glass.closePath()),
    'glass',
    ['archive', 'commons', 'retreat'].includes(r.style) ? amber : cool,
    center,
    sill,
    -0.13,
  );
  const frame: Finish = r.style === 'retreat' || r.style === 'training' ? 'timber' : 'metal';
  const paint = frame === 'timber' ? cedar : ink;
  for (const sign of [-1, 1])
    b.panel(
      f,
      center + sign * (half - 0.045),
      (sill + spring) / 2,
      -0.094,
      0.09,
      spring - sill,
      0.094,
      frame,
      paint,
    );
  if (!arc) b.panel(f, center, head - 0.04, -0.08, w, 0.08, 0.12, frame, paint);
  else {
    const archTrim: [number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i * Math.PI) / 16;
      archTrim.push([Math.cos(a) * (half + 0.085), Math.sin(a) * (rise + 0.085)]);
    }
    for (let i = 16; i >= 0; i--) {
      const a = (i * Math.PI) / 16;
      archTrim.push([Math.cos(a) * (half - 0.035), Math.sin(a) * (rise - 0.035)]);
    }
    const band = new THREE.ExtrudeGeometry(sectionShape(archTrim), { depth: 0.085, bevelEnabled: false });
    b.facePut(f, band, 'lime', form.inside, center, spring, -0.005);
  }
  const divisions = style === 'sash' ? Math.max(2, Math.round(w / 1.25)) : w > 2.9 ? 2 : 1;
  for (let i = 1; i < divisions; i++)
    b.panel(
      f,
      center - half + (w * i) / divisions,
      (sill + spring) / 2,
      -0.075,
      0.065,
      spring - sill,
      0.073,
      frame,
      paint,
    );
  if (style === 'sash' || arc || style === 'tall')
    b.panel(f, center, arc ? spring : sill + height * 0.67, -0.075, w, 0.075, 0.075, frame, paint);
}

function envelope(b: Builder, index: number): void {
  const { room: r, form } = b,
    w = r.width,
    d = r.depth,
    h = r.height;
  const style = glazing[r.style];
  b.box(0, 0.015, 0, w, 0.03, d, 'lime', form.inside);
  b.box(0, h - 0.18, 0, w, 0.36, d, 'lime', form.inside);
  b.box(0, 0.023, d / 2 + 2.22, 3.12, 0.045, 4.5, 'lime', '#bcb5a0');
  for (const face of [b.front, b.back, ...b.sides]) {
    const half = face.length / 2,
      entry = face === b.front;
    const ranges = entry
      ? [
          [-half, -1.4],
          [1.4, half],
        ]
      : [[-half, half]];
    for (const [lo, hi] of ranges) {
      const count = entry ? (r.style === 'exchange' ? 2 : 1) : style === 'tall' ? 4 : style === 'arc' ? 3 : 2;
      for (let i = 0; i < count; i++)
        windowBay(b, face, lo + ((hi - lo) * i) / count, lo + ((hi - lo) * (i + 1)) / count, style);
      b.panel(face, (lo + hi) / 2, 0.22, 0.022, hi - lo, 0.42, 0.1, 'lime', form.trim);
    }
  }
  b.panel(b.front, 0, (h - 0.36 + 2.99) / 2, -0.15, 2.8, h - 0.36 - 2.99, 0.3, 'lime', form.wall);
  for (const s of [-1, 1]) b.panel(b.front, s * 1.46, 1.49, -0.1, 0.12, 2.98, 0.23, 'metal', ink);
  b.panel(b.front, 0, 3.045, -0.1, 2.92, 0.125, 0.23, 'metal', ink);
  // Building names belong above the canopy. Project URLs face into their room.
  const plaqueH = 0.57;
  const signY = Math.min(h - 0.48, form.level + 0.51),
    signW = Math.min(w * 0.65, 6.65);
  b.panel(b.front, 0, signY, 0.076, signW + 0.12, plaqueH + 0.11, 0.115, 'metal', form.trim);
  const frontName = new THREE.PlaneGeometry(signW, plaqueH);
  signUV(frontName, index, false);
  b.facePut(b.front, frontName, 'label', '#ffffff', 0, signY, 0.138);
  const backName = new THREE.PlaneGeometry(Math.min(w * 0.58, 5.7), 0.52);
  signUV(backName, index, true);
  // Signed on the room side of its rear wall. No collision or draft layout changes.
  const innerFace = { yaw: 0, x: 0, z: -d / 2 + 0.31, length: w };
  b.facePut(innerFace, backName, 'label', '#ffffff', 0, h - 0.52, 0.012);
}

function roof(b: Builder): void {
  const { room: r, form } = b;
  const section = roofSection(r),
    halfDepth = r.depth / 2 + form.eave,
    h = r.height;
  const polygon: [number, number][] = [
    [section[0][0], 0],
    ...section.map(([x, y]) => [x, y] as [number, number]),
    [section[section.length - 1][0], 0],
  ];
  // Extruded gable faces are drawn separately from a continuous watertight
  // metal skin. There is a real ceiling slab underneath every section.
  for (const s of [-1, 1]) {
    const coords = s === 1 ? polygon : polygon.map(([x, y]) => [-x, y] as [number, number]);
    b.put(
      new THREE.ShapeGeometry(sectionShape(coords)),
      'lime',
      form.wall,
      0,
      h,
      s * halfDepth,
      s < 0 ? Math.PI : 0,
    );
  }
  for (let i = 1; i < section.length; i++) {
    const [a, ay] = section[i - 1],
      [c, cy] = section[i],
      dx = c - a,
      dy = cy - ay;
    const len = Math.hypot(dx, dy),
      pitch = Math.atan2(dy, dx);
    const topY = h + (ay + cy) / 2;
    b.box(
      (a + c) / 2,
      topY - 0.026,
      0,
      len + 0.003,
      0.056,
      halfDepth * 2,
      dx < 0.005 && r.style === 'canvas' ? 'glass' : 'metal',
      dx < 0.005 && r.style === 'canvas' ? cool : form.roof,
      0,
      pitch,
    );
    // Razor-thin fascia maintains legibility against bright sky.
    for (const s of [-1, 1])
      b.box((a + c) / 2, topY - 0.063, s * halfDepth, len, 0.12, 0.085, 'metal', form.trim, 0, pitch);
  }
  for (const edge of [section[0], section[section.length - 1]]) {
    const [x, rise] = edge;
    b.box(x, h + rise / 2, 0, 0.075, rise, halfDepth * 2, 'metal', form.trim);
  }
  // Longitudinal seams stop at the flashing and read as folded sheet metal.
  const seamCount = r.style === 'training' ? 13 : 9;
  const left = section[0][0],
    width = -left * 2;
  for (let n = 1; n < seamCount; n++) {
    const x = left + (width * n) / seamCount;
    const i = section.findIndex(([right], idx) => idx > 0 && right >= x);
    const [a, ay] = section[i - 1],
      [c, cy] = section[i];
    if (c === a) continue;
    const y = h + ay + ((cy - ay) * (x - a)) / (c - a);
    b.box(x, y + 0.032, 0, 0.052, 0.064, halfDepth * 2 - 0.09, 'metal', form.trim);
  }
}

function porch(b: Builder): void {
  const { room: r, form: f } = b;
  const w = r.width * f.width,
    z = r.depth / 2,
    h = f.level,
    d = f.canopy;
  const outside = z + d;
  const soft = r.style === 'broadcast' || r.style === 'exchange' || r.style === 'launch';
  if (soft)
    b.horizontalRound(
      w,
      d + 0.15,
      Math.min(0.62, d * 0.41),
      0.22,
      'metal',
      f.trim,
      0,
      h - 0.11,
      z + d / 2 - 0.045,
    );
  else b.box(0, h - 0.11, z + d / 2, w, 0.22, d, 'timber', r.style === 'gallery' ? white : cedar);
  const x = w / 2 - 0.26;
  if (['retreat', 'commons', 'archive', 'training'].includes(r.style)) {
    for (const s of [-1, 1]) {
      const radius = r.style === 'archive' ? 0.2 : 0.12;
      b.put(
        new THREE.CylinderGeometry(radius, radius * 1.13, h - 0.23, 12),
        'lime',
        r.style === 'retreat' ? cedar : f.wall,
        s * x,
        (h - 0.23) / 2,
        outside - 0.21,
      );
      b.box(s * x, 0.125, outside - 0.21, radius * 3, 0.25, radius * 3, 'lime', f.trim);
    }
  } else {
    // Two tension stays anchor the cantilever above pedestrian head height.
    for (const s of [-1, 1])
      b.beam([s * x, h + 0.77, z + 0.04], [s * x, h + 0.04, outside - 0.11], 0.055, 0.055, 'metal', bronze);
  }
  if (r.style === 'retreat' || r.style === 'canvas' || r.style === 'training')
    for (let i = 0; i < 11; i++)
      b.box(((i - 5) * w) / 11, h - 0.245, z + d / 2, 0.068, 0.08, d - 0.045, 'timber', f.trim);
}

function character(b: Builder): void {
  const { room: r, form: f } = b,
    w = r.width,
    d = r.depth,
    h = r.height,
    z = d / 2;
  switch (r.style) {
    case 'canvas': {
      // A continuous timber frame with teeth that bring north light into the atelier.
      for (const s of [-1, 1])
        for (const i of [0, 1, 2, 3, 4])
          b.box(s * (w / 2 + 0.11), 2.1, ((i - 2) * d) / 4.9, 0.18, 4.12, 0.18, 'timber', cedar);
      for (const s of [-1, 1]) b.box(s * (w * 0.34), 2.67, z + 0.24, 1.67, 0.1, 0.52, 'metal', f.trim);
      break;
    }
    case 'launch': {
      for (let i = 0; i < 4; i++) {
        b.box(
          w / 2 - 0.31 - i * 0.33,
          h * 0.49,
          z + 0.23,
          0.11,
          h * 0.92,
          0.45,
          'metal',
          i === 2 ? bronze : f.trim,
        );
        b.panel(b.back, -w * 0.24 + i * 0.24, h - 1.22, 0.07, 0.105, 1.17, 0.15, 'metal', f.trim);
      }
      for (const s of [-1, 1]) {
        b.beam(
          [s * (w / 2 + 0.033), 0.49, -d * 0.37],
          [s * (w / 2 + 0.033), h - 1.23, d * 0.33],
          0.085,
          0.085,
          'metal',
          bronze,
        );
        b.panel(b.front, s * 1.64, 2.18, 0.05, 0.085, 0.39, 0.095, 'lamp', white);
      }
      break;
    }
    case 'broadcast': {
      const faceW = w * f.width,
        pz = z + f.canopy / 2 - 0.045;
      for (const [up, tone] of [
        [0.075, white],
        [0.15, f.trim],
      ] as const)
        b.horizontalRound(faceW + 0.06, f.canopy + 0.22, 0.6, 0.059, 'metal', tone, 0, f.level + up, pz);
      for (let i = -5; i <= 5; i++)
        b.box((i * faceW) / 12, f.level - 0.235, z + f.canopy - 0.15, 0.18, 0.038, 0.09, 'lamp', white);
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++)
          b.panel(
            b.front,
            side * (w * 0.44),
            3.95 + i * 0.19,
            0.08,
            1.05 - i * 0.1,
            0.07,
            0.16,
            'metal',
            bronze,
          );
      break;
    }
    case 'training': {
      for (const s of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          const a = d * (j / 3 - 0.5) + 0.31,
            c = a + (d - 0.65) / 3;
          b.beam(
            [s * (w / 2 + 0.17), j % 2 ? 3.33 : 0.44, a],
            [s * (w / 2 + 0.17), j % 2 ? 0.44 : 3.33, c],
            0.13,
            0.14,
            'timber',
            cedar,
          );
        }
        b.box(s * (w / 2 + 0.1), 3.4, 0, 0.22, 0.16, d + 0.25, 'timber', cedar);
      }
      break;
    }
    case 'commons': {
      // Repeated colonnade on the verandah, leaving the full central opening clear.
      for (const s of [-1, 1]) {
        const x = s * w * 0.255;
        b.put(
          new THREE.CylinderGeometry(0.14, 0.175, f.level - 0.21, 12),
          'lime',
          f.wall,
          x,
          (f.level - 0.21) / 2,
          z + f.canopy - 0.21,
        );
        for (const q of [w * 0.255, w * 0.441]) {
          b.box(s * q, f.level - 0.32, z + f.canopy - 0.21, 0.5, 0.16, 0.44, 'lime', white);
        }
      }
      break;
    }
    case 'retreat': {
      // A narrow sun screen casts shade over one end of the low focus pavilion.
      for (let i = 0; i < 9; i++)
        b.box(w * 0.23 + i * 0.18, 1.51, z + f.canopy - 0.22, 0.064, 2.94, 0.108, 'timber', cedar);
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          b.panel(
            b.sides[s === -1 ? 0 : 1],
            0,
            1.45 + i * 0.49,
            0.084,
            d - 0.4,
            0.052,
            0.125,
            'timber',
            f.trim,
          );
      break;
    }
    case 'gallery': {
      // Deep, asymmetrical display reveals frame views of the approved gallery.
      const q = -w * 0.296;
      for (const s of [-1, 1]) b.box(q + s * w * 0.136, 2.31, z + 0.24, 0.21, 2.94, 0.53, 'lime', white);
      for (const y of [0.85, 3.77]) b.box(q, y, z + 0.24, w * 0.291, 0.19, 0.53, 'lime', white);
      for (let i = 0; i < 5; i++)
        b.box(w * 0.25 + i * 0.32, 2.2, z + 0.19, 0.085, 2.5, 0.37, 'metal', f.trim);
      break;
    }
    case 'exchange': {
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const lift = h - 0.2 - i * 0.51;
          b.panel(
            b.front,
            s * (w * 0.422 - i * 0.2),
            lift / 2,
            0.145,
            0.13,
            lift,
            0.29,
            'metal',
            i === 1 ? bronze : f.trim,
          );
        }
      b.panel(b.back, 0, h - 0.7, 0.065, 0.21, 1.18, 0.13, 'metal', bronze);
      break;
    }
    case 'workshop': {
      for (const s of [-1, 1]) {
        for (const v of [b.front, b.back])
          for (const y of [0.67, r.height - 0.54]) {
            b.panel(v, s * (w / 2 - 0.52), y, 0.11, 0.4, 0.09, 0.12, 'metal', ink);
            b.panel(v, s * (w / 2 - 0.52), y, 0.11, 0.09, 0.4, 0.12, 'metal', ink);
          }
        b.beam(
          [s * (w * 0.43), 3.77, z + 0.065],
          [s * w * 0.49, 4.76, z + 0.065],
          0.12,
          0.12,
          'timber',
          cedar,
        );
      }
      for (let i = 0; i < 13; i++)
        b.panel(b.back, ((i - 6) * (w - 0.81)) / 13, h - 0.36, 0.08, 0.27, 0.25, 0.17, 'brick', f.wall);
      break;
    }
    case 'archive': {
      for (const s of [-1, 1]) {
        const x = s * ((w * f.width) / 2 - 0.26);
        for (const y of [0.3, f.level - 0.32])
          b.box(x, y, z + f.canopy - 0.21, 0.63, 0.16, 0.55, 'lime', white);
        for (let i = 0; i < 3; i++)
          b.box(s * (w / 2 - 0.18), 0.52 + i * 0.54, z - 0.035, 0.49, 0.34, 0.27, 'lime', f.inside);
      }
      break;
    }
  }
}

export function buildPavilion(
  city: Pick<City, 'add'>,
  room: Pavilion,
  index: number,
  materials: PavilionMaterials,
): void {
  const b = new Builder(city, room, materials);
  envelope(b, index);
  roof(b);
  porch(b);
  character(b);
}
