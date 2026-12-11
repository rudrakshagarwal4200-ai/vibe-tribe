import * as THREE from 'three';
import { houseRoof } from '../shared/map.ts';
import { RESIDENT_HOMES, HOME_FLOOR, fixtureFits, homeSolids, type HomeFixture, type HomePlan } from '../shared/resident-interiors.ts';
import { studioProposalColliders, type StudioRoom } from '../shared/vibe-studio.ts';
import type { Box, Vec3 } from '../shared/types.ts';
import { HomeModel, fixtureModel, homePalettes, ivory, linen, type HomePalette } from './home-models.ts';

type SceneRoom = Pick<StudioRoom, 'house' | 'proposal'>;
const surface = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, emissive: '#49382b', emissiveIntensity: 0.12 });
const fixtures = new Map<string, THREE.BufferGeometry>();
const timber = '#72503c', panel = '#d6c7a9', skirting = '#baac8f', paint = '#e8deca', brass = '#b99862';

// A shared, mipmapped timber texture. The stagger and continuous grain read at walking distance.
function parquet() {
  const size = 256, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const row = y >> 5, offset = [0, 48, 112, 64, 16, 96, 144, 80][row], v = y % 32;
    for (let x = 0; x < size; x++) {
      const u = (x + offset) % 128, board = Math.floor(((x + offset) % 256) / 128);
      const phase = row * 2.39 + board * 4.87;
      const glow = Math.sin(phase) * 11 + Math.sin(Math.PI * 2 * x / 256 + v * 1.7 + phase) * 3
        + Math.sin(v * 5.3 + phase + 2 * Math.sin(Math.PI * 2 * x / 256)) * 2.6;
      const joint = v === 0 || u === 0 ? -23 : v === 1 || u === 1 ? 3 : 0;
      const i = (y * size + x) * 4;
      data[i] = 166 + glow + joint; data[i + 1] = 133 + glow + joint; data[i + 2] = 100 + glow + joint; data[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4; map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.78 });
}

let floorMaterial: THREE.MeshStandardMaterial | undefined;
let shadowMaterial: THREE.MeshBasicMaterial | undefined;
const shadowPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function contactMaterial() {
  const n = 32, rgba = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const radius = Math.hypot((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1);
    const i = (y * n + x) * 4;
    rgba[i] = rgba[i + 1] = rgba[i + 2] = 255;
    rgba[i + 3] = Math.round(255 * (1 - THREE.MathUtils.smoothstep(radius, 0.36, 1)));
  }
  const map = new THREE.DataTexture(rgba, n, n); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ color: '#534638', map, transparent: true, opacity: 0.26, depthWrite: false, toneMapped: false });
}
const stamp = new THREE.Object3D();
function updateContacts(shadows: THREE.InstancedMesh, plan: HomePlan, custom: Box[]) {
  const b = plan.building, c = Math.round(Math.cos(b.rotation)), s = Math.round(Math.sin(b.rotation));
  let count = 0;
  for (const f of plan.fixtures) if (fixtureFits(f, custom)) {
    const x0 = Math.min(...f.boxes.map((v) => v.x - v.w / 2)), x1 = Math.max(...f.boxes.map((v) => v.x + v.w / 2));
    const z0 = Math.min(...f.boxes.map((v) => v.z - v.d / 2)), z1 = Math.max(...f.boxes.map((v) => v.z + v.d / 2));
    const dx = (x0 + x1) / 2 - b.x, dz = (z0 + z1) / 2 - b.z;
    stamp.position.set(dx * c - dz * s, 0.049, dx * s + dz * c);
    stamp.scale.set((s ? z1 - z0 : x1 - x0) * 1.24 + 0.16, 1, (s ? x1 - x0 : z1 - z0) * 1.24 + 0.16);
    stamp.updateMatrix(); shadows.setMatrixAt(count++, stamp.matrix);
  }
  shadows.count = count; shadows.instanceMatrix.needsUpdate = true;
}
function floorPlane(w: number, d: number) {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3.4, uv.getY(i) * d / 2);
  const mesh = new THREE.Mesh(g, floorMaterial ??= parquet());
  mesh.position.y = 0.012; mesh.receiveShadow = true;
  mesh.name = 'Oak plank floor';
  return mesh;
}

function rug(m: HomeModel, x: number, z: number, w: number, d: number, p: HomePalette) {
  const at = 0.021;
  m.box(x, at, z, w, 0.013, d, p.dark);
  m.box(x, at + 0.009, z, w - 0.16, 0.006, d - 0.16, linen);
  m.box(x, at + 0.014, z, w - 0.24, 0.004, d - 0.24, p.fabric);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) m.box(x, at + 0.018, z + s * (d / 2 - 0.30 - i * 0.065), w - 0.44, 0.004, 0.026, linen);
    for (let i = 0; i < 14; i++) m.box(x + ((i + 0.5) / 14 - 0.5) * (w - 0.18), 0.018, z + s * (d / 2 + 0.052), 0.061, 0.008, 0.103, linen);
  }
  for (let i = -2; i <= 2; i++) m.box(x + i * (w / 6.1), 0.041, z, 0.24, 0.007, 0.24, p.print, 0, Math.PI / 4);
}

function backArt(m: HomeModel, x: number, y: number, z: number, p: HomePalette) {
  // Two independent framed landscape prints hang above the headboard.
  for (const s of [-1, 1]) {
    const px = x + s * 0.48;
    m.box(px, y, z, 0.84, 0.99, 0.079, timber);
    m.box(px, y, z + 0.046, 0.76, 0.91, 0.022, ivory);
    m.box(px, y, z + 0.061, 0.60, 0.73, 0.014, p.print);
    m.cyl(px + s * 0.105, y + 0.115, z + 0.077, 0.098, 0.098, 0.014, '#dfae71', 18, Math.PI / 2);
    // The three overlapping bands are landscapes printed on the same sheet.
    m.box(px, y - 0.142, z + 0.077, 0.58, 0.13, 0.013, p.fabric);
    m.box(px - s * 0.108, y - 0.122, z + 0.086, 0.312, 0.135, 0.013, p.fabric, 0, 0, s * 0.18);
    m.box(px, y - 0.242, z + 0.092, 0.60, 0.18, 0.014, p.dark);
  }
}

/** Window, sill and drapes placed on the inside face of a side wall. */
function windowAndCurtains(m: HomeModel, side: number, wall: number, center: number, p: HomePalette) {
  const base = wall - side * 0.07;
  const face = (u: number, y: number, depth: number, w: number, h: number, t: number, color: string) =>
    m.box(base - side * depth, y, center + u, t, h, w, color);
  face(0, 1.98, 0, 3.34, 1.60, 0.078, timber);
  face(0, 1.98, 0.05, 3.15, 1.42, 0.046, '#9ebdc2');
  face(0, 1.61, 0.075, 3.13, 0.62, 0.016, '#c6cfb1');
  for (const u of [-0.79, 0, 0.79]) face(u, 1.98, 0.086, 0.045, 1.46, 0.055, ivory);
  face(0, 1.97, 0.089, 3.15, 0.052, 0.056, ivory);
  face(0, 1.165, 0.10, 3.48, 0.087, 0.27, timber);
  face(0, 2.87, 0.18, 3.9, 0.044, 0.046, brass);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const offset = s * (1.49 + (j - 2) * 0.106);
      face(offset, 1.89, 0.177 + (j % 2) * 0.035, 0.128, 1.88, 0.058, j % 2 ? p.print : linen);
    }
    face(s * 1.49, 1.50, 0.244, 0.49, 0.044, 0.024, brass);
  }
}

function architecture(plan: HomePlan, p: HomePalette) {
  const m = new HomeModel(), { building: b, side, back, lounge, bedroom } = plan;
  const w = b.w - 0.82, d = b.d - 0.82, x = w / 2, z = d / 2;
  const roof = houseRoof(b, plan.number);
  const ridge = roof.eave + roof.rise - HOME_FLOOR - 0.18;
  const edge = ridge - roof.rise * z / roof.halfDepth;
  const rise = ridge - edge, slope = Math.atan2(rise, z), upper = edge - 3.54;
  // Line the actual pitched roof: the outside roof tiles and the back of the facade do not belong inside.
  for (const s of [-1, 1]) {
    m.box(0, (ridge + edge) / 2, s * z / 2, w + 0.065, 0.08, Math.hypot(z, rise) + 0.05, '#d9c3a1', s * slope);
    for (let i = 0; i <= 6; i++) {
      const px = -x + (w / 6) * i;
      m.box(px, (ridge + edge) / 2 - 0.13, s * z / 2, 0.14, 0.18, Math.hypot(z, rise), timber, s * slope);
    }
    m.box(0, edge - 0.10, s * z, w, 0.20, 0.16, timber);
    m.box(0, 3.54 + upper / 2, s * z, w, upper, 0.032, paint);
    m.box(s * x, 3.54 + upper / 2, 0, 0.032, upper, d, paint);
    const lo = new THREE.Vector3(s * x, edge, -z), hi = new THREE.Vector3(s * x, edge, z);
    const tip = new THREE.Vector3(s * x, ridge, 0);
    m.triangle(s > 0 ? lo : hi, s > 0 ? hi : lo, tip, paint);
  }
  m.box(0, ridge - 0.15, 0, w, 0.23, 0.19, timber);
  // Clerestory windows break up the loft walls while leaving room to build under the open roof.
  for (const s of [-1, 1]) for (const center of [-w * 0.31, 0, w * 0.31]) {
    const wz = s * (z - 0.052), wy = 4.54, ww = Math.min(3.25, w * 0.14);
    m.box(center, wy, wz, ww, 1.15, 0.077, timber);
    m.box(center, wy, wz - s * 0.048, ww - 0.12, 1.04, 0.025, '#a8c0bf');
    m.box(center, wy - 0.26, wz - s * 0.063, ww - 0.13, 0.49, 0.018, '#c7d0b9');
    for (const split of [-1, 0, 1]) m.box(center + split * ww / 4, wy, wz - s * 0.08, 0.041, 1.07, 0.049, ivory);
    m.box(center, wy, wz - s * 0.08, ww - 0.1, 0.041, 0.049, ivory);
    m.box(center, wy - 0.61, wz - s * 0.08, ww + 0.16, 0.08, 0.18, timber);
  }
  // The center remains open up to the existing pitched roof. A picture rail and timber cornice
  // give the ground floor a human scale without putting a ceiling through someone's custom loft.
  for (const s of [-1, 1]) {
    m.box(s * x, 1.77, 0, 0.028, 3.54, d, paint);
    m.box(s * x, 0.45, 0, 0.047, 0.90, d, panel);
    for (const [y, h, thick, color] of [[0.09, 0.18, 0.093, skirting], [0.92, 0.078, 0.091, skirting], [3.51, 0.10, 0.14, timber]] as const)
      m.box(s * x - s * 0.014, y, 0, thick, h, d, color);
    const count = Math.ceil(d / 1.28);
    for (let j = 0; j < count; j++) m.box(s * (x - 0.033), 0.48, -z + (j + 0.5) * d / count, 0.036, 0.70, 0.049, skirting);
    windowAndCurtains(m, s, s * x, -0.71, p);
  }
  const frontWidth = (w - 1.68) / 2;
  for (const [cx, cz, width] of [[0, -z, w], [-(frontWidth + 1.68) / 2, z, frontWidth], [(frontWidth + 1.68) / 2, z, frontWidth]]) {
    const dir = Math.sign(cz);
    m.box(cx, 1.77, cz, width, 3.54, 0.029, paint);
    m.box(cx, 0.45, cz, width, 0.90, 0.05, panel);
    for (const [y, h, thick] of [[0.09, 0.18, 0.093], [0.92, 0.076, 0.092], [3.51, 0.1, 0.14]])
      m.box(cx, y, cz - dir * 0.016, width, h, thick, y > 3 ? timber : skirting);
    const count = Math.ceil(width / 1.28);
    for (let j = 0; j < count; j++) m.box(cx - width / 2 + (j + 0.5) * width / count, 0.48, cz - dir * 0.036, 0.048, 0.69, 0.038, skirting);
  }
  m.box(0, 3.13, z, 1.68, 0.79, 0.029, paint);
  // Architrave runs only beside and above the navigable doorway.
  for (const s of [-1, 1]) m.box(s * 0.903, 1.39, z - 0.043, 0.13, 2.78, 0.07, timber);
  m.box(0, 2.78, z - 0.043, 1.94, 0.13, 0.07, timber);
  // A coat rail and the hallway runner mark the threshold when the front door swings open.
  const coatX = side * 2.28;
  m.box(coatX, 1.78, z - 0.084, 1.22, 0.13, 0.072, timber);
  for (let i = -1; i <= 1; i++) {
    m.cyl(coatX + i * 0.35, 1.79, z - 0.15, 0.035, 0.035, 0.094, brass, 8, Math.PI / 2);
    if (i) {
      m.soft(coatX + i * 0.35, 1.44, z - 0.16, 0.22, 0.62, 0.071, i > 0 ? p.fabric : p.pop, 0, 0, i * 0.05);
      m.box(coatX + i * 0.35, 1.22, z - 0.204, 0.18, 0.032, 0.035, linen);
    }
  }
  backArt(m, bedroom, 1.95, back + 0.037, p);
  backArt(m, 0, 1.98, back + 0.037, p);
  rug(m, 0, z - 2.25, 1.48, 3.45, p);
  rug(m, lounge + side * 0.26, plan.loungeZ + 0.74, 4.94, 3.37, p);
  rug(m, bedroom, back + 2.30, 3.28, 2.19, p);
  // The dining pendant has a real suspension rail anchored at the rear wall.
  const dz = back + 3.61;
  m.box(lounge, 3.11, (back + dz) / 2, 0.071, 0.09, dz - back, timber);
  m.cyl(lounge, 2.80, dz, 0.014, 0.014, 0.57, inkColor);
  m.cyl(lounge, 2.37, dz, 0.11, 0.32, 0.26, brass, 16);
  m.cyl(lounge, 2.243, dz, 0.309, 0.309, 0.026, '#f6e2aa', 16);
  return m.finish();
}
const inkColor = '#3e4745';

function geometryFor(kind: HomeFixture, theme: number) {
  const key = kind + ':' + theme;
  let g = fixtures.get(key);
  if (!g) { g = fixtureModel(kind, homePalettes[theme]); fixtures.set(key, g); }
  return g;
}
function fixtureMesh(plan: HomePlan, index: number) {
  const item = plan.fixtures[index], theme = (plan.number - 1) % homePalettes.length;
  const mesh = new THREE.Mesh(geometryFor(item.kind, theme), surface);
  mesh.name = item.kind;
  mesh.position.set(item.x, 0, item.z);
  mesh.rotation.y = item.yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export class ResidentHomeScene {
  readonly colliders: Box[] = [];
  private readonly homes = RESIDENT_HOMES.map((plan) => ({
    plan, root: new THREE.Group(), meshes: [] as THREE.Mesh[],
    contacts: undefined as THREE.InstancedMesh | undefined,
    nearX: (Math.abs(Math.sin(plan.building.rotation)) > 0.5 ? plan.building.d : plan.building.w) / 2 + 9,
    nearZ: (Math.abs(Math.sin(plan.building.rotation)) > 0.5 ? plan.building.w : plan.building.d) / 2 + 9,
    publicBoxes: [] as Box[], visibleBoxes: [] as Box[],
  }));
  private preview?: SceneRoom;
  constructor(scene: THREE.Scene) {
    for (const home of this.homes) {
      const { building: b } = home.plan;
      home.root.name = 'Resident interior: ' + b.id;
      home.root.position.set(b.x, HOME_FLOOR, b.z);
      home.root.rotation.y = b.rotation;
      home.root.visible = false;
      scene.add(home.root);
    }
    this.setPublished([]);
    // Fill the reusable model cache in spare browser time (usually while the player is signing in).
    // Never turn arriving by bicycle into a synchronous build of all three furnishing sets.
    if (typeof requestIdleCallback === 'function') {
      const kinds = [...new Set(RESIDENT_HOMES[0].fixtures.map((f) => f.kind))];
      let i = 0;
      const warm = (idle: IdleDeadline) => {
        do {
          geometryFor(kinds[i % kinds.length], Math.floor(i / kinds.length)); i++;
        } while (i < kinds.length * homePalettes.length && idle.timeRemaining() > 4);
        if (i < kinds.length * homePalettes.length) requestIdleCallback(warm);
      };
      requestIdleCallback(warm);
    }
  }
  setPublished(rooms: readonly SceneRoom[]) {
    this.colliders.length = 0;
    for (const home of this.homes) {
      const id = home.plan.building.id, room = rooms.find((r) => r.house === id);
      home.publicBoxes = room ? studioProposalColliders(id, room.proposal) : [];
      this.colliders.push(...homeSolids(home.plan, home.publicBoxes));
    }
    this.refreshVisibility();
  }
  setPreview(room?: SceneRoom) {
    this.preview = room;
    this.refreshVisibility();
  }
  private refreshVisibility() {
    for (const home of this.homes) {
      const id = home.plan.building.id;
      home.visibleBoxes = this.preview?.house === id ? studioProposalColliders(id, this.preview.proposal) : home.publicBoxes;
      home.meshes.forEach((mesh, index) => { mesh.visible = fixtureFits(home.plan.fixtures[index], home.visibleBoxes); });
      if (home.contacts) updateContacts(home.contacts, home.plan, home.visibleBoxes);
    }
  }
  update(focus: Vec3) {
    for (const home of this.homes) {
      const { plan, root } = home, { building: b } = plan;
      // Only nearby interiors can be seen through a doorway. Use the rendered camera, including draft tours.
      root.visible = Math.abs(focus.x - b.x) < home.nearX &&
        Math.abs(focus.z - b.z) < home.nearZ && focus.y < 19;
      if (!root.visible || home.meshes.length) continue;
      root.add(floorPlane(b.w - 0.814, b.d - 0.814));
      const trim = new THREE.Mesh(architecture(plan, homePalettes[(plan.number - 1) % homePalettes.length]), surface);
      trim.receiveShadow = true; trim.name = 'Wall panelling, rugs, windows, curtains and artwork';
      root.add(trim);
      // One soft contact pass anchors the furniture even when mobile performance settings disable real-time shadows.
      const shadows = new THREE.InstancedMesh(shadowPlane, shadowMaterial ??= contactMaterial(), plan.fixtures.length);
      shadows.frustumCulled = false; shadows.renderOrder = 1; shadows.name = 'Furniture contact shadows';
      updateContacts(shadows, plan, home.visibleBoxes); home.contacts = shadows; root.add(shadows);
      for (let i = 0; i < plan.fixtures.length; i++) {
        const mesh = fixtureMesh(plan, i);
        mesh.visible = fixtureFits(plan.fixtures[i], home.visibleBoxes);
        root.add(mesh); home.meshes.push(mesh);
      }
    }
  }
}
