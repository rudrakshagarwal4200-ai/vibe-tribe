import * as THREE from 'three';
import { BRAND_ROOMS } from '../shared/showcase.ts';

export type Finish = 'lime' | 'brick' | 'timber' | 'metal' | 'glass' | 'lamp' | 'label';
export type PavilionMaterials = Record<Finish, THREE.MeshStandardMaterial>;
const program = [
  'SHARED ATELIER',
  'DEPLOYMENT LAB',
  'BROADCAST STUDIO',
  'TRAINING HALL',
  'CLUB LOGGIA',
  'FOCUS PAVILION',
  'PORTFOLIO GALLERY',
  'TELEPHONE EXCHANGE',
  'MAKERS WORKSHOP',
  'READING ARCHIVE',
];

function surfacing(kind: 'lime' | 'brick' | 'timber' | 'metal'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const size = (canvas.width = canvas.height = 256);
  const c = canvas.getContext('2d')!;
  const data = c.createImageData(size, size);
  let seed = 937;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // Tileable lime grain, bonded brick, cut cedar and a restrained metal grain.
      // Palette lives in vertex colors so ten buildings share each finish.
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = (seed >>> 24) / 255 - 0.5;
      const row = Math.floor(y / 16);
      const tx = (x + (row % 2) * 21) % 64;
      let l = 232 + grain * 12;
      if (kind === 'brick') {
        const brick = Math.floor((x + (row % 2) * 21) / 64) % 4;
        l =
          y % 16 < 1.5 || tx < 1.5
            ? 174 + grain * 13
            : 221 + 10 * Math.sin(row * 13 + brick * 9) + grain * 20;
      } else if (kind === 'timber') {
        const wave = Math.sin((x / size) * 2 * Math.PI + Math.sin((y / size) * Math.PI * 4) * 0.18);
        l = x % 32 < 1.5 ? 146 : 219 + Math.cos(wave * 64) * 8 + grain * 8;
      } else if (kind === 'metal') {
        l = 235 + 2 * Math.cos((x * Math.PI) / 8) + grain * 5;
      }
      const i = 4 * (x + y * size);
      data.data[i] = data.data[i + 1] = data.data[i + 2] = l;
      data.data[i + 3] = 255;
    }
  c.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// One atlas, including typography drawn at native 1024 px per sign, instead
// of an individual texture, material and draw for every name and URL.
function signage(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  const tileH = canvas.height / BRAND_ROOMS.length;
  for (const [i, room] of BRAND_ROOMS.entries())
    for (const inside of [false, true]) {
      const x = inside ? 1024 : 0;
      const y = i * tileH;
      c.fillStyle = '#263333';
      c.fillRect(x, y, 1024, Math.ceil(tileH));
      c.fillStyle = room.color;
      c.fillRect(x + 4, y + 4, 112, tileH - 8);
      c.fillStyle = '#ece5ce';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '600 47px sans-serif';
      c.fillText(String(i + 1).padStart(2, '0'), x + 60, y + tileH * 0.51);
      c.textAlign = 'left';
      c.font = '600 18px sans-serif';
      c.fillStyle = '#cfbf96';
      c.fillText(inside ? 'SHOWCASE ISLAND   /   PROJECT ADDRESS' : program[i], x + 145, y + 23);
      c.fillStyle = '#fff6de';
      c.font = '600 47px sans-serif';
      c.fillText(inside ? new URL(room.url).hostname.replace(/^www\./, '') : room.name, x + 143, y + 66, 828);
    }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function pavilionMaterials(): PavilionMaterials {
  const mat = (opts: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, ...opts });
  const lime = surfacing('lime'),
    brick = surfacing('brick'),
    timber = surfacing('timber'),
    metal = surfacing('metal');
  const materials = {
    lime: mat({ map: lime, roughness: 0.88 }),
    brick: mat({ map: brick, bumpMap: brick, bumpScale: 0.011, roughness: 0.94 }),
    timber: mat({ map: timber, bumpMap: timber, bumpScale: 0.007, roughness: 0.74 }),
    metal: mat({ map: metal, roughness: 0.43, metalness: 0.48 }),
    // Actual apertures in the masonry expose the approved room beyond. Use
    // one thin pane: no transmission framebuffer or per-window reflection.
    glass: mat({
      roughness: 0.16,
      metalness: 0.26,
      envMapIntensity: 1.45,
      opacity: 0.42,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }),
    lamp: mat({ emissive: '#ffbf78', emissiveIntensity: 0.64, roughness: 0.55 }),
    label: mat({ map: signage(), roughness: 0.66, emissive: '#544833', emissiveIntensity: 0.13 }),
  };
  for (const [name, material] of Object.entries(materials)) material.name = 'Showcase / ' + name;
  return materials;
}

export function signUV(geometry: THREE.BufferGeometry, index: number, interior: boolean): void {
  const uv = geometry.getAttribute('uv');
  // Half texel gutters keep an adjacent tile out of the lettering.
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      (interior ? 0.5 : 0) + (0.001 + uv.getX(i) * 0.998) / 2,
      1 - (index + 0.012 + (1 - uv.getY(i)) * 0.976) / BRAND_ROOMS.length,
    );
}
