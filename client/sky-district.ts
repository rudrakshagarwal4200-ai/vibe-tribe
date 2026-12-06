import * as THREE from 'three';
import {
  bridgeAt, BRIDGES, DECK_RIM_INSET, ISLAND_PATHS, MAINLAND, RUNWAYS, WORLD_DECKS, type SkyBridge, type WorldDeck,
} from '../shared/sky-district.ts';
import type { City } from './world.ts';

export const DECK_SEGMENTS = 128;
export const DISTRICT_CLOUD_BANK = 'District cloud bank';

const rockLayers = [
  { scale: 1, height: -0.019, color: '#627748' },
  { scale: 0.98, height: -0.12, color: '#695d49' },
  { scale: 0.87, height: -0.30, color: '#786d5d' },
  { scale: 0.69, height: -0.54, color: '#675d57' },
  { scale: 0.43, height: -0.78, color: '#555366' },
  { scale: 0.14, height: -0.93, color: '#4b485b' },
  { scale: 0, height: -1, color: '#45435b' },
] as const;

function terrainWall(deck: WorldDeck): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const count = deck.id === 'mainland' ? DECK_SEGMENTS : 80;
  const height = deck.id === 'mainland' ? 59 : Math.min(44, deck.radius * 0.83);
  const corner = (layer: number, index: number) => {
    const edge = rockLayers[layer];
    const angle = index * Math.PI * 2 / count;
    const ripple = layer === 0 ? 1 : 1 + 0.025 * Math.sin(angle * 13 + layer * 0.7) + 0.04 * Math.sin(angle * 5 - layer);
    const radius = deck.radius * edge.scale * ripple;
    const y = layer === 0 ? edge.height : edge.height * height + (layer < 6 ? Math.sin(angle * 7 + layer) * 1.65 : 0);
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  };
  for (let level = 0; level < rockLayers.length - 1; level++) {
    const bandColor = new THREE.Color(rockLayers[level].color);
    for (let i = 0; i < count; i++) {
      const current = corner(level, i);
      const next = corner(level, i + 1);
      const below = corner(level + 1, i);
      const ahead = corner(level + 1, i + 1);
      const color = bandColor.clone().multiplyScalar(0.86 + 0.26 * ((level * 43 + i * 29) % 17) / 16);
      const triangles = level === rockLayers.length - 2
        ? [current, next, below]
        : [current, next, ahead, current, ahead, below];
      for (const point of triangles) {
        positions.push(...point);
        colors.push(color.r, color.g, color.b);
        uvs.push(i / count, level / 6);
      }
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  mesh.computeVertexNormals();
  return mesh;
}

export function turfTile(geometry: THREE.BufferGeometry, x = 0, z = 0): THREE.BufferGeometry {
  const { position, uv } = geometry.attributes;
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const worldX = position.getX(i) + x;
    const worldZ = position.getZ(i) + z;
    const shade = 0.89 + 0.09 * Math.cos(worldX * 0.11 + worldZ * 0.086) + 0.05 * Math.sin(worldZ * 0.19);
    color.set([shade, 0.16 + 0.84 * shade, 0.92 * shade], i * 3);
    uv.setXY(i, worldX / 3.2, worldZ / 3.2);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geometry;
}

function edgeRail(city: City, deck: WorldDeck): void {
  const segments = deck.id === 'mainland' ? 136 : 64;
  const radius = deck.radius - DECK_RIM_INSET;
  const span = 2 * radius * Math.sin(Math.PI / segments);
  for (let i = 0; i < segments; i++) {
    const angle = (i + 0.5) * Math.PI * 2 / segments;
    const x = deck.x + Math.cos(angle) * radius;
    const z = deck.z + Math.sin(angle) * radius;
    if (bridgeAt(x, z, BRIDGES, -0.60)) continue;
    const yaw = -angle - Math.PI / 2;
    city.box(x, 0.16, z, span + 0.02, 0.27, 0.53, '#756e61', yaw);
    city.box(x, 0.89, z, span + 0.06, 0.12, 0.23, '#53463b', yaw);
    if (i % 2 === 0) city.box(x, 0.58, z, 0.30, 0.80, 0.35, '#877c66', yaw);
  }
}

function bridgeModel(city: City, bridge: SkyBridge): void {
  const length = bridge.end - bridge.start;
  const midpoint = (bridge.start + bridge.end) / 2;
  const eastWest = bridge.axis === 'x';
  const box = (along: number, y: number, across: number, w: number, h: number, d: number, finish: string) =>
    city.box(eastWest ? along : across, y, eastWest ? across : along, eastWest ? w : d, h, eastWest ? d : w, finish);
  const point = (along: number, y: number, across: number) =>
    new THREE.Vector3(eastWest ? along : across, y, eastWest ? across : along);
  // Keep the structure under the walking surface, including at the island seams.
  box(midpoint, -0.82, 0, length, 1.32, bridge.width, '#655b55');
  box(midpoint, -0.07, 0, length, 0.24, bridge.width - 0.14, 'pavement');
  for (const side of [-1, 1]) {
    const outer = side * (bridge.width / 2 - 0.10);
    box(midpoint, 0.08, outer, length, 0.15, 0.28, '#978878');
    for (const y of [0.55, 1.12]) box(midpoint, y, outer, length, 0.12, 0.22, '#554237');
    const rib: THREE.Vector3[] = [];
    const interval = Math.ceil(length / 3.2);
    for (let i = 0; i <= interval; i++) {
      const progress = i / interval;
      const along = bridge.start + length * progress;
      const y = -1.6 - Math.sin(progress * Math.PI) * Math.min(7.8, length * 0.185);
      rib.push(point(along, y, outer - side * 0.39));
      box(along, 0.59, outer, 0.24, 1.2, 0.34, '#645242');
      if (i > 0 && i < interval) box(along, (y - 1.2) / 2, outer - side * 0.39, 0.37, -y - 1.2, 0.36, '#675547');
    }
    const ribCurve = new THREE.CatmullRomCurve3(rib);
    city.add(new THREE.TubeGeometry(ribCurve, 18, 0.30, 6, false), city.material('#81705f'), new THREE.Vector3());
  }
  const mainlandApproach = bridge.start > 0 ? bridge.start + 3.7 : bridge.end - 3.7;
  const place = point(mainlandApproach, 2.42, -bridge.width / 2 + 0.51);
  const yaw = eastWest ? (bridge.start > 0 ? -Math.PI / 2 : Math.PI / 2) : bridge.start > 0 ? Math.PI : 0;
  city.sign(bridge.name, place.x, place.y, place.z, 2.8, 0.46, '#35554c', yaw, '700 68px Georgia');
  box(mainlandApproach, 1.2, -bridge.width / 2 + 0.31, 0.14, 2.4, 0.14, '#554237');
  for (const [progress, side] of [[0.24, -1], [0.76, 1]]) {
    const lamp = point(bridge.start + length * progress, 0, side * (bridge.width / 2 - 0.12));
    city.pathLantern(lamp.x, lamp.z);
  }
}

function runway(city: City, strip: (typeof RUNWAYS)[number]): void {
  const isEastWest = strip.axis === 'x';
  const length = isEastWest ? strip.w : strip.d;
  const width = isEastWest ? strip.d : strip.w;
  const at = (along: number, across: number) =>
    [strip.x + (isEastWest ? along : across), strip.z + (isEastWest ? across : along)] as const;
  const stripe = (along: number, across: number, span: number, depth: number, finish: string) => {
    const [x, z] = at(along, across);
    city.box(x, 0.035, z, isEastWest ? span : depth, 0.008, isEastWest ? depth : span, finish);
  };
  city.box(strip.x, 0.009, strip.z, strip.w, 0.042, strip.d, 'runway-asphalt');
  for (const side of [-1, 1]) {
    stripe(0, side * (width / 2 - 0.35), length - 1, 0.12, '#dedcbd');
    for (let i = 1; i <= 5; i++) {
      const across = (i - 3) * (width / 7);
      stripe(side * (length / 2 - 2.4), across, 3.3, 0.48, '#e9e9d1');
    }
    for (let distance = -length / 2 + 2; distance < length / 2; distance += 6) {
      const [x, z] = at(distance, side * (width / 2 + 0.28));
      city.box(x, 0.10, z, 0.19, 0.17, 0.19, '#394143');
      city.box(x, 0.196, z, 0.14, 0.07, 0.14, 'street-lantern');
    }
  }
  for (let distance = -length / 2 + 10; distance < length / 2 - 8; distance += 7)
    stripe(distance, 0, 3.3, 0.17, '#dedcbd');
  for (const [index, number] of strip.number.entries()) {
    const along = (index === 0 ? -1 : 1) * (length / 2 - 6.4);
    const [x, z] = at(along, 0);
    const stencil = city.sign(number, x, 0.039, z, 2.45, 1.03, '#414947', 0, '700 230px sans-serif');
    stencil.rotation.set(-Math.PI / 2, 0, (isEastWest ? Math.PI / 2 : 0) + index * Math.PI, 'YXZ');
  }
}

function cloudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  for (const [x, y, r] of [[42, 60, 38], [69, 42, 38], [101, 44, 44], [135, 54, 37], [154, 66, 26]]) {
    const gradient = ctx.createRadialGradient(x, y, 4, x, y, r);
    gradient.addColorStop(0, '#ffffffa0');
    gradient.addColorStop(0.55, '#ffffff80');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function addSkyDistrict(city: City): THREE.SpriteMaterial {
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  for (const deck of WORLD_DECKS) {
    city.add(terrainWall(deck), stone, new THREE.Vector3(deck.x, 0, deck.z));
    if (deck !== MAINLAND) {
      const surface = new THREE.CircleGeometry(deck.radius, 80).rotateX(-Math.PI / 2);
      city.add(turfTile(surface, deck.x, deck.z), city.material('grass-field'), new THREE.Vector3(deck.x, 0, deck.z));
    }
    edgeRail(city, deck);
  }
  for (const bridge of BRIDGES) bridgeModel(city, bridge);
  for (const [i, [x, z, w, d]] of ISLAND_PATHS.entries())
    city.box(x, 0.008 + i * 0.00021, z, w, 0.035, d, 'pavement');
  city.materials.set('runway-asphalt', city.material('asphalt').clone());
  city.material('runway-asphalt').vertexColors = false;
  for (const strip of RUNWAYS) runway(city, strip);
  city.sign('UNION AIRFIELD', -104, 2.55, 25, 3.6, 0.56, '#36566e', Math.PI);
  city.sign('UNION AIRPORT', -40, 2.55, -221, 3.6, 0.56, '#36566e', 0);
  for (const [x, z] of [[-104, 25.08], [-40, -221.08]]) {
    for (const dx of [-1.74, 1.74]) city.box(x + dx, 1.36, z, 0.14, 2.72, 0.14, '#554237');
  }
  const clouds = new THREE.SpriteMaterial({
    map: cloudTexture(), fog: false, transparent: true, depthWrite: false, opacity: 0.58,
  });
  const cloudBank = new THREE.Group();
  cloudBank.name = DISTRICT_CLOUD_BANK;
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.39996;
    const distance = 50 + ((i * 67) % 235);
    const puff = new THREE.Sprite(clouds);
    puff.position.set(Math.cos(angle) * distance, -25 - (i * 13 % 22), Math.sin(angle) * distance);
    puff.scale.set(67 + (i * 31 % 86), 16 + (i * 7 % 25), 1);
    cloudBank.add(puff);
  }
  city.scene.add(cloudBank);
  return clouds;
}
