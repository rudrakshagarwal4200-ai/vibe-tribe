import * as THREE from 'three';
import {
  bridgeAt, BRIDGES, DECK_RIM_INSET, ISLAND_PATHS, ISLANDS, MAINLAND, RUNWAYS, WORLD_DECKS,
  type SkyBridge, type WorldDeck,
} from '../shared/sky-district.ts';
import type { City } from './world.ts';

export const DECK_SEGMENTS = 128;
export const DISTRICT_CLOUD_BANK = 'District cloud bank';

const rockLayers = [
  { scale: 1, height: -0.019, color: '#627748' },
  { scale: 0.99, height: -0.12, color: '#a19983' },
  { scale: 0.91, height: -0.30, color: '#88816d' },
  { scale: 0.71, height: -0.54, color: '#70695c' },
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

const bridgeStops: Record<SkyBridge['id'], readonly [string, string]> = {
  airport: ['NORTH', 'Terminals and air travel'],
  garden: ['EAST', 'Lantern Reach and Meetup Commons'],
  police: ['WEST', 'Union Cinema and Tournament Ring'],
  prison: ['SOUTH', 'Bazaar and Southwatch services'],
};

function bridgeBoard(bridge: SkyBridge, inbound: boolean, finish: string): THREE.Mesh {
  const [direction, detail] = bridgeStops[bridge.id];
  const destination = inbound ? MAINLAND : ISLANDS.find(({ id }) => id === bridge.id)!;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#182e2b';
  ctx.fillRect(0, 0, 512, 144);
  ctx.fillStyle = finish;
  ctx.fillRect(0, 0, 10, 144);
  ctx.strokeStyle = '#bcae87';
  ctx.strokeRect(12.5, 7.5, 492, 129);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d4ba89';
  ctx.font = '600 21px Barlow, sans-serif';
  ctx.fillText(`${bridge.name.toUpperCase()}  ·  ${inbound ? 'CITY CENTRE' : direction}`, 29, 33, 444);
  ctx.fillStyle = '#fff5dc';
  ctx.font = '700 39px Barlow, sans-serif';
  ctx.fillText(destination.name, 29, 74, 456);
  ctx.fillStyle = '#d9dac6';
  ctx.font = '500 24px Barlow, sans-serif';
  ctx.fillText(inbound ? 'Union Square and City Hall' : detail, 29, 113, 452);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(3.12, 0.88),
    new THREE.MeshStandardMaterial({ map, roughness: 0.82, emissiveMap: map, emissive: '#d9dbc8', emissiveIntensity: 0.42 }),
  );
}

function bridgeModel(city: City, bridge: SkyBridge): void {
  const length = bridge.end - bridge.start;
  const midpoint = (bridge.start + bridge.end) / 2;
  const eastWest = bridge.axis === 'x';
  const box = (along: number, y: number, across: number, w: number, h: number, d: number, finish: string) =>
    city.box(eastWest ? along : across, y, eastWest ? across : along, eastWest ? w : d, h, eastWest ? d : w, finish);
  const point = (along: number, y: number, across: number) =>
    new THREE.Vector3(eastWest ? along : across, y, eastWest ? across : along);
  const finish = {
    airport: '#397b83', garden: '#726396', police: '#427087', prison: '#985f56',
  }[bridge.id];
  const stone = '#bdad95';
  // Place the deck structure below the exposed roadway and sidewalks.
  box(midpoint, -0.82, 0, length, 1.32, bridge.width, '#655b55');
  box(midpoint, -0.07, 0, length, 0.24, 7.3, 'coast-bridge-asphalt');
  for (let mark = bridge.start + 3; mark < bridge.end - 2; mark += 4.8)
    box(mark, 0.064, 0, 1.65, 0.025, 0.13, '#d2b988');
  for (const side of [-1, 1]) {
    const outer = side * (bridge.width / 2 - 0.12);
    box(midpoint, -0.05, side * 4.22, length, 0.24, 1.35, 'pavement');
    box(midpoint, 0.13, outer, length, 0.24, 0.29, stone);
    for (const y of [0.55, 1.12]) box(midpoint, y, outer, length, 0.12, 0.22, finish);
    for (let along = bridge.start + 1; along < bridge.end; along += 2.35)
      box(along, 0.62, outer, 0.13, 1.04, 0.19, '#4c4b4b');
    const spanStart = bridge.start + length * 0.16;
    const spanEnd = bridge.start + length * 0.84;
    for (const pier of [spanStart, spanEnd]) {
      box(pier, 3.17, outer, 1.15, 6.34, 1.15, stone);
      box(pier, 0.27, outer, 1.33, 0.54, 1.33, '#c2af90');
      box(pier, 5.87, outer, 1.36, 0.38, 1.39, '#c2af90');
      box(pier, 6.15, outer, 1.12, 0.24, 1.12, finish);
      city.add(new THREE.ConeGeometry(0.83, 1.33, 4).rotateY(Math.PI / 4),
        city.material(finish), point(pier, 6.94, outer));
      box(pier, 4.65, outer + side * 0.581, 0.44, 1.34, 0.03, '#2b3e4a');
      box(pier, 2.53, outer - side * 0.59, 0.24, 0.44, 0.06, 'street-lantern');
    }
    const arch = Array.from({ length: 15 }, (_, i) => {
      const fraction = i / 14;
      const along = THREE.MathUtils.lerp(spanStart, spanEnd, fraction);
      const height = 3.8 + Math.sin(Math.PI * fraction) * 4.4;
      if (i > 0 && i < 14 && i % 2 === 0)
        box(along, (height + 0.22) / 2, outer, 0.15, height - 0.22, 0.18, finish);
      return point(along, height, outer);
    });
    const girder = new THREE.CatmullRomCurve3(arch);
    city.add(new THREE.TubeGeometry(girder, 28, 0.32, 7, false), city.material(finish), new THREE.Vector3());
    for (const [i, location] of arch.entries()) if (i % 2 === 0)
      city.add(new THREE.SphereGeometry(0.098, 6, 5), city.material('#e6c58f'), location.clone().add(
        new THREE.Vector3(eastWest ? 0 : side * 0.31, 0.015, eastWest ? side * 0.31 : 0)));
  }
  for (const progress of [0.2, 0.5, 0.8]) {
    const along = bridge.start + length * (0.16 + progress * 0.68);
    const y = 3.8 + Math.sin(Math.PI * progress) * 4.4;
    box(along, y, 0, 0.22, 0.24, bridge.width - 0.22, finish);
  }
  const outward = bridge.start > 0 ? 1 : -1;
  for (const inbound of [false, true]) {
    const travel = inbound ? -outward : outward;
    const approach = travel > 0 ? bridge.start + 3.7 : bridge.end - 3.7;
    // Mount on the rail with the entire board above pedestrian head height.
    const rail = (eastWest ? travel : -travel) * (bridge.width / 2 - 0.12);
    const boardCenter = rail - Math.sign(rail) * 1.06;
    const board = bridgeBoard(bridge, inbound, finish);
    board.position.copy(point(approach - travel * 0.046, 3.05, boardCenter));
    board.rotation.y = eastWest ? -travel * Math.PI / 2 : travel > 0 ? Math.PI : 0;
    city.scene.add(board);
    box(approach, 3.05, boardCenter, 0.08, 0.91, 3.16, '#47493e');
    box(approach, 1.77, rail, 0.14, 2.64, 0.14, '#554237');
  }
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
  const asphalt = city.material('asphalt').clone();
  asphalt.vertexColors = false;
  city.materials.set('coast-bridge-asphalt', asphalt);
  const hues = { airport: '#e7f8eb', garden: '#e5d8ff', police: '#dfedff', prison: '#ffe2c7' };
  for (const deck of WORLD_DECKS) {
    const rock = deck.id === 'mainland' ? stone : stone.clone();
    if (deck.id !== 'mainland') rock.color.set(hues[deck.id]);
    city.add(terrainWall(deck), rock, new THREE.Vector3(deck.x, 0, deck.z));
    if (deck.id !== 'mainland') {
      const surface = new THREE.CircleGeometry(deck.radius, 80).rotateX(-Math.PI / 2);
      const turf = city.material('grass-field').clone();
      turf.color.multiply(new THREE.Color(hues[deck.id]));
      city.add(turfTile(surface, deck.x, deck.z), turf, new THREE.Vector3(deck.x, 0, deck.z));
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
    map: cloudTexture(), fog: false, transparent: true, depthWrite: false, opacity: 0.30,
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
