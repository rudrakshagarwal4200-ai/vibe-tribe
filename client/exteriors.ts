import * as THREE from 'three';
import { houseRoof, toWorld, type Building } from '../shared/map.ts';
import type { City } from './world.ts';

const houseFinishes = [
  { wall: '#efd9ad', roof: '#2f7774', shutter: '#407d70', stone: '#9c9d87' },
  { wall: '#f4d89a', roof: '#ad4e3c', shutter: '#4a7258', stone: '#a39581' },
  { wall: '#f1c4aa', roof: '#474d79', shutter: '#6c4b6d', stone: '#918791' },
  { wall: '#c7d5ad', roof: '#914c3e', shutter: '#426552', stone: '#8d987e' },
  { wall: '#ebbc7e', roof: '#315b76', shutter: '#527a83', stone: '#a7987d' },
  { wall: '#d9e0c8', roof: '#764d6a', shutter: '#747097', stone: '#939486' },
  { wall: '#eedcca', roof: '#277376', shutter: '#a1563c', stone: '#ab987f' },
  { wall: '#c0d9cf', roof: '#aa5140', shutter: '#37637b', stone: '#8b9e9a' },
  { wall: '#d8c1ce', roof: '#5a5f89', shutter: '#85536b', stone: '#9c8995' },
  { wall: '#efd69a', roof: '#826344', shutter: '#487864', stone: '#a6977b' },
  { wall: '#c4d3eb', roof: '#3c5d80', shutter: '#935445', stone: '#8896a2' },
  { wall: '#f2caaf', roof: '#966145', shutter: '#597e6a', stone: '#ad9781' },
] as const;

const TIMBER = '#49342b';
const STONE_JOINT = '#665e53';
const PLINTH = 0.76;
const flowers = ['#be6850', '#e2af66', '#d4c589', '#cb8fa1'] as const;

type Point = [number, number, number];
type Place = (geo: THREE.BufferGeometry, material: string, x: number, y: number, z: number, yaw?: number) => void;
type FaceBox = (x: number, y: number, offset: number, w: number, h: number, d: number, color: string, roll?: number) => void;

function polygon(vertices: Point[], indices: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(vertices.flatMap(([x, y, z]) => [x, y + z]), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function roofTiles(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6f6e6d';
  ctx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 9; col++) {
      const x = col * 16 + (row % 2) * 8;
      const y = row * 16;
      const tile = (col + 8) % 8;
      const brightness = 185 + ((row * 31 + tile * 19) % 56);
      ctx.fillStyle = 'rgb(' + brightness + ',' + brightness + ',' + brightness + ')';
      ctx.beginPath();
      ctx.roundRect(x, y, 15, 18, [0, 0, 3, 3]);
      ctx.fill();
      ctx.fillStyle = '#ffffff42';
      ctx.fillRect(x + 1, y + 12, 13, 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function limewashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f7f4ed';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 44; i++) {
    const x = (i * 43 + 21) % 128;
    const y = (i * 71 + 31) % 128;
    const radius = 10 + ((i * 37) % 20);
    for (const dx of [-128, 0, 128]) for (const dy of [-128, 0, 128]) {
      const gradient = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
      gradient.addColorStop(0, i % 3 === 0 ? '#ffffff44' : '#9a928623');
      gradient.addColorStop(1, '#a9a19300');
      ctx.fillStyle = gradient;
      ctx.fillRect(x + dx - radius, y + dy - radius, 2 * radius, 2 * radius);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function addHouseMaterials(city: City): void {
  const tileTexture = roofTiles();
  const limewash = limewashTexture();
  for (const [color, key, roughness, intensity] of [
    ['#395b69', 'house-window', 0.42, 0.045],
    ['#b98659', 'house-window-lit', 0.42, 0.22],
    ['#efb85c', 'house-lantern', 0.5, 0.72],
    ['#fff0b8', 'street-lantern', 0.55, 0.65],
    ['#fff1bc', 'car-headlight', 0.33, 0.09],
    ['#b94c36', 'car-tail-light', 0.35, 0.12],
  ] as const) {
    city.materials.set(key, new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: intensity, roughness,
    }));
  }
  for (const finish of houseFinishes) {
    city.materials.set('tile-' + finish.roof, new THREE.MeshStandardMaterial({
      color: finish.roof, map: tileTexture, roughness: 0.91,
    }));
    city.materials.set(finish.wall, new THREE.MeshStandardMaterial({ color: finish.wall, map: limewash, roughness: 0.97 }));
  }
}

function arch(width: number, height: number, arc: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const left = -width / 2;
  const bottom = -height / 2;
  const spring = height / 2 - arc;
  shape.moveTo(left, bottom);
  shape.lineTo(-left, bottom);
  shape.lineTo(-left, spring);
  shape.quadraticCurveTo(-left, height / 2, 0, height / 2);
  shape.quadraticCurveTo(left, height / 2, left, spring);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 4);
}

function roofPanel(width: number, length: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(width, 0.18, length);
  const uv = geometry.attributes.uv;
  for (let i = 8; i < 16; i++) {
    uv.setXY(i, uv.getX(i) * width / 2.8, uv.getY(i) * length / 2.4);
  }
  return geometry;
}

function rooftopLabel(name: string, fascia: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#292823';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fascia;
  ctx.lineWidth = 5;
  ctx.strokeRect(9, 9, 494, 110);
  ctx.strokeStyle = '#d7b382';
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 16, 480, 96);
  ctx.font = '700 80px Georgia';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff0c9';
  ctx.fillText(name, 256, 69, 435);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function windowBox(face: FaceBox, x: number, y: number, width: number, number: number): void {
  face(x, y, 0.285, width, 0.24, 0.34, '#644537');
  face(x, y - 0.07, 0.452, width * 0.92, 0.075, 0.034, '#81583f');
  face(x, y + 0.10, 0.29, width + 0.13, 0.055, 0.39, '#79503a');
  for (let bloom = 0; bloom < 5; bloom++) {
    const position = x + (bloom - 2) * width * 0.187;
    const height = 0.19 + ((bloom + number) % 3) * 0.064;
    const tilt = Math.sin(bloom * 3.4 + number) * 0.62;
    face(position, y + height / 2 + 0.13, 0.29, 0.12, height, 0.16, '#527347', tilt);
    face(position + Math.sin(-tilt) * height / 2, y + height + 0.10, 0.33, 0.13, 0.105, 0.105,
      flowers[(bloom + number) % flowers.length], Math.PI / 5);
  }
}

export function addHouseExterior(city: City, b: Building, number: number, name: string, floorHeight: number): void {
  const finish = houseFinishes[(number - 1) % houseFinishes.length];
  const place: Place = (geometry, material, x, y, z, yaw = 0) => {
    const p = toWorld(b, x, y, z);
    city.add(geometry, city.material(material), new THREE.Vector3(p.x, p.y, p.z), new THREE.Euler(0, b.rotation + yaw, 0));
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: string) =>
    place(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const { eave, halfDepth, rise } = houseRoof(b, number, floorHeight);
  const roofWidth = b.w + 1.02;
  const pitch = Math.atan2(rise, halfDepth);
  const tile = 'tile-' + finish.roof;
  const braceStyle = (number - 1) % 3;
  const ridgeStyle = (number - 1) % 4;

  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const front = yaw === 0;
    const side = Math.abs(yaw) === Math.PI / 2;
    const width = side ? b.d : b.w;
    const depth = (side ? b.w : b.d) / 2;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const face = (geometry: THREE.BufferGeometry, m: string, u: number, y: number, offset: number) =>
      place(geometry, m, u * cos + (depth + offset) * sin, y, (depth + offset) * cos - u * sin, yaw);
    const faceBox: FaceBox = (u, y, offset, w, h, d, m, roll = 0) => {
      const geometry = new THREE.BoxGeometry(w, h, d);
      if (m === finish.wall) {
        const uv = geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const surface = Math.floor(i / 4);
          uv.setXY(i, uv.getX(i) * (surface < 2 ? d : w) / 3.7, uv.getY(i) * (surface === 2 || surface === 3 ? d : h) / 3.7);
        }
      }
      face(geometry.rotateZ(roll), m, u, y, offset);
    };

    if (front) {
      const wing = (width - 1.65) / 2;
      for (const sign of [-1, 1]) {
        faceBox(sign * (width + 1.65) / 4, 1.36, 0.018, wing, 2.72, 0.048, finish.wall);
      }
      faceBox(0, (2.72 + eave) / 2, 0.018, width, eave - 2.72, 0.048, finish.wall);
    } else {
      faceBox(0, eave / 2, 0.018, width, eave, 0.048, finish.wall);
    }

    const spans = front
      ? [[-width / 2, -0.91], [0.91, width / 2]]
      : [[-width / 2, width / 2]];
    for (const [start, end] of spans) {
      const length = end - start;
      faceBox((start + end) / 2, PLINTH / 2, 0.069, length, PLINTH, 0.12, STONE_JOINT);
      const stones = Math.ceil(length / 1.55);
      const spacing = length / stones;
      for (let i = 0; i < stones; i++) {
        for (const row of [0, 1]) {
          const nudge = row && i > 0 ? 0.12 : 0;
          const next = row && i < stones - 1 ? 0.12 : 0;
          faceBox(start + spacing * (i + 0.5) + (nudge + next) / 2, 0.19 + row * 0.36, 0.131,
            spacing - nudge + next - 0.028, 0.33, 0.048, finish.stone);
        }
      }
      faceBox((start + end) / 2, PLINTH, 0.131, length, 0.14, 0.29, finish.stone);
    }

    const bays = 2 * Math.round(width / 8) + 1;
    const bayWidth = width / bays;
    for (let bay = 0; bay <= bays; bay++) {
      const x = -width / 2 + bay * bayWidth;
      const u = THREE.MathUtils.clamp(x, -width / 2 + 0.16, width / 2 - 0.16);
      faceBox(u, (eave + PLINTH) / 2, 0.11, 0.20, eave - PLINTH, 0.17, TIMBER);
    }
    for (let floor = 0; floor < b.floors; floor++) {
      const base = floor * floorHeight;
      if (floor > 0) faceBox(0, base + 0.08, 0.11, width, 0.23, 0.2, TIMBER);
      for (let bay = 0; bay < bays; bay++) {
        const u = (bay + 0.5) * bayWidth - width / 2;
        const bayFromCenter = bay - (bays - 1) / 2;
        const distanceFromCenter = Math.abs(bayFromCenter);
        if (front && floor === 0 && distanceFromCenter === 0) continue;
        if (floor > 0 && braceStyle === 0) {
          const start = u + (bay % 2 ? 1 : -1) * bayWidth * 0.40;
          const end = start + (bay % 2 ? -1 : 1) * bayWidth * 0.28;
          faceBox((start + end) / 2, base + 0.45, 0.104, Math.hypot(end - start, 0.63), 0.12, 0.16, TIMBER,
            Math.atan2(0.63, end - start));
        }
        if (floor > 0 && braceStyle > 0) {
          for (const direction of [-1, 1]) {
            const between = bayWidth * (braceStyle === 1 ? 0.58 : 0.29);
            const offset = braceStyle === 1 ? 0 : direction * between / 2;
            const angle = direction * Math.atan2(0.52, between) * (number % 2 ? 1 : -1);
            faceBox(u + offset, base + 0.44, 0.102, Math.hypot(between, 0.52), 0.12, 0.16, TIMBER, angle);
          }
        }
        const hasWindow = front
          ? (floor === 2 && b.floors === 4 ? distanceFromCenter === 0 : distanceFromCenter === 1 + floor % 2)
          : side
            ? floor === Math.floor(b.floors / 2) && bayFromCenter === (yaw > 0 ? -1 : 1)
            : floor === b.floors - 1 && distanceFromCenter === 1;
        if (!hasWindow) {
          if (floor === 0 || (bay + number + floor) % 3 === 0) {
            const bottom = floor === 0 ? PLINTH + 0.09 : base + 0.20;
            const height = floor === 0 ? 0.62 : 0.50;
            faceBox(u, bottom + height / 2, 0.044, bayWidth - 0.16, height, 0.042, finish.shutter);
            faceBox(u, bottom + height, 0.079, bayWidth - 0.08, 0.085, 0.09, TIMBER);
          }
          continue;
        }
        const y = base + (floor === 0 ? 1.80 : 1.67);
        const windowWidth = Math.min(1.45, bayWidth * 0.5);
        const warm = (floor * 3 + bay + number + Math.round(yaw)) % 5 < 2;
        // Individual houses get casements, paired lights, sash windows or a
        // segmental arch. The same street palette and wall planes serve all four.
        const pane = warm ? 'house-window-lit' : 'house-window';
        if (ridgeStyle === 0 || ridgeStyle === 2) {
          const cap = ridgeStyle === 0 ? .36 : .16;
          face(arch(windowWidth + .19,1.64,cap),TIMBER,u,y,.10);
          face(arch(windowWidth,1.46,cap*.82),pane,u,y+.01,.126);
          faceBox(u,y-.03,.154,.074,1.44,.059,TIMBER);
          faceBox(u,y+(ridgeStyle===0?.08:.38),.154,windowWidth,.064,.059,TIMBER);
        } else if (ridgeStyle === 1) {
          for (const s of [-1,1]) {
            const mid=u+s*windowWidth*.256, span=windowWidth*.47;
            face(arch(span+.15,1.61,.26),TIMBER,mid,y,.10);
            face(arch(span,1.43,.20),pane,mid,y+.012,.13);
            faceBox(mid,y+.12,.154,span,.061,.056,TIMBER);
          }
        } else {
          faceBox(u,y,.102,windowWidth+.19,1.60,.06,TIMBER);
          face(new THREE.PlaneGeometry(windowWidth,1.41),pane,u,y+.015,.140);
          faceBox(u,y-.02,.174,windowWidth,.10,.062,TIMBER);
          for (const s of [-1,1])
            faceBox(u+s*windowWidth/6,y+.33,.162,.047,.67,.049,TIMBER);
        }
        faceBox(u, y - 0.85, 0.17, windowWidth + 0.33, 0.13, 0.38, finish.stone);
        const shutterWidth = Math.min(0.44, bayWidth * 0.135);
        for (const edge of [-1, 1]) {
          const shutter = u + edge * (windowWidth / 2 + shutterWidth / 2 + 0.14);
          faceBox(shutter, y - 0.15, 0.188, shutterWidth, 1.12, 0.13, finish.shutter);
          for (const band of [-0.34, 0.28])
            face(new THREE.PlaneGeometry(shutterWidth, 0.064), TIMBER, shutter, y - 0.15 + band, 0.255);
        }
        if (front && floor === 0) {
          windowBox(faceBox, u, y - 0.95, windowWidth + 0.13, number + bay);
        }
      }
    }
    faceBox(0, eave - 0.11, 0.138, width + 0.20, 0.31, 0.30, TIMBER);
    if (!side) {
      // Gutter and downpipe stay close to the existing shell. All pieces share
      // the district metal material and cost no extra material draw calls.
      face(new THREE.CylinderGeometry(.069,.069,width+.27,8).rotateZ(Math.PI/2),
        'metal',0,eave-.22,.29);
      const down=(number%2?1:-1)*(width/2-.38);
      face(new THREE.CylinderGeometry(.058,.058,eave-.61,8),'metal',down,(eave-.61)/2+.27,.24);
      for(let collar=.62;collar<eave-.45;collar+=2.12)
        faceBox(down,collar,.23,.20,.063,.16,finish.stone);
    }
    if (side) {
      const wall = polygon([[-halfDepth, 0, 0], [halfDepth, 0, 0], [0, rise, 0]], [0, 1, 2]);
      face(wall, finish.wall, 0, eave, 0.023);
      faceBox(0, eave + rise / 2, 0.105, 0.20, rise, 0.18, TIMBER);
      if (braceStyle > 0) faceBox(0, eave + rise * 0.40, 0.116, halfDepth * 1.17, 0.18, 0.17, TIMBER);
      for (const sign of [-1, 1]) {
        faceBox(sign * halfDepth / 2, eave + rise / 2, 0.087, Math.hypot(halfDepth, rise), 0.21, 0.20, TIMBER, -sign * pitch);
        const brace = halfDepth * 0.43;
        faceBox(sign * brace / 2, eave + rise * 0.225, 0.115, Math.hypot(brace, rise * 0.45), 0.17, 0.19, TIMBER,
          -sign * Math.atan2(rise * 0.45, brace));
      }
      if (braceStyle === 2) faceBox(0, eave + rise * 0.65, 0.13, halfDepth * 0.61, 0.14, 0.16, TIMBER);
    }
  }

  for (const sign of [-1, 1]) {
    const roof = roofPanel(roofWidth, Math.hypot(halfDepth, rise));
    roof.rotateX(sign * pitch);
    place(roof, tile, 0, eave + rise / 2, sign * halfDepth / 2);
    box(0, eave - 0.02, sign * halfDepth, roofWidth + 0.12, 0.24, 0.28, TIMBER);
    for (let x = -b.w / 2 + 0.74; x < b.w / 2; x += 2.05) {
      box(x, eave - 0.28, sign * (halfDepth - 0.22), 0.17, 0.36, 0.42, TIMBER);
    }
  }
  const ridgeY = eave + rise + 0.075;
  if (ridgeStyle === 0 || ridgeStyle === 2) {
    box(0, ridgeY, 0, roofWidth + 0.14, 0.23, 0.35, ridgeStyle === 0 ? finish.roof : TIMBER);
  } else {
    const ridge = new THREE.CylinderGeometry(0.19, 0.19, roofWidth + 0.12, 8).rotateZ(Math.PI / 2);
    place(ridge, ridgeStyle === 1 ? finish.roof : '#675045', 0, ridgeY, 0);
  }
  if (ridgeStyle > 0) {
    for (const end of [-1, 1]) {
      const finial = new THREE.CylinderGeometry(ridgeStyle === 1 ? 0.05 : 0.135, 0.19, 0.35, ridgeStyle === 2 ? 4 : 7);
      place(finial, ridgeStyle === 3 ? finish.stone : TIMBER, end * (roofWidth / 2 - 0.55), ridgeY + 0.21, 0);
    }
  }
  for (const sign of [-1, 1]) {
    const x = sign * b.w / 2;
    for (const side of [-1, 1]) {
      const rake = new THREE.BoxGeometry(0.2, 0.25, Math.hypot(rise, halfDepth));
      place(rake.rotateX(side * pitch), TIMBER, x + sign * 0.48, eave + rise / 2, side * halfDepth / 2);
    }
  }

  // The front and reverse plaques share an original sign texture. The front is
  // mounted vertically above the roof slope so the number reads at street level.
  const plaque = new THREE.MeshBasicMaterial({ map: rooftopLabel(name, finish.shutter), toneMapped: false });
  const signWidth = Math.min(8.2, b.w * 0.42);
  const signDepth = halfDepth * 0.79;
  const signBase = eave + rise * (1 - signDepth / halfDepth) + 0.07;
  const dormerWidth = signWidth + 0.50;
  const wallHeight = 1.95;
  const dormerRise = 1.17;
  const faceRoof = signBase + wallHeight;
  const roofCut = (height: number) => halfDepth - (height - eave) / Math.tan(pitch);
  const roofBack = roofCut(faceRoof);
  const ridgeBack = roofCut(faceRoof + dormerRise);
  for (const sign of [-1, 1]) {
    const center = sign * signDepth;
    const yaw = sign > 0 ? 0 : Math.PI;
    box(0, signBase + wallHeight / 2, center, dormerWidth, wallHeight, 0.19, finish.wall);
    box(0, signBase + wallHeight / 2, center + sign * 0.105, signWidth + 0.19, 1.75, 0.14, TIMBER);
    const gable = polygon([[-dormerWidth / 2, 0, 0], [dormerWidth / 2, 0, 0], [0, dormerRise, 0]], [0, 1, 2]);
    place(gable, finish.wall, 0, faceRoof, center + sign * 0.096, yaw);
    box(0, faceRoof + dormerRise * 0.45, center + sign * 0.13, 0.14, dormerRise * 0.88, 0.16, TIMBER);
    for (const side of [-1, 1]) {
      const x = side * dormerWidth / 2;
      const z0 = roofBack;
      const z1 = signDepth + 0.19;
      const ridgeY = faceRoof + dormerRise;
      const roof = polygon(
        [[0, ridgeY, sign * z1], [x, faceRoof, sign * z1], [x, faceRoof, sign * z0], [0, ridgeY, sign * ridgeBack]],
        side * sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2],
      );
      place(roof, tile, 0, 0, 0);
      const wall = polygon(
        [[x, signBase, center], [x, faceRoof, center], [x, faceRoof, sign * z0]],
        side * sign < 0 ? [0, 1, 2] : [0, 2, 1],
      );
      place(wall, finish.wall, 0, 0, 0);
      const rake = new THREE.BoxGeometry(Math.hypot(x, dormerRise), 0.16, 0.21).rotateZ(-side * Math.atan2(dormerRise, Math.abs(x)));
      place(rake, TIMBER, x / 2, faceRoof + dormerRise / 2, sign * z1);
    }
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(signWidth, 1.56), plaque);
    const p = toWorld(b, 0, signBase + wallHeight / 2, center + sign * 0.184);
    panel.name = name + ' roof plaque';
    panel.position.set(p.x, p.y, p.z);
    panel.rotation.y = b.rotation + yaw;
    city.scene.add(panel);
  }

  const chimneyX = b.w * (number % 2 ? 0.31 : -0.31);
  const chimneyZ = -halfDepth * 0.31;
  const chimneyBase = eave + rise * 0.63;
  box(chimneyX, chimneyBase + 0.95, chimneyZ, 0.76, 1.90, 0.76, finish.stone);
  box(chimneyX, chimneyBase + 1.56, chimneyZ, 0.93, 0.13, 0.88, TIMBER);
  box(chimneyX, chimneyBase + 1.88, chimneyZ, 0.98, 0.21, 0.98, finish.stone);
  box(chimneyX, chimneyBase + 2.001, chimneyZ, 0.56, 0.042, 0.56, TIMBER);

  const frontZ = b.d / 2;
  box(0, 2.94, frontZ + 0.17, 2.25, 0.25, 0.34, TIMBER);
  box(0, 2.97, frontZ + 0.346, 1.88, 0.065, 0.025, finish.shutter);
  for (const sign of [-1, 1]) {
    box(sign * 0.97, 1.46, frontZ + 0.14, 0.21, 2.92, 0.34, TIMBER);
    box(sign * 1.56, 2.53, frontZ + 0.21, 0.075, 0.075, 0.44, TIMBER);
    box(sign * 1.56, 2.39, frontZ + 0.46, 0.25, 0.34, 0.25, 'house-lantern');
    for (const y of [2.19, 2.59]) {
      place(new THREE.CylinderGeometry(0.19, 0.14, 0.095, 6), TIMBER, sign * 1.56, y, frontZ + 0.46);
    }
  }
  const doorSign = toWorld(b, 0, 3.22, frontZ + 0.25);
  city.sign(name, doorSign.x, doorSign.y, doorSign.z, 2.20, 0.34, TIMBER, b.rotation, '700 90px Georgia');
}

export function grassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6d9752';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 31; i++) {
    const radius = 21 + (i * 53) % 43;
    const x = (i * 71 + 15) % 256;
    const y = (i * 97 + 20) % 256;
    for (const dx of [-256, 0, 256]) {
      for (const dy of [-256, 0, 256]) {
        const gradient = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
        gradient.addColorStop(0, i % 2 ? '#b9c16a3d' : '#315c434f');
        gradient.addColorStop(1, '#61834500');
        ctx.fillStyle = gradient;
        ctx.fillRect(x + dx - radius, y + dy - radius, 2 * radius, 2 * radius);
      }
    }
  }
  for (let i = 0; i < 1900; i++) {
    const x = (i * 93 + Math.floor(i / 33) * 59) % 256;
    const y = (i * 73 + Math.floor(i / 57) * 17) % 256;
    ctx.fillStyle = ['#bdd38561', '#3f6b4f78', '#8fb66d92', '#76975499'][i % 4];
    ctx.fillRect(x, y, 1 + i % 2, 2 + i % 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

