import { CoastalBillboards } from './billboard-scene.ts';
import { addCoastalWorld, applyCoastalMaterials, type CoastalWater } from './coastal-world.ts';
import * as THREE from 'three';
import { PatrolDrones, addParkedCar, addTownWasteBin } from './district-props.ts';
import { addHouseExterior, addHouseMaterials, grassTexture } from './exteriors.ts';
import { HouseBeacons } from './house-beacons.ts';
import { ResidentHomeScene } from './resident-interiors.ts';
import { RESIDENT_HOMES } from '../shared/resident-interiors.ts';
import { addPublicInterior, addPublicSpaces } from './public-spaces.ts';
import { addSkyDistrict, DECK_SEGMENTS, turfTile } from './sky-district.ts';
import { addIslandVenues } from './island-venues.ts';
import { addRoadsideScenery } from './roadside-scene.ts';
import { DistrictEvents } from './district-events.ts';
import { DistrictLamps, districtLampStrength } from './district-lamps.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  VIBE_BLOCKS,
  BUILDINGS,
  DISTRICT_PARKED_CARS,
  DISTRICT_TREE_LAMP,
  DISTRICT_TREES,
  FLOOR_HEIGHT,
  FOUNTAIN,
  HOUSES,
  LOOP_ROAD_WIDTH,
  UNION_SQUARE_PLANTERS,
  VIBE_MAINFRAMES,
  VIBE_ROOMS,
  buildingDisplayName,
  houseFor,
  toWorld,
  type Building,
} from '../shared/map.ts';
import { MAINLAND, TOWN_WASTE } from '../shared/sky-district.ts';
import type { Door, Vec3 } from '../shared/types.ts';
import { cloudLattice, DistrictDiffuse } from './district-shading.ts';
import { DistrictDoors } from './district-doors.ts';
import { DistrictSigns, paintLabel } from './district-signs.ts';

let seed = 731;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
export const palette = {
  brick: '#886955',
  plaster: '#b6b09c',
  stone: '#9a9b91',
  industrial: '#787974',
  concrete: '#9a9a8c',
  asphalt: '#424a4c',
  pavement: '#92938a',
  metal: '#434b4d',
  wood: '#7d684c',
  floor: '#8d8777',
  glass: '#33474b',
  trim: '#c4c1ad',
};
const daylightStops = [
  {
    sky: new THREE.Color('#719bd0'), horizon: new THREE.Color('#f6bc8d'), cloud: new THREE.Color('#ded3d9'),
    hemisphere: new THREE.Color('#e8efff'), ground: new THREE.Color('#af946c'), light: new THREE.Color('#ffbd83'),
    ambient: 1.72, sun: 2.05, glow: 0.22,
  },
  {
    sky: new THREE.Color('#388ccc'), horizon: new THREE.Color('#b9e8e1'), cloud: new THREE.Color('#f3f7ed'),
    hemisphere: new THREE.Color('#e4f3ff'), ground: new THREE.Color('#aaa37e'), light: new THREE.Color('#fff2cf'),
    ambient: 2.28, sun: 2.65, glow: 0.14,
  },
  {
    sky: new THREE.Color('#725ab0'), horizon: new THREE.Color('#ffaf88'), cloud: new THREE.Color('#c99aab'),
    hemisphere: new THREE.Color('#c4c8ed'), ground: new THREE.Color('#a97763'), light: new THREE.Color('#ffad82'),
    ambient: 1.66, sun: 1.88, glow: 0.27,
  },
  {
    sky: new THREE.Color('#101b37'), horizon: new THREE.Color('#394a68'), cloud: new THREE.Color('#28374f'),
    hemisphere: new THREE.Color('#a0b8e2'), ground: new THREE.Color('#686674'), light: new THREE.Color('#a9c6ff'),
    ambient: 0.98, sun: 0.57, glow: 0.08,
  },
] as const;

type LocalBox = (x: number, y: number, z: number, w: number, h: number, d: number, material: string) => void;
type LocalSign = (text: string, x: number, y: number, z: number, w: number, h: number, bg: string, font?: string) => void;

export function labelTexture(
  text: string,
  background: string,
  foreground = '#e3dfcf',
  width = 1024,
  height = 160,
  font = 'bold 72px Georgia',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  paintLabel(ctx, text, background, foreground, width, height, font);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function windowTexture(warm = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, warm ? '#b49e70' : '#81999f');
  sky.addColorStop(0.48, warm ? '#786e51' : '#506c75');
  sky.addColorStop(1, warm ? '#454b42' : '#263e49');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 128, 256);
  // Reflected rooflines and soft curtain edges break up opaque glazing without extra geometry.
  for (let i = 0; i < 8; i++) {
    const height = 35 + ((i * 43 + 17) % 83);
    ctx.fillStyle = i % 2 ? '#263c4660' : '#c0ccbb18';
    ctx.fillRect(i * 18 - 5, 256 - height, 15, height);
  }
  ctx.fillStyle = warm ? '#e2cd9c50' : '#b1c0b426';
  ctx.fillRect(5, 3, 19, 250);
  ctx.fillRect(108, 3, 14, 250);
  const reflection = ctx.createLinearGradient(0, 0, 128, 190);
  reflection.addColorStop(0, '#eef5e73d');
  reflection.addColorStop(0.45, '#eef5e709');
  reflection.addColorStop(0.5, '#eef5e72b');
  reflection.addColorStop(1, '#eef5e700');
  ctx.fillStyle = reflection;
  ctx.fillRect(0, 0, 128, 256);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function foliageTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // One original cutout cluster shared by every leaf card; no downloaded foliage assets.
  for (let i = 0; i < 42; i++) {
    const angle = i * 2.39996;
    const radius = Math.sqrt(i / 42) * 99;
    const x = 128 + Math.cos(angle) * radius,
      y = 128 + Math.sin(angle) * radius;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + 0.5);
    ctx.fillStyle = ['#91a366', '#a7b879', '#6f894f', '#c0c789'][i % 4];
    ctx.beginPath();
    ctx.ellipse(0, 0, 10 + (i % 5), 5 + (i % 3), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d5d5a050';
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function surfaceTexture(kind: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  if (kind === 'brick' || kind === 'industrial') {
    ctx.fillStyle = kind === 'brick' ? '#4d4b42' : '#55594f';
    ctx.fillRect(0, 0, 256, 256);
    const brickValues = Array.from({ length: 54 }, () => rand());
    for (let row = 0; row < 8; row++)
      for (let col = -1; col < 4; col++) {
        const light = 32 + brickValues[row * 6 + ((col + 1) % 4)] * 12;
        ctx.fillStyle = `hsl(${kind === 'brick' ? 22 : 32},${kind === 'brick' ? 18 : 6}%,${light}%)`;
        // Four bricks by eight courses tile exactly, with alternating half-brick bonds.
        // Shared edge-brick shades wrap; the precomputed values preserve city randomness.
        const x = col * 64 + (row % 2) * 32 + 1,
          y = row * 32 + 1;
        ctx.fillRect(x, y, 62, 30);
        ctx.fillStyle = '#dbbca32b';
        ctx.fillRect(x, y, 62, 1);
        ctx.fillRect(x, y, 1, 30);
        ctx.fillStyle = '#292b2630';
        ctx.fillRect(x, y + 29, 62, 1);
      }
  }
  if (kind === 'pavement') {
    // Half-metre paving slabs: restrained variation and worn bevels, without
    // consuming random values used to lay out the rest of the city.
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        const x = col * 64,
          y = row * 64;
        ctx.fillStyle = `hsl(65,4%,${55 + ((row * 7 + col * 11) % 7)}%)`;
        ctx.fillRect(x + 1, y + 1, 62, 62);
        ctx.strokeStyle = '#c3c2ad75';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 62);
        ctx.lineTo(x + 2, y + 2);
        ctx.lineTo(x + 62, y + 2);
        ctx.stroke();
        ctx.strokeStyle = '#565f5360';
        ctx.beginPath();
        ctx.moveTo(x + 62, y + 2);
        ctx.lineTo(x + 62, y + 62);
        ctx.lineTo(x + 2, y + 62);
        ctx.stroke();
      }
    for (let grain = 0; grain < 1800; grain++) {
      ctx.fillStyle = grain % 3 ? '#ded9bf30' : '#414b3f30';
      ctx.fillRect((grain * 73) % 256, (grain * 47 + Math.floor(grain / 7) * 13) % 256, 1, 1);
    }
  }
  if (kind === 'pavement' || kind === 'floor') {
    ctx.strokeStyle = '#636960';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }
  if (kind === 'wood') {
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = `rgba(30,20,7,${rand() * 0.14})`;
      ctx.fillRect(0, rand() * 256, 256, rand() * 4 + 1);
    }
  }
  if (kind === 'wood') {
    // Fine, continuous grain uses deterministic waves without changing the city random sequence.
    for (let line = 0; line < 75; line++) {
      ctx.strokeStyle = line % 4 === 0 ? 'rgba(202,173,119,0.22)' : 'rgba(45,29,16,0.19)';
      ctx.lineWidth = line % 3 === 0 ? 0.8 : 0.45;
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 4) {
        const y = line * 3.5 + Math.sin((x * Math.PI) / 128 + line * 0.7) * 1.7;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (const [x, y] of [
      [73, 81],
      [192, 189],
    ]) {
      for (let ring = 1; ring <= 5; ring++) {
        ctx.strokeStyle = `rgba(46,28,12,${0.2 - ring * 0.025})`;
        ctx.beginPath();
        ctx.ellipse(x, y, ring * 6, ring * 1.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  const pixels = ctx.getImageData(0, 0, 256, 256);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (rand() - 0.5) * (kind === 'asphalt' ? 35 : 20);
    pixels.data[i] += noise;
    pixels.data[i + 1] += noise;
    pixels.data[i + 2] += noise;
  }
  ctx.putImageData(pixels, 0, 0);
  if (kind === 'asphalt') {
    // Fine aggregate remains in the repeating texture; broad wear belongs to the ground.
    for (let grain = 0; grain < 2600; grain++) {
      const x = (grain * 73) % 256;
      const y = (grain * 47 + Math.floor(grain / 7) * 13) % 256;
      ctx.fillStyle = ['#a9aaa13b', '#151e2350', '#71797040'][grain % 3];
      ctx.fillRect(x, y, grain % 5 === 0 ? 2 : 1, 1);
    }
  }
  for (let i = 0; i < 24; i++) {
    const opacity = rand() * 0.06;
    const x = rand() * 256,
      y = rand() * 256,
      width = rand() * 50,
      height = rand() * 100;
    if (kind === 'plaster') {
      // Soft, wrapped mottling avoids rectangular stains and seams at tile edges.
      // Consume the same random values so scenery placement remains stable.
      const radius = 18 + (width + height) * 0.3;
      for (const dx of [-256, 0, 256])
        for (const dy of [-256, 0, 256]) {
          const wash = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
          wash.addColorStop(0, `rgba(66,61,43,${opacity * 0.45})`);
          wash.addColorStop(1, 'rgba(66,61,43,0)');
          ctx.fillStyle = wash;
          ctx.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
        }
    } else {
      ctx.fillStyle = `rgba(26,33,23,${opacity})`;
      ctx.fillRect(x, y, width, height);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function roadPaintTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  // An independent seed keeps paint wear from changing city placement.
  let paintSeed = 4421;
  const random = () => {
    paintSeed = (paintSeed * 1664525 + 1013904223) >>> 0;
    return paintSeed / 4294967296;
  };
  // Chips expose the real road underneath; the shared cutout needs no blending.
  for (let chip = 0; chip < 500; chip++)
    ctx.clearRect(random() * 256, random() * 256, 0.5 + random() * 2, 0.5 + random() * 2);
  for (let edge = 0; edge < 256; edge++) {
    ctx.clearRect(edge, 0, 1, random() * 2);
    ctx.clearRect(edge, 256 - random() * 2, 1, 2);
    ctx.clearRect(0, edge, random() * 2, 1);
    ctx.clearRect(256 - random() * 2, edge, 2, 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function soilTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#514b38';
  ctx.fillRect(0, 0, 256, 256);
  let soilSeed = 1907;
  const random = () => {
    soilSeed = (soilSeed * 1664525 + 1013904223) >>> 0;
    return soilSeed / 4294967296;
  };
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = ['#292c23', '#75674b', '#3b3b2b', '#8a7857'][i % 4];
    const size = 1 + random() * 3;
    ctx.fillRect(random() * 256, random() * 256, size, size * 0.55);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
function barkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#665b45';
  ctx.fillRect(0, 0, 256, 256);
  // Periodic ridges wrap around the trunk without consuming the city's random sequence.
  for (let ridge = -1; ridge < 33; ridge++) {
    for (const [offset, width, color] of [
      [0, 2, '#554d3d'],
      [2.5, 1, '#776c55'],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash([14 + (ridge % 4) * 3, 5 + (ridge % 3) * 2]);
      ctx.lineDashOffset = ridge * 7;
      ctx.beginPath();
      for (let y = 0; y <= 256; y += 4) {
        const x = ridge * 8 + offset + Math.sin((y * Math.PI) / 128 + ridge * 1.7) * 2;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  for (let fleck = 0; fleck < 380; fleck++) {
    const x = (fleck * 73) % 256,
      y = (fleck * 47 + Math.floor(fleck / 7) * 13) % 256;
    ctx.fillStyle = fleck % 3 ? '#867b6155' : '#292e2555';
    ctx.fillRect(x, y, 1 + (fleck % 3), 2 + (fleck % 7));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
function surfaceMaterial(options: THREE.MeshStandardMaterialParameters, allowDiffuse = true) {
  const material = new THREE.MeshStandardMaterial(options);
  if (allowDiffuse) material.userData.cityMatte = true;
  return material;
}

function canUseDiffuse(mat: THREE.Material): mat is THREE.MeshStandardMaterial {
  return mat instanceof THREE.MeshStandardMaterial && mat.type === 'MeshStandardMaterial' &&
    mat.userData.cityMatte === true && mat.roughness >= 0.85 && mat.metalness === 0 &&
    !mat.transparent && mat.opacity === 1 && !mat.alphaTest && !mat.alphaMap &&
    !mat.emissive.getHex() && !mat.emissiveMap && !mat.normalMap && !mat.bumpMap &&
    !mat.displacementMap && !mat.roughnessMap && !mat.metalnessMap && !mat.envMap &&
    !mat.lightMap && !mat.aoMap && mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
}

interface MatteBatch {
  full: THREE.MeshStandardMaterial;
  diffuse?: THREE.MeshLambertMaterial;
  meshes: THREE.Mesh[];
}

function applyMatteQuality(batch: MatteBatch, high: boolean) {
  const full = batch.full;
  if (!high && !batch.diffuse) {
    const low = new THREE.MeshLambertMaterial({
      color: full.color, map: full.map, flatShading: full.flatShading, fog: full.fog,
    });
    // Preserve common draw state, including vertex colors, sidedness, depth and tone mapping.
    THREE.Material.prototype.copy.call(low, full);
    batch.diffuse = low;
  }
  for (const mesh of batch.meshes) mesh.material = high ? full : batch.diffuse!;
}

function staticGeometryChunks(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry[][] {
  const triangles = (g: THREE.BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;
  if (geometries.length < 2 || geometries.reduce((sum, g) => sum + triangles(g), 0) < 8_000)
    return [geometries];

  // Keep small batches in one draw. For heavy materials, separate dense areas so a
  // camera on one street or deck need not submit distant buildings and trees.
  const cells = new Map<string, { pieces: THREE.BufferGeometry[]; triangles: number }>();
  const center = new THREE.Vector3();
  for (const geometry of geometries) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    geometry.boundingBox!.getCenter(center);
    const key = [Math.round(center.x / 96), Math.round(center.y / 64), Math.round(center.z / 96)].join(',');
    let cell = cells.get(key);
    if (!cell) {
      cell = { pieces: [], triangles: 0 };
      cells.set(key, cell);
    }
    cell.pieces.push(geometry);
    cell.triangles += triangles(geometry);
  }
  // A scattered handful of props does not warrant an extra draw in each cell.
  const chunks: THREE.BufferGeometry[][] = [], remainder: THREE.BufferGeometry[] = [];
  for (const cell of cells.values()) {
    if (cell.triangles >= 2_000) chunks.push(cell.pieces);
    else for (const piece of cell.pieces) remainder.push(piece);
  }
  if (remainder.length) chunks.push(remainder);
  return chunks;
}

export class City {
  readonly homes: ResidentHomeScene;
  scene: THREE.Scene;
  materials = new Map<string, THREE.MeshStandardMaterial>();
  batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private painted?: THREE.MeshStandardMaterial;
  private readonly daylightSurfaces = new DistrictDiffuse();
  private readonly districtSigns = new DistrictSigns();
  private readonly districtDoors: DistrictDoors;
  water!: THREE.Mesh;
  fountainDrops!: THREE.Points;
  fountainRipples!: THREE.InstancedMesh;
  private rippleTransform = new THREE.Object3D();
  sun: THREE.DirectionalLight;
  private readonly sunOffset = new THREE.Vector3();
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly drones: PatrolDrones;
  private lampStrength = 0.14;
  private skyMaterial!: THREE.ShaderMaterial;
  private skyDome!: THREE.Mesh;
  readonly billboards: CoastalBillboards;
  private readonly coastalWater: CoastalWater;
  private readonly lowClouds: THREE.SpriteMaterial;
  private highDetail = true;
  private vertexLighting = false;
  private matteBatches?: MatteBatch[];
  private readonly beacons: HouseBeacons;
  readonly events: DistrictEvents;
  readonly lamps: DistrictLamps;
  private interiorLights: THREE.SpotLight[] = [];
  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    this.lamps = new DistrictLamps(scene);
    this.homes = new ResidentHomeScene(scene);
    const environment = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(environment, 0.03).texture;
    scene.environmentIntensity = 0.3;
    environment.dispose();
    pmrem.dispose();
    scene.background = new THREE.Color('#acb8b5');
    scene.fog = new THREE.FogExp2('#acb8b5', 0.0036);
    this.hemisphere = new THREE.HemisphereLight('#e0ecff', '#a79570', 2.55);
    scene.add(this.hemisphere);
    this.sun = new THREE.DirectionalLight('#ffe1b0', 3.15);
    this.sun.position.set(-32, 52, 28);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 160 });
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.025;
    scene.add(this.sun, this.sun.target);
    for (const [key, color] of Object.entries(palette))
      this.materials.set(
        key,
        surfaceMaterial({
          color: '#ffffff',
          map: key === 'glass' ? windowTexture() : surfaceTexture(key, color),
          roughness: key === 'metal' || key === 'glass' ? 0.55 : 0.93,
          metalness: key === 'metal' ? 0.4 : 0,
        }, key !== 'metal' && key !== 'glass'),
      );
    this.materials.get('glass')!.color.set('#ffffff');
    this.materials.get('glass')!.emissive.set('#597881');
    this.materials.get('glass')!.emissiveIntensity = 0.13;
    this.materials.set(
      'window-warm',
      new THREE.MeshStandardMaterial({
        map: windowTexture(true),
        roughness: 0.35,
        metalness: 0.15,
        emissive: '#957747',
        emissiveIntensity: 0.18,
      }),
    );
    const paint = roadPaintTexture();
    for (const [key, color] of [
      ['road-line', '#b7ad88'],
      ['crossing', '#b8b6a1'],
    ])
      this.materials.set(
        key,
        new THREE.MeshStandardMaterial({
          map: paint,
          color,
          roughness: 0.96,
          alphaTest: 0.5,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      );
    this.materials.set('soil', surfaceMaterial({ map: soilTexture(), roughness: 1 }));
    this.materials.set('grass-field', surfaceMaterial({
      map: grassTexture(), roughness: 1, vertexColors: true,
    }));
    this.materials.set(
      'ground-cover',
      surfaceMaterial({ color: '#819b4f', roughness: 1, side: THREE.DoubleSide }),
    );
    const bark = barkTexture();
    this.materials.set(
      'bark',
      new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 0.008, roughness: 1 }),
    );
    const leaves = foliageTexture();
    for (const [key, color] of [
      ['foliage-light', '#bad699'],
      ['foliage-dark', '#80ac73'],
    ])
      this.materials.set(
        key,
        new THREE.MeshStandardMaterial({
          map: leaves,
          color,
          alphaTest: 0.45,
          side: THREE.DoubleSide,
          roughness: 1,
        }),
      );
    this.materials.get('glass')!.roughness = 0.22;
    this.materials.get('glass')!.metalness = 0.55;
    addHouseMaterials(this);
    applyCoastalMaterials(this);
    this.ground();
    this.lowClouds = addSkyDistrict(this);
    for (const b of VIBE_BLOCKS) {
      if (['fountain', 'planter', 'collision'].includes(b.material)) continue;
      if (b.material === 'bars') {
        for (let x = b.x - b.w / 2; x <= b.x + b.w / 2; x += 0.18)
          this.box(x, b.y, b.z, 0.04, b.h, b.d, 'metal');
        this.box(b.x, 2.4, b.z, b.w, 0.06, b.d, 'metal');
      } else this.box(b.x, b.y, b.z, b.w, b.h, b.d, b.material);
    }
    for (const building of BUILDINGS) this.building(building);
    for (const room of VIBE_ROOMS) {
      const b = room.box;
      this.box(
        b.x,
        b.y - 1.61,
        b.z,
        b.w,
        0.01,
        b.d,
        room.name === 'Bathroom' ? '#8d9b91' : room.name === 'Bedroom' ? 'wood' : 'floor',
      );
    }
    this.street();
    this.beacons = new HouseBeacons(scene);
    this.districtDoors = new DistrictDoors(scene, this.material('glass'), this.material('#b3aa84'));
    this.districtPlanting();
    this.roomMainframes();
    this.fountain();
    this.clockTowerAndSky();
    this.coastalWater = addCoastalWorld(this);
    this.billboards = new CoastalBillboards(this);
    addPublicSpaces(this);
    addIslandVenues(this);
    addRoadsideScenery(this);
    this.events = new DistrictEvents(this);
    this.drones = new PatrolDrones(scene);
    this.setDaylight(0.25);
    this.flush();
  }
  material(key: string): THREE.MeshStandardMaterial {
    let m = this.materials.get(key);
    if (!m) {
      m = surfaceMaterial({ color: key, roughness: 0.85 }, key.startsWith('#'));
      if (/^#[0-9a-f]{6}$/i.test(key)) m.userData.staticPaint = key;
      this.materials.set(key, m);
    }
    return m;
  }
  add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: THREE.Vector3,
    rotation = new THREE.Euler(),
  ): void {
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        position,
        new THREE.Quaternion().setFromEuler(rotation),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    if (material.userData.staticPaint && this.materials.get(material.userData.staticPaint) === material &&
        canUseDiffuse(material) && !material.map && !material.vertexColors && !material.flatShading &&
        material.side === THREE.FrontSide && material.depthWrite && material.toneMapped && material.fog &&
        !material.polygonOffset && !geometry.hasAttribute('color')) {
      // Bake solid finishes with identical light response into vertex colors.
      const rgb = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < rgb.length; i += 3) material.color.toArray(rgb, i);
      geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      material = this.painted ??= surfaceMaterial({ vertexColors: true, roughness: 0.85 });
    }
    const x = position.x, z = position.z;
    const zone = position.y > 52 ? 'upper' : Math.abs(x) > 131 ? (x > 0 ? 'east' : 'west') :
      Math.abs(z) > 131 ? (z > 0 ? 'south' : 'north') : material === this.painted ?
      `city:${Math.floor((x + 32)/64)}:${Math.floor((z + 32)/64)}` : 'city';
    geometry.userData.districtZone = zone;
    let batch = this.batches.get(material);
    if (!batch) this.batches.set(material, batch = []);
    batch.push(geometry);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: string,
    rotation = 0,
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    for (let face = 0; face < 6 && material !== 'glass' && material !== 'window-warm'; face++) {
      const a = face < 2 ? d : w,
        b = face < 2 || face >= 4 ? h : d;
      for (let i = 0; i < 4; i++) {
        const n = face * 4 + i;
        uv.setXY(n, (uv.getX(n) * a) / 2, (uv.getY(n) * b) / 2);
      }
    }
    this.add(geo, this.material(material), new THREE.Vector3(x, y, z), new THREE.Euler(0, rotation, 0));
  }
  cylinder(
    x: number,
    y: number,
    z: number,
    r1: number,
    r2: number,
    h: number,
    material: string,
    segments = 12,
  ): void {
    this.add(
      new THREE.CylinderGeometry(r1, r2, h, segments),
      this.material(material),
      new THREE.Vector3(x, y, z),
    );
  }
  flush(): void {
    for (const [material, parts] of this.batches) {
      const matte: MatteBatch | undefined = canUseDiffuse(material) ? { full: material, meshes: [] } : undefined;
      const groups = new Map<string, THREE.BufferGeometry[]>();
      for (const geo of parts) {
        // Vertex-painted buildings and foliage keep their authored colors and index buffers.
        // Finishes with different vertex layouts cannot be merged by Three.js.
        const layout = Object.entries(geo.attributes).sort(([a], [b]) => a.localeCompare(b))
          .map(([name, attr]) => [name, attr.itemSize, attr.normalized, attr.array.constructor.name].join(':')).join(',');
        const indexedColor = !!geo.index && geo.hasAttribute('color');
        const key = [geo.userData.districtZone, layout, indexedColor].join('/');
        const group = groups.get(key);
        if (group) group.push(geo); else groups.set(key, [geo]);
      }
      for (const group of groups.values()) {
        for (const chunk of material.transparent ? [group] : staticGeometryChunks(group)) {
          const source = chunk.map(g => g.index && !g.hasAttribute('color') ? g.toNonIndexed() : g);
          const geometry = mergeGeometries(source);
          geometry.computeBoundingSphere();
          const mesh = new THREE.Mesh(geometry, material);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.userData.staticCity = true;
          mesh.matrixAutoUpdate = false;
          this.scene.add(mesh);
          if (matte) {
            matte.meshes.push(mesh);
            this.daylightSurfaces?.register(mesh, material);
          }
          for (const part of new Set([...chunk, ...source])) part.dispose();
        }
      }
      if (matte) {
        (this.matteBatches ??= []).push(matte);
        if (this.highDetail === false && !this.vertexLighting) applyMatteQuality(matte, false);
      }
    }
    this.batches.clear();
    if (this.vertexLighting) this.daylightSurfaces?.setDetailed(false);
    this.districtSigns?.flush(this.scene);
  }
  sign(
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    bg: string,
    rotation = 0,
    font?: string,
    unlit = false,
  ): THREE.Object3D {
    return this.districtSigns.add(text, x, y, z, w, h, bg, rotation, font ?? 'bold 70px Georgia', unlit);
  }
  roadMark(x: number, z: number, w: number, d: number, material: string): void {
    const geometry = new THREE.PlaneGeometry(w, d);
    geometry.rotateX(-Math.PI / 2);
    this.add(geometry, this.material(material), new THREE.Vector3(x, -0.004, z));
  }
  ground(): void {
    const size = MAINLAND.radius * 2;
    const road = new THREE.CircleGeometry(MAINLAND.radius, DECK_SEGMENTS);
    road.rotateX(-Math.PI / 2);
    const positions = road.attributes.position;
    const uv = road.attributes.uv;
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        z = positions.getZ(i);
      // World-scale weathering avoids repeating broad stains every two metres.
      const shade =
        0.92 + Math.sin(x * 0.19 + Math.sin(z * 0.11)) * 0.045 + Math.cos(z * 0.27 - x * 0.13) * 0.035;
      colors.set([shade, shade, shade], i * 3);
      uv.setXY(i, (x + size / 2) / 2, (z + size / 2) / 2);
    }
    road.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const asphalt = this.materials.get('asphalt')!;
    asphalt.vertexColors = true;
    this.add(road, asphalt, new THREE.Vector3(0, -0.005, 0));
    this.meadows();
    this.box(0, -0.005, 8, 28, 0.025, 25, 'pavement');
    for (const x of [-67, 67]) {
      for (const side of [-1, 1])
        this.box(x + side * (LOOP_ROAD_WIDTH / 2 + 2.2), -0.005, 0, 4.4, 0.04, 214, 'pavement');
      for (let z = -104; z <= 104; z += 7) this.roadMark(x, z, 0.14, 3.2, 'road-line');
    }
    for (const z of [-66, 66]) {
      for (const side of [-1, 1])
        this.box(0, -0.005, z + side * (LOOP_ROAD_WIDTH / 2 + 2.2), 214, 0.04, 4.4, 'pavement');
      for (let x = -104; x <= 104; x += 7) this.roadMark(x, z, 3.2, 0.14, 'road-line');
    }
    for (const b of BUILDINGS) {
      const s = Math.abs(Math.sin(b.rotation)) > 0.5;
      const w = s ? b.d : b.w,
        d = s ? b.w : b.d;
      this.box(b.x, -0.005, b.z, w + 3.4, 0.05, d + 3.4, 'pavement');
    }
    const crossings = [-6.2, 26];
    for (let z = -65; z < 69; z += 7) {
      if ((z > -7 && z < 24) || crossings.some((crossing) => Math.abs(z - crossing) < (3.3 + 3.2) / 2))
        continue;
      this.roadMark(0, z, 0.16, 3.3, 'road-line');
    }
    for (const z of crossings) for (let x = -6; x <= 6; x += 2) this.roadMark(x, z, 1.1, 3.2, 'crossing');
    for (let x = -63; x <= 63; x += 7) if (Math.abs(x) > 15) this.roadMark(x, -29, 3, 0.13, 'road-line');
    for (const b of BUILDINGS.filter((b) =>
      ['cafe', 'hardware', 'arms', 'clinic', 'apartment-a', 'apartment-b'].includes(b.id),
    )) {
      const towardStreet = b.x < 0 ? 1 : -1;
      const x = b.x + towardStreet * (b.d / 2 + 1.7 + 0.4);
      const z = b.z + 5;
      this.box(x, 0.001, z, 0.55, 0.012, 0.85, '#171e1e');
      for (const side of [-1, 1]) {
        this.box(x + side * 0.255, 0.013, z, 0.04, 0.012, 0.85, 'metal');
        this.box(x, 0.013, z + side * 0.405, 0.47, 0.012, 0.04, 'metal');
      }
      for (let k = 0; k < 6; k++) this.box(x, 0.013, z - 0.3 + k * 0.12, 0.47, 0.012, 0.035, 'metal');
    }
    // Tram rails lead toward the old station at the south end of the district.
    for (const x of [-2.1, 2.1]) this.box(x, 0.022, 50, 0.09, 0.04, 37, 'metal');
  }
  private meadows(): void {
    const limit = MAINLAND.radius;
    const extents = [
      [-limit, -77.4, -limit, limit],
      [77.4, limit, -limit, limit],
      [-77.4, 77.4, -limit, -76.4],
      [-77.4, 77.4, 76.4, limit],
    ];
    for (const [left, right] of [[-56.6, -13.8], [13.8, 56.6]]) {
      extents.push([left, right, -55.6, -35.0], [left, right, -23.0, 55.6]);
    }
    const edge = Array.from({ length: DECK_SEGMENTS }, (_, i) => {
      const angle = i * Math.PI * 2 / DECK_SEGMENTS;
      return new THREE.Vector2(limit * Math.cos(angle), limit * Math.sin(angle));
    });
    for (const [left, right, near, far] of extents) {
      let outline = edge;
      for (const [axis, limit, direction] of [['x', left, 1], ['x', right, -1], ['y', near, 1], ['y', far, -1]] as const) {
        outline = outline.flatMap((point, i) => {
          const prior = outline[(i + outline.length - 1) % outline.length];
          const start = direction * (prior[axis] - limit);
          const end = direction * (point[axis] - limit);
          const crossing = (start * end < 0) ? [prior.clone().lerp(point, start / (start - end))] : [];
          return end >= 0 ? [...crossing, point] : crossing;
        });
      }
      const shape = new THREE.Shape(outline.map((point) => new THREE.Vector2(point.x, -point.y)));
      const ground = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
      this.add(turfTile(ground), this.material('grass-field'), new THREE.Vector3(0, 0.004, 0));
    }
  }
  building(b: Building): void {
    const floorHeight = b.layout === 'apartments' ? FLOOR_HEIGHT : 3.2;
    const local = (x: number, y: number, z: number, w: number, h: number, d: number, m: string) => {
      const p = toWorld(b, x, y, z);
      this.box(p.x, p.y, p.z, w, h, d, m, b.rotation);
    };
    const signage = (
      text: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      bg: string,
      font?: string,
    ) => {
      const p = toWorld(b, x, y, z);
      this.sign(text, p.x, p.y, p.z, w, h, bg, b.rotation, font);
    };
    const house = houseFor(b.id);
    if (house) {
      addHouseExterior(this, b, HOUSES.indexOf(house) + 1, house.name, floorHeight);
      const p = toWorld(b, 0, 2.51, b.d / 2 + 0.39);
      this.lamps.add(p.x, p.y, p.z);
      const room = RESIDENT_HOMES.find(({ building }) => building.id === b.id)!;
      const dining = toWorld(b, room.lounge, 2.28, room.back + 3.61);
      this.lamps.add(dining.x, dining.y, dining.z);
      return;
    } else {
      this.landmarkExterior(b, floorHeight, local, signage);
    }
    // Interior detailing, deliberately clear enough to furnish with spawned props.
    if (b.layout !== 'apartments') local(0, 3.25, 0, b.w - 0.5, 0.1, b.d - 0.5, '#bcb9a6');
    else {
      for (let level = 0; level < b.floors; level++) {
        if (level < b.floors - 1)
          for (const side of [-1, 1]) {
            const start = toWorld(b, side * 1.035, level * FLOOR_HEIGHT + 1.21, -1.19);
            const end = toWorld(b, side * 1.035, (level + 1) * FLOOR_HEIGHT + 1.04, -8.41);
            const a = new THREE.Vector3(start.x, start.y, start.z);
            const delta = new THREE.Vector3(end.x, end.y, end.z).sub(a);
            this.add(
              new THREE.CylinderGeometry(0.035, 0.035, delta.length(), 8),
              this.material('metal'),
              a.addScaledVector(delta, 0.5),
              new THREE.Euler().setFromQuaternion(
                new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
              ),
            );
          }
        signage(
          `FLOOR ${level + 1} · ${level + 1}01 / ${level + 1}02`,
          0,
          level * FLOOR_HEIGHT + 2.35,
          -b.d / 2 + 0.25,
          3.5,
          0.45,
          b.accent,
          'bold 48px sans-serif',
        );
        local(0, level * FLOOR_HEIGHT + 3.16, 5, 1.3, 0.08, 0.3, '#e4e2bc');
        for (const side of [-1, 1]) {
          const label = toWorld(b, side * 2.19, level * FLOOR_HEIGHT + 2.97, 4.5);
          this.sign(
            `${level + 1}0${side < 0 ? 1 : 2}`,
            label.x,
            label.y,
            label.z,
            0.75,
            0.22,
            b.accent,
            b.rotation + (side < 0 ? Math.PI / 2 : -Math.PI / 2),
            'bold 48px sans-serif',
          );
        }
      }
    }
    if (b.use !== 'cafe') {
      if (!this.materials.has('ceiling-diffuser'))
        this.materials.set(
          'ceiling-diffuser',
          new THREE.MeshStandardMaterial({
            color: '#e4e2ce',
            emissive: '#e4dfbe',
            emissiveIntensity: 0.45,
            roughness: 0.65,
          }),
        );
      for (const x of [-4, 4]) {
        local(x, 3.165, 0, 1.38, 0.1, 0.3, 'metal');
        local(x, 3.108, 0, 1.24, 0.018, 0.22, 'ceiling-diffuser');
        for (const end of [-0.64, 0.64]) local(x + end, 3.105, 0, 0.05, 0.035, 0.26, 'trim');
      }
    }
    signage(b.name.toUpperCase(), 0, 2.25, -b.d / 2 + 0.22, 5, 0.6, b.accent, 'bold 62px sans-serif');
    if (b.use === 'cafe') {
      if (!this.materials.has('pendant-diffuser'))
        this.materials.set(
          'pendant-diffuser',
          new THREE.MeshStandardMaterial({
            color: '#efddb5',
            emissive: '#e6b974',
            emissiveIntensity: 0.6,
            roughness: 0.8,
          }),
        );
      for (const x of [-6, 5]) {
        const ceiling = toWorld(b, x, 3.16, 2);
        this.add(
          new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12),
          this.material('metal'),
          new THREE.Vector3(ceiling.x, ceiling.y, ceiling.z),
        );
        local(x, 2.94, 2, 0.025, 0.42, 0.025, 'metal');
        const shade = toWorld(b, x, 2.61, 2);
        this.add(
          new THREE.CylinderGeometry(0.08, 0.3, 0.25, 24, 1, true),
          this.material('metal'),
          new THREE.Vector3(shade.x, shade.y, shade.z),
        );
        const diffuser = toWorld(b, x, 2.488, 2);
        this.add(
          new THREE.CylinderGeometry(0.285, 0.285, 0.014, 24),
          this.material('pendant-diffuser'),
          new THREE.Vector3(diffuser.x, diffuser.y, diffuser.z),
        );
        const lamp = new THREE.SpotLight('#ffe1b0', 9, 4, Math.PI / 4, 0.65, 2);
        lamp.position.set(diffuser.x, diffuser.y - 0.025, diffuser.z);
        lamp.target.position.set(diffuser.x, 0.1, diffuser.z);
        lamp.castShadow = true;
        lamp.shadow.mapSize.set(512, 512);
        lamp.shadow.camera.near = 0.1;
        lamp.shadow.camera.far = 4;
        lamp.shadow.bias = -0.0003;
        lamp.shadow.normalBias = 0.012;
        this.interiorLights.push(lamp);
        this.scene.add(lamp, lamp.target);
        local(x, 0.73, 2, 1.25, 0.12, 1.25, 'wood');
        local(x, 0.35, 2, 0.1, 0.7, 0.1, 'metal');
        local(x, 0.14, 2, 0.8, 0.07, 0.12, 'metal');
        local(x, 0.14, 2, 0.12, 0.07, 0.8, 'metal');
        local(x, 0.64, 2, 0.55, 0.08, 0.55, 'metal');
        for (const z of [0.7, 3.3]) {
          local(x, 0.43, z, 0.6, 0.12, 0.55, 'wood');
          const back = z < 2 ? -1 : 1;
          for (const dx of [-0.23, 0.23]) {
            for (const dz of [-0.2, 0.2]) local(x + dx, 0.21, z + dz, 0.045, 0.42, 0.045, 'metal');
            local(x + dx, 0.24, z, 0.035, 0.035, 0.42, 'metal');
            local(x + dx, 0.75, z + back * 0.23, 0.04, 0.59, 0.04, 'metal');
          }
          for (let slat = 0; slat < 3; slat++)
            local(x, 0.67 + slat * 0.15, z + back * 0.24, 0.6, 0.105, 0.065, 'wood');
        }
      }
      const counterZ = b.layout ? 4 : -2.5;
      local(-3.3, 1.188, counterZ, 4.58, 0.03, 0.98, 'stone');
      local(-3.3, 0.17, counterZ + 0.456, 4.45, 0.14, 0.025, 'metal');
      for (const x of [-5.4, -4.35, -3.3, -2.25, -1.2])
        local(x, 0.67, counterZ + 0.456, 0.045, 0.84, 0.025, 'wood');
      // Decorative espresso equipment stays on the existing counter footprint.
      local(-4.5, 1.44, counterZ - 0.08, 0.92, 0.48, 0.54, 'metal');
      local(-4.5, 1.64, counterZ + 0.205, 0.86, 0.13, 0.045, 'trim');
      local(-4.5, 1.245, counterZ + 0.3, 0.94, 0.055, 0.22, 'metal');
      for (const x of [-4.72, -4.28]) {
        local(x, 1.49, counterZ + 0.23, 0.1, 0.13, 0.1, 'trim');
        local(x, 1.51, counterZ + 0.32, 0.06, 0.04, 0.2, 'metal');
        local(x, 1.65, counterZ + 0.233, 0.045, 0.045, 0.02, '#acc9a0');
      }
      for (let slot = 0; slot < 8; slot++)
        local(-4.85 + slot * 0.1, 1.276, counterZ + 0.3, 0.025, 0.006, 0.17, '#202b2c');
      if (b.id === 'south-bakery') {
        local(-2.65, 1.225, counterZ, 1.5, 0.04, 0.65, 'wood');
        for (const x of [-3.15, -2.65, -2.15]) {
          const loaf = toWorld(b, x, 1.25, counterZ);
          this.add(
            new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.2, 0.17, 0.25),
            this.material('#bd8447'),
            new THREE.Vector3(loaf.x, loaf.y, loaf.z),
            new THREE.Euler(0, b.rotation, 0),
          );
          for (const dx of [-0.075, 0.075]) {
            const points = Array.from({ length: 9 }, (_, i) => {
              const z = -0.14 + i * 0.035;
              const x = dx + z * 0.2;
              return new THREE.Vector3(x, 0.17 * Math.sqrt(1 - (x / 0.2) ** 2 - (z / 0.25) ** 2) + 0.003, z);
            });
            this.add(
              new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 8, 0.008, 4, false),
              this.material('#ead0a0'),
              new THREE.Vector3(loaf.x, loaf.y, loaf.z),
              new THREE.Euler(0, b.rotation, 0),
            );
          }
        }
      }
      signage(
        b.id === 'south-bakery'
          ? 'FRESH BREAD  ·  PASTRIES  ·  COFFEE'
          : 'COFFEE  ·  HOT MEALS  ·  GOOD COMPANY',
        -3.4,
        2.2,
        -b.d / 2 + 0.23,
        5.5,
        0.8,
        '#293e37',
        '48px Georgia',
      );
    }
    if (b.use === 'clinic') {
      const counterZ = b.layout ? 4 : -2.5;
      local(-3.3, 1.208, counterZ, 4.58, 0.025, 0.98, '#c9d0c6');
      local(-3.3, 0.68, counterZ + 0.462, 4.46, 0.94, 0.03, '#b5c4bb');
      local(-3.3, 0.18, counterZ + 0.465, 4.46, 0.12, 0.035, 'metal');
      for (const x of [-4.78, -3.3, -1.82]) local(x, 0.68, counterZ + 0.482, 0.018, 0.9, 0.012, '#819b8f');
      signage('RECEPTION', -3.3, 0.79, counterZ + 0.495, 1.8, 0.3, '#54776d', 'bold 56px sans-serif');
      local(-3.3, 1.65, -b.d / 2 + 0.24, 0.25, 1.3, 0.09, '#bdcfbf');
      local(-3.3, 1.65, -b.d / 2 + 0.25, 1.25, 0.25, 0.1, '#bdcfbf');
    }
    if (b.use === 'warehouse')
      for (const x of [-7, 7]) {
        local(x, 1.25, -4, 1.6, 2.5, 1.2, 'wood');
      }
    addPublicInterior(this, b);
  }
  private landmarkExterior(b: Building, floorHeight: number, local: LocalBox, signage: LocalSign): void {
    for (let floor = 1; floor < b.floors; floor++) {
      const y = floor * floorHeight + 1.7;
      for (let x = -b.w / 2 + 2.2; x < b.w / 2 - 1; x += 3.3) {
        for (const back of [false, true]) {
          const z = (back ? -1 : 1) * (b.d / 2 + 0.015);
          local(x, y, z, 1.6, 2.05, 0.11, 'trim');
          local(
            x,
            y + 0.025,
            z + (back ? -0.07 : 0.07),
            1.38,
            1.82,
            0.08,
            rand() > 0.8 ? 'window-warm' : 'glass',
          );
          local(x, y, z + (back ? -0.13 : 0.13), 0.075, 1.9, 0.04, 'trim');
          local(x, y + 0.16, z + (back ? -0.13 : 0.13), 1.45, 0.07, 0.04, 'trim');
          local(x, y - 1.05, z, 1.9, 0.12, 0.42, 'concrete');
          local(x, y + 1.15, z, 1.82, 0.16, 0.28, 'concrete');
          if (rand() > 0.6) local(x + 0.33, y - 0.32, z + (back ? -0.11 : 0.11), 0.53, 1.06, 0.02, '#6d736c');
        }
      }
      for (const side of [-1, 1])
        for (let z = -b.d / 2 + 2.2; z < b.d / 2 - 1.8; z += 3.5) {
          local(side * (b.w / 2 + 0.03), y, z, 0.13, 2.02, 1.55, 'trim');
          local(side * (b.w / 2 + 0.11), y, z, 0.08, 1.8, 1.35, 'glass');
          local(side * (b.w / 2 + 0.16), y, z, 0.04, 1.9, 0.06, 'trim');
          local(side * (b.w / 2 + 0.15), y + 0.14, z, 0.05, 0.065, 1.42, 'trim');
          local(side * (b.w / 2 + 0.1), y - 1.1, z, 0.42, 0.15, 1.85, 'concrete');
        }
      local(0, floor * floorHeight + 0.33, b.d / 2 + 0.04, b.w + 0.25, 0.13, 0.2, 'concrete');
    }
    local(0, 0.24, b.d / 2 + 0.04, b.w, 0.48, 0.13, 'concrete');
    // Shop windows and surrounds retain the collision of real glazing.
    for (const side of [-1, 1]) {
      local(side * 4.4, 1.63, b.d / 2 + 0.025, 4.5, 2.15, 0.14, b.accent);
      local(side * 4.4, 1.67, b.d / 2 + 0.11, 4.12, 1.87, 0.05, 'glass');
      local(side * 4.4, 1.67, b.d / 2 + 0.15, 0.09, 1.95, 0.05, b.accent);
      local(side * 4.4, 2.25, b.d / 2 + 0.15, 4.2, 0.06, 0.05, b.accent);
      if (b.use === 'arms')
        for (let k = -2; k <= 2; k++)
          local(side * 4.4 + k * 0.7, 1.67, b.d / 2 + 0.2, 0.04, 1.9, 0.04, 'metal');
      if (b.use === 'cafe') {
        const anchor = toWorld(b, side * 4.4, 0, 0);
        for (let stripe = 0; stripe < 16; stripe++) {
          const left = -2.45 + (stripe * 4.9) / 16,
            right = left + 4.9 / 16;
          const back = b.d / 2 + 0.12,
            front = b.d / 2 + 1.35;
          const cloth = new THREE.BufferGeometry();
          cloth.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(
              [
                left,
                3.02,
                back,
                right,
                3.02,
                back,
                right,
                2.75,
                front,
                left,
                2.75,
                front,
                left,
                2.75,
                front,
                right,
                2.75,
                front,
                right,
                2.48,
                front,
                left,
                2.48,
                front,
              ],
              3,
            ),
          );
          cloth.setAttribute(
            'uv',
            new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2),
          );
          cloth.setIndex([0, 3, 2, 0, 2, 1, 4, 6, 5, 4, 7, 6]);
          cloth.computeVertexNormals();
          const color = stripe % 2 ? '#c8c4aa' : b.accent;
          const key = `awning-${color}`;
          if (!this.materials.has(key))
            this.materials.set(
              key,
              new THREE.MeshStandardMaterial({
                color,
                roughness: 1,
                side: THREE.DoubleSide,
              }),
            );
          this.add(
            cloth,
            this.material(key),
            new THREE.Vector3(anchor.x, anchor.y, anchor.z),
            new THREE.Euler(0, b.rotation, 0),
          );
        }
        for (const edge of [-2.4, 2.4])
          local(side * 4.4 + edge, 2.73, b.d / 2 + 0.72, 0.035, 0.035, 1.25, 'metal');
      }
    }
    local(0, 3.08, b.d / 2 + 0.1, b.w - 0.9, 0.62, 0.25, b.accent);
    signage(
      buildingDisplayName(b).toUpperCase(),
      0,
      3.12,
      b.d / 2 + 0.24,
      Math.min(10, b.w - 1.2),
      0.52,
      b.accent,
      '600 66px sans-serif',
    );
    signage(
      'MAJOR LANDMARK',
      0,
      3.56,
      b.d / 2 + 0.23,
      4.7,
      0.29,
      '#273733',
      '600 50px sans-serif',
    );
    local(-0.91, 1.36, b.d / 2 + 0.06, 0.16, 2.72, 0.24, 'concrete');
    local(0.91, 1.36, b.d / 2 + 0.06, 0.16, 2.72, 0.24, 'concrete');
    const top = b.floors * floorHeight + 0.6;
    local(0, top, b.d / 2, b.w + 0.25, 0.55, 0.3, b.material);
    local(0, top, -b.d / 2, b.w + 0.25, 0.55, 0.3, b.material);
    local(2, top + 0.45, -2, 3.1, 0.95, 2.1, 'metal');
    for (let k = 0; k < 7; k++) local(0.7 + k * 0.41, top + 0.97, -2, 0.055, 0.09, 1.8, '#252e2e');
    local(-b.w / 2 + 0.3, top / 2, b.d / 2 + 0.25, 0.1, top, 0.1, 'metal');
  }
  street(): void {
    for (const x of [-77, 77])
      for (const z of [-49, 7, 55]) {
        this.cylinder(x, 2.6, z, 0.07, 0.12, 5.2, 'metal');
        this.box(x, 5.27, z, 0.74, 0.17, 0.47, 'metal');
        this.box(x, 5.15, z, 0.62, 0.08, 0.39, 'street-lantern');
        this.lamps.add(x, 4.98, z);
      }
    for (const [text, x, z] of [
      ['WEST ALDER', -67, 61],
      ['CANAL QUARTER', 67, 61],
      ['FOUNDRY WARD', 0, -64],
      ['SOUTHBANK', 0, 70],
    ] as const)
      this.sign(text, x, 3.4, z, 4.5, 0.65, '#425e54', z > 0 ? Math.PI : 0, 'bold 56px sans-serif');
    for (const x of [-12.5, 12.5])
      for (const z of [-21, 0, 25, 46]) {
        this.cylinder(x, 2.65, z, 0.055, 0.1, 5.3, 'metal');
        this.cylinder(x, 0.26, z, 0.2, 0.24, 0.52, 'metal');
        this.box(x + (x < 0 ? 0.45 : -0.45), 5.26, z, 1.1, 0.065, 0.06, 'metal');
        this.box(x + (x < 0 ? 0.9 : -0.9), 5.19, z, 0.43, 0.13, 0.26, 'metal');
        const headX = x + (x < 0 ? 0.9 : -0.9);
        this.box(headX, 5.1, z, 0.33, 0.03, 0.19, 'street-lantern');
        this.lamps.add(headX, 4.98, z);
      }
    for (const { x, z, w, h, d, treeZ, benchX: bx, benchZ: bz } of UNION_SQUARE_PLANTERS) {
      const wallHeight = h - 0.04;
      this.box(x, wallHeight / 2, z, w, wallHeight, d, 'concrete');
      this.box(x, h - 0.03, z, w - 0.25, 0.05, d - 0.3, 'soil');
      for (let tuft = 0; tuft < 54; tuft++) {
        const dx = Math.sin(tuft * 19.37 + x) * 0.88;
        const dz = z - 3 + ((tuft * 0.731) % 6);
        if (treeZ.some((tree) => dx * dx + (dz - tree) ** 2 < 0.2)) continue;
        for (let blade = 0; blade < 4; blade++) {
          const height = 0.09 + ((tuft + blade * 7) % 9) * 0.012;
          const leaf = new THREE.BufferGeometry();
          leaf.setAttribute(
            'position',
            new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, 0.035, height, 0.045], 3),
          );
          leaf.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
          leaf.computeVertexNormals();
          this.add(
            leaf,
            this.material('ground-cover'),
            new THREE.Vector3(x + dx, h, dz),
            new THREE.Euler(0, blade * 1.7 + tuft, 0),
          );
        }
      }
      for (const tree of treeZ) this.tree(x, tree);
      for (let slat = 0; slat < 4; slat++) this.box(bx, 0.48, bz - 0.3 + slat * 0.14, 2.1, 0.07, 0.1, 'wood');
      for (let slat = 0; slat < 3; slat++) this.box(bx, 0.77 + slat * 0.15, bz + 0.32, 2.1, 0.1, 0.065, 'wood');
      for (const dx of [-0.8, 0.8]) {
        this.box(bx + dx, 0.25, bz, 0.08, 0.5, 0.6, 'metal');
        this.box(bx + dx, 0.055, bz, 0.18, 0.08, 0.72, 'metal');
        this.box(bx + dx, 0.77, bz + 0.37, 0.06, 0.74, 0.07, 'metal');
        this.box(bx + dx, 0.65, bz - 0.26, 0.045, 0.28, 0.045, 'metal');
        this.box(bx + dx, 0.8, bz + 0.01, 0.085, 0.055, 0.66, 'metal');
        for (let slat = 0; slat < 4; slat++)
          this.cylinder(bx + dx, 0.519, bz - 0.3 + slat * 0.14, 0.014, 0.014, 0.009, '#777e77', 8);
      }
    }
    for (const [x, z] of [
      [-14, 32],
      [14, -7],
      [-14, -34],
      [47, 15],
      [-46, -16],
    ]) {
      this.add(
        new THREE.CylinderGeometry(0.3, 0.27, 1.04, 20, 1, true),
        this.material('metal'),
        new THREE.Vector3(x, 0.52, z),
      );
      if (!this.materials.has('bin-liner'))
        this.materials.set(
          'bin-liner',
          new THREE.MeshStandardMaterial({ color: '#171e1e', roughness: 1, side: THREE.BackSide }),
        );
      this.add(
        new THREE.CylinderGeometry(0.296, 0.287, 0.16, 20, 1, true),
        this.material('bin-liner'),
        new THREE.Vector3(x, 0.96, z),
      );
      this.cylinder(x, 0.88, z, 0.292, 0.292, 0.01, '#171e1e');
      this.add(
        new THREE.TorusGeometry(0.295, 0.025, 8, 24),
        this.material('metal'),
        new THREE.Vector3(x, 1.04, z),
        new THREE.Euler(Math.PI / 2, 0, 0),
      );
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const radius = 0.27 + (0.03 * 0.55) / 1.04 + 0.01;
        this.add(
          new THREE.BoxGeometry(0.035, Math.hypot(0.8, (0.8 * 0.03) / 1.04), 0.018),
          this.material('#272f2d'),
          new THREE.Vector3(x + Math.sin(a) * radius, 0.55, z + Math.cos(a) * radius),
          new THREE.Euler(Math.atan(0.03 / 1.04), a, 0, 'YXZ'),
        );
      }
    }
    // Street signage and overhead tram wiring give the square a lived-in scale.
    this.box(11.7, 1.9, -5.7, 0.08, 3.8, 0.08, 'metal');
    this.sign('UNION SQUARE', 11.7, 3.55, -5.62, 2.5, 0.4, '#344d48', 0, 'bold 80px sans-serif');
    this.sign('← CITY HALL', 11.7, 3.04, -5.62, 2.5, 0.32, '#344d48', 0, 'bold 65px sans-serif');
    for (const z of [-24, 27, 51]) {
      const points: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const x = -17 + i * 1.7;
        points.push(new THREE.Vector3(x, 8.2 - 1.4 * (1 - (x / 17) ** 2), z));
      }
      this.scene.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(points),
          new THREE.LineBasicMaterial({ color: '#434b48' }),
        ),
      );
    }
    for (const x of [-2.1, 2.1])
      this.scene.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(x, 7, -69),
            new THREE.Vector3(x, 7, 70),
          ]),
          new THREE.LineBasicMaterial({ color: '#51564c' }),
        ),
      );
    // Original parked cars; no vehicle controls are implied.
    for (const { x, z, color, yaw } of DISTRICT_PARKED_CARS) addParkedCar(this, x, z, color, yaw);
    addTownWasteBin(this, TOWN_WASTE.x, TOWN_WASTE.z);
    this.sign('VIBE TRIBE', 0, 4.6, 69, 12, 1.15, '#485a57', Math.PI, 'bold 72px Georgia');
    for (const x of [-6.4, 6.4]) this.box(x, 2.4, 69.2, 0.4, 4.8, 0.4, 'metal');
  }
  tree(x: number, z: number): void {
    const leanX = Math.sin(x * 0.7 + z) * 0.2;
    const leanZ = Math.cos(z * 0.9 - x) * 0.15;
    const trunk = new THREE.CylinderGeometry(0.018, 0.23, 3.8, 10, 8);
    const vertices = trunk.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const t = (vertices.getY(i) + 1.9) / 3.8;
      const flare = 1 + (0.1 * (1 - t) ** 16) / (0.23 - 0.212 * t);
      vertices.setX(i, vertices.getX(i) * flare + leanX * t * t);
      vertices.setZ(i, vertices.getZ(i) * flare + leanZ * t * t);
    }
    trunk.computeVertexNormals();
    this.add(trunk, this.material('bark'), new THREE.Vector3(x, 2.5, z));
    for (let branch = 0; branch < 7; branch++) {
      const angle = branch * 2.39996;
      const tip = new THREE.Vector3(
        x + Math.cos(angle) * 1.25,
        3.9 + (branch % 3) * 0.38,
        z + Math.sin(angle) * 1.25,
      );
      const height = 2.45 + branch * 0.1;
      const alongTrunk = (height - 0.6) / 3.8;
      const base = new THREE.Vector3(x + leanX * alongTrunk ** 2, height, z + leanZ * alongTrunk ** 2);
      const direction = tip.clone().sub(base);
      const rotation = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()),
      );
      const limb = new THREE.CylinderGeometry(0.012, 0.083, direction.length(), 7, 5);
      const limbVertices = limb.attributes.position;
      for (let i = 0; i < limbVertices.count; i++) {
        const t = limbVertices.getY(i) / direction.length() + 0.5;
        limbVertices.setX(i, limbVertices.getX(i) + Math.sin(t * Math.PI) * 0.09);
      }
      limb.computeVertexNormals();
      this.add(limb, this.material('bark'), base.add(tip).multiplyScalar(0.5), rotation);
      for (let leaf = 0; leaf < 18; leaf++) {
        const a = rand() * Math.PI * 2,
          radius = Math.sqrt(rand()) * 0.8;
        const size = 0.85 + rand() * 0.55;
        this.add(
          new THREE.PlaneGeometry(size, size),
          this.material(leaf % 3 ? 'foliage-light' : 'foliage-dark'),
          new THREE.Vector3(
            tip.x + Math.cos(a) * radius,
            tip.y + (rand() - 0.35) * 1.1,
            tip.z + Math.sin(a) * radius,
          ),
          new THREE.Euler((rand() - 0.5) * Math.PI, rand() * Math.PI * 2, rand() * Math.PI),
        );
      }
    }
  }
  private roomMainframes(): void {
    this.materials.set(
      'mainframe-screen',
      new THREE.MeshStandardMaterial({
        color: '#17534e',
        emissive: '#42b9a4',
        emissiveIntensity: 0.62,
        roughness: 0.3,
      }),
    );
    for (const { screen, rotation } of VIBE_MAINFRAMES) {
      const side = Math.abs(Math.sin(rotation)) > 0.5;
      this.box(
        screen.x,
        screen.y,
        screen.z,
        side ? screen.d : screen.w,
        screen.h,
        side ? screen.w : screen.d,
        '#233b40',
        rotation,
      );
      const frontX = Math.sin(rotation);
      const frontZ = Math.cos(rotation);
      this.box(
        screen.x + frontX * 0.131,
        screen.y,
        screen.z + frontZ * 0.131,
        0.87,
        0.41,
        0.03,
        'mainframe-screen',
        rotation,
      );
      this.sign(
        'ROOM PROFILE',
        screen.x + frontX * 0.151,
        screen.y,
        screen.z + frontZ * 0.151,
        0.78,
        0.19,
        '#17534e',
        rotation,
        '600 120px sans-serif',
      );
    }
  }

  private districtPlanting(): void {
    const lampGeometry = new THREE.SphereGeometry(0.2, 10, 7);
    const { offsetX, height, topRadius, baseRadius } = DISTRICT_TREE_LAMP;
    for (const [x, z] of DISTRICT_TREES) {
      this.tree(x, z);
      this.cylinder(x, 0.038, z, 1.13, 1.17, 0.075, '#454d3d', 16);
      const lampPosition = new THREE.Vector3(x + offsetX, height + 0.02, z);
      this.cylinder(lampPosition.x, height / 2, z, topRadius, baseRadius, height, 'metal', 8);
      this.add(lampGeometry.clone(), this.material('street-lantern'), lampPosition);
      this.lamps.add(lampPosition.x, lampPosition.y, lampPosition.z);
    }
    lampGeometry.dispose();
    this.lamps.add(FOUNTAIN.x, 0.9, FOUNTAIN.z);
  }

  pathLantern(x: number, z: number): void {
    this.cylinder(x, 1.49, z, 0.062, 0.115, 2.98, 'metal', 8);
    this.box(x, 3.02, z, 0.29, 0.38, 0.29, 'street-lantern');
    this.cylinder(x, 3.27, z, 0.045, 0.23, 0.19, 'metal', 6);
    this.box(x, 2.79, z, 0.34, 0.095, 0.34, 'metal');
    this.lamps.add(x, 2.89, z);
  }

  fountain(): void {
    const { x, z, radius, floor, water } = FOUNTAIN;
    this.cylinder(x, floor / 2, z, radius + 0.14, radius + 0.17, floor, '#414c54', 64);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.04, 0.085, 6, 72),
      this.material('#bcc9c3'),
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(x, 0.11, z);
    this.scene.add(rim);
    const glow = new THREE.MeshBasicMaterial({ color: '#81ffef', toneMapped: false });
    for (const [r, height, tilt] of [
      [radius - 0.08, water + 0.02, 0],
      [1.23, 1.34, 0.25],
      [0.77, 2.35, -0.27],
    ]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.026, 6, 64), glow);
      band.rotation.set(-Math.PI / 2, tilt, 0);
      band.position.set(x, height, z);
      this.scene.add(band);
    }
    this.water = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.03, 64),
      new THREE.MeshStandardMaterial({
        color: '#4f9aa0',
        emissive: '#154752',
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.76,
        roughness: 0.19,
        metalness: 0.45,
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(x, water, z);
    this.scene.add(this.water);
    this.cylinder(x, 0.66, z, 0.47, 0.55, 1.06, '#67828a', 24);
    this.cylinder(0, 1.35, 9, 1.24, 0.25, 0.24, 'stone', 32);
    this.cylinder(0, 1.85, 9, 0.16, 0.25, 1, 'stone', 16);
    this.cylinder(0, 2.35, 9, 0.72, 0.15, 0.17, 'stone', 24);
    this.cylinder(0, 2.6, 9, 0.08, 0.13, 0.5, 'stone');
    const stream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.1, 0.58, 8),
      new THREE.MeshStandardMaterial({ color: '#c0d2c6', transparent: true, opacity: 0.55 }),
    );
    stream.position.set(0, 2.93, 9);
    this.scene.add(stream);
    // Eight spillways share one draw call; moving droplets provide flow along each arc.
    const arcs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const point = (r: number, y: number) =>
        new THREE.Vector3(Math.cos(angle) * r, y, 9 + Math.sin(angle) * r);
      const curve = new THREE.QuadraticBezierCurve3(point(1.08, 1.47), point(1.62, 1.9), point(2.05, water));
      arcs.push(new THREE.TubeGeometry(curve, 20, 0.022, 5, false));
    }
    const arcGeometry = mergeGeometries(arcs)!;
    arcs.forEach((geometry) => geometry.dispose());
    this.scene.add(
      new THREE.Mesh(
        arcGeometry,
        new THREE.MeshStandardMaterial({
          color: '#b7d7d4',
          transparent: true,
          opacity: 0.48,
          roughness: 0.18,
          metalness: 0.15,
          depthWrite: false,
        }),
      ),
    );
    const droplets = new THREE.BufferGeometry();
    droplets.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(8 * 16 * 3), 3));
    this.fountainDrops = new THREE.Points(
      droplets,
      new THREE.PointsMaterial({
        color: '#dfefea',
        size: 0.045,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    droplets.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 9), 3);
    this.scene.add(this.fountainDrops);
    this.fountainRipples = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.85, 1, 32),
      new THREE.MeshBasicMaterial({
        color: '#bedbd0',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      16,
    );
    this.fountainRipples.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, water + 0.018, z), 3);
    this.scene.add(this.fountainRipples);
  }
  private clockTowerAndSky(): void {
    // A municipal clock tower frames the northern end of the square.
    this.box(0, 16, -83, 8, 32, 8, 'stone');
    this.box(0, 29.5, -83, 9.2, 0.6, 9.2, 'concrete');
    const towerRoof = new THREE.CylinderGeometry(0, 6.4, 6, 4);
    towerRoof.rotateY(Math.PI / 4);
    this.add(towerRoof, this.material('#4a605d'), new THREE.Vector3(0, 34.7, -83));
    this.box(0, 31.72, -83, 9.1, 0.16, 9.1, 'concrete');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#c4c3ac';
    ctx.fillRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#404c48';
    ctx.lineWidth = 10;
    ctx.stroke();
    for (let minute = 0; minute < 60; minute++) {
      const angle = (minute * Math.PI) / 30;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(128 + Math.sin(angle) * 105, 128 - Math.cos(angle) * 105);
      ctx.lineTo(128 + Math.sin(angle) * 110, 128 - Math.cos(angle) * 110);
      ctx.stroke();
    }
    ctx.font = 'bold 21px Georgia';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#404c48';
    for (const [number, x, y] of [
      ['12', 128, 48],
      ['3', 208, 128],
      ['6', 128, 208],
      ['9', 48, 128],
    ] as const)
      ctx.fillText(number, x, y);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.sin(a) * 98, 128 - Math.cos(a) * 98);
      ctx.lineTo(128 + Math.sin(a) * 109, 128 - Math.cos(a) * 109);
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(171, 76);
    ctx.moveTo(128, 128);
    ctx.lineTo(77, 107);
    ctx.lineWidth = 7;
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const clockMaterial = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 });
    for (let face = 0; face < 4; face++) {
      const angle = (face * Math.PI) / 2;
      const rotation = new THREE.Euler(0, angle, 0);
      const position = new THREE.Vector3(Math.sin(angle) * 4.08, 26, -83 + Math.cos(angle) * 4.08);
      this.add(new THREE.CircleGeometry(2.4, 48), clockMaterial, position, rotation);
      this.add(new THREE.TorusGeometry(2.43, 0.11, 8, 48), this.material('metal'), position, rotation);
      this.add(new THREE.TorusGeometry(2.63, 0.14, 8, 48), this.material('concrete'), position, rotation);
    }
    const skyGeometry = new THREE.SphereGeometry(715, 28, 20);
    const skyMaterial = (this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color('#7f9cae') },
        bottom: { value: new THREE.Color('#c3c6b8') },
        cloud: { value: new THREE.Color('#e5e7dc') },
        sunDirection: { value: new THREE.Vector3() },
        sunGlow: { value: 0.14 },
        stars: { value: 0 },
        time: { value: 0 },
        detail: { value: 1 },
        noiseGrid: { value: cloudLattice() },
      },
      vertexShader: `varying vec3 direction;
        void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_Position.z=gl_Position.w;}`,
      fragmentShader: `
        uniform vec3 top, bottom, cloud;
        uniform float time, detail, sunGlow, stars;
        uniform vec3 sunDirection;
        uniform highp sampler3D noiseGrid;
        varying vec3 direction;
        float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        float noise(vec3 p){
          vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return texture(noiseGrid,(i+f+0.5)/64.0).r;
        }
        void main(){
          vec3 d=normalize(direction);
          vec3 p=d*5.0+vec3(time*0.002,0.0,time*0.001);
          float field=noise(p);
          if(detail>0.5) field=field*0.58+noise(p*2.03)*0.28+noise(p*4.07)*0.14;
          float cover=smoothstep(0.48,0.69,field)*smoothstep(0.03,0.28,d.y);
          vec3 color=mix(bottom,top,pow(max(d.y,0.0),0.65));
          float glow=pow(max(dot(d,sunDirection),0.0),38.0);
          color+=vec3(1.0,0.77,0.54)*glow*sunGlow;
          if(stars>0.01){
            vec3 cell=d*146.0;
            float point=1.0-smoothstep(0.066,0.185,length(fract(cell)-0.5));
            color+=vec3(0.80,0.86,1.0)*point*step(0.981,hash(floor(cell)))*stars*
              smoothstep(0.07,0.4,d.y)*0.55;
          }
          color=mix(color,cloud,cover*0.72);
          gl_FragColor=vec4(color,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.skyDome = new THREE.Mesh(skyGeometry, skyMaterial);
    this.skyDome.frustumCulled = false;
    // A sky must be drawn behind the whole town, even when a cinematic can see past its mesh radius.
    // Draw at far depth after opaque streets and houses, before transparent glass.
    this.skyDome.renderOrder = 1000;
    this.scene.add(this.skyDome);
  }
  updateDoors(doors: Door[]): void {
    this.beacons.updateDoors(doors);
    this.districtDoors.setDoors(doors);
  }
  setQuality(quality: 'low' | 'high', adaptive = false): void {
    const high = quality === 'high';
    const vertexLighting = adaptive && !high;
    if (high !== this.highDetail || vertexLighting !== this.vertexLighting) {
      this.highDetail = high;
      this.vertexLighting = vertexLighting;
      // Low retains nearby lamp lighting on matte finishes. Adaptive can evaluate
      // daylight at vertices when a full-resolution district exceeds its frame budget.
      this.daylightSurfaces?.setDetailed(!vertexLighting);
      if (!vertexLighting && this.matteBatches)
        for (const batch of this.matteBatches) applyMatteQuality(batch, high);
    }
    this.skyMaterial.uniforms.detail.value = this.highDetail ? 1 : 0;
    this.lamps.setQuality(this.highDetail);
  }
  setDaylight(phase: number): void {
    const fraction = phase - Math.floor(phase);
    const cycle = fraction * 4;
    const index = Math.floor(cycle);
    const blend = cycle - index;
    const from = daylightStops[index];
    const to = daylightStops[(index + 1) % daylightStops.length];
    const uniforms = this.skyMaterial.uniforms;
    uniforms.top.value.lerpColors(from.sky, to.sky, blend);
    uniforms.bottom.value.lerpColors(from.horizon, to.horizon, blend);
    uniforms.cloud.value.lerpColors(from.cloud, to.cloud, blend);
    this.lowClouds.color.copy(uniforms.cloud.value);
    uniforms.sunGlow.value = THREE.MathUtils.lerp(from.glow, to.glow, blend);
    this.hemisphere.color.lerpColors(from.hemisphere, to.hemisphere, blend);
    this.hemisphere.groundColor.lerpColors(from.ground, to.ground, blend);
    this.hemisphere.intensity = THREE.MathUtils.lerp(from.ambient, to.ambient, blend);
    this.sun.color.lerpColors(from.light, to.light, blend);
    this.sun.intensity = THREE.MathUtils.lerp(from.sun, to.sun, blend);
    if (this.scene.fog) this.scene.fog.color.copy(uniforms.bottom.value);
    const angle = cycle * Math.PI / 2;
    const height = Math.sin(angle);
    this.sunOffset.set(-Math.cos(angle) * 49, 12 + Math.abs(height) * 48, 17 + 14 * height);
    uniforms.sunDirection.value.copy(this.sunOffset).normalize();
    this.daylightSurfaces.update(this.hemisphere, this.sun, this.sunOffset);
    this.coastalWater.illuminate(uniforms.bottom.value, uniforms.sunDirection.value, this.sun.intensity);
    uniforms.stars.value = THREE.MathUtils.smoothstep(-height, 0.10, 0.83);
    this.lampStrength = districtLampStrength(fraction);
    this.material('house-window').emissiveIntensity = 0.04 + 0.15 * this.lampStrength;
    this.material('house-window-lit').emissiveIntensity = 0.08 + 1.04 * this.lampStrength;
    this.material('house-lantern').emissiveIntensity = 0.20 + 1.52 * this.lampStrength;
    this.material('street-lantern').emissiveIntensity = 0.14 + 1.80 * this.lampStrength;
  }
  update(time: number, dt: number, focus: Vec3): void {
    this.homes.update(focus);
    this.skyDome.position.set(focus.x, focus.y, focus.z);
    this.coastalWater.animate(time);
    this.beacons.animate(time);
    this.drones.update(time);
    this.lamps.update(focus, this.lampStrength);
    for (const lamp of this.interiorLights) {
      const dx = focus.x - lamp.position.x,
        dy = focus.y - lamp.position.y,
        dz = focus.z - lamp.position.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      lamp.intensity = this.highDetail
        ? (4.8 + 7.0 * this.lampStrength) * (1 - THREE.MathUtils.smoothstep(distance, 12, 18))
        : 0;
      lamp.visible = lamp.intensity > 0;
    }
    this.skyMaterial.uniforms.time.value = time;
    // Keep detailed shadows around the viewer as they enter the outer neighborhoods.
    const x = Math.round(focus.x / 8) * 8,
      z = Math.round(focus.z / 8) * 8;
    const level = focus.y > 45 ? 72 : 0;
    this.sun.position.set(x + this.sunOffset.x, level + this.sunOffset.y, z + this.sunOffset.z);
    this.sun.target.position.set(x, level, z);
    this.districtDoors.animate(dt);
    const nearFountain = focus.x * focus.x + (focus.z - 9) ** 2 + focus.y * focus.y < 60 ** 2;
    this.fountainDrops.visible = nearFountain && this.highDetail;
    this.fountainRipples.visible = nearFountain;
    if (!nearFountain) return;
    const pos = this.water.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++)
      pos.setZ(i, Math.sin(pos.getX(i) * 5 + time * 2) * Math.cos(pos.getY(i) * 4 - time) * 0.018);
    pos.needsUpdate = true;
    this.water.geometry.computeVertexNormals();
    const drops = this.fountainDrops.geometry.attributes.position;
    for (let i = 0; this.highDetail && i < drops.count; i++) {
      const angle = (Math.floor(i / 16) * Math.PI) / 4;
      const t = (time * 0.75 + (i % 16) / 16) % 1;
      const u = 1 - t;
      const radius = u * u * 1.08 + 2 * u * t * 1.62 + t * t * 2.05;
      const height = u * u * 1.47 + 2 * u * t * 1.9 + t * t * FOUNTAIN.water;
      drops.setXYZ(i, Math.cos(angle) * radius, height, 9 + Math.sin(angle) * radius);
    }
    drops.needsUpdate = true;
    for (let i = 0; i < 16; i++) {
      const angle = (Math.floor(i / 2) * Math.PI) / 4;
      const phase = (time * 0.7 + (i % 2) * 0.5) % 1;
      this.rippleTransform.position.set(
        Math.cos(angle) * 2.05,
        FOUNTAIN.water + 0.018,
        9 + Math.sin(angle) * 2.05,
      );
      this.rippleTransform.rotation.x = -Math.PI / 2;
      this.rippleTransform.scale.setScalar(0.03 + phase * 0.21);
      this.rippleTransform.updateMatrix();
      this.fountainRipples.setMatrixAt(i, this.rippleTransform.matrix);
    }
    this.fountainRipples.instanceMatrix.needsUpdate = true;
  }
}
