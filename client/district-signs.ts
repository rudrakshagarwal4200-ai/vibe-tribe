import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function paintLabel(ctx: CanvasRenderingContext2D, text: string, background: string, foreground: string,
  width: number, height: number, font: string): void {
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = foreground;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, width - 24, height - 24);
  ctx.globalAlpha = 1;
  ctx.fillStyle = foreground;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font;
  ctx.fillText(text, width / 2, height / 2 + 3, width - 58);
}

const column = 1024, gutter = 4, limit = 2048;
type Sign = {
  text: string; background: string; font: string; w: number; h: number; unlit: boolean; pose: THREE.Object3D;
};
type Page = { used: [number, number]; tiles: Tile[] };
type Tile = { x: number; y: number; height: number; signs: Sign[] };
const zone = ({ x, y, z }: THREE.Vector3) => y > 52 ? 'summit' :
  Math.abs(x) > 131 ? (x > 0 ? 'east' : 'west') : Math.abs(z) > 131 ? (z > 0 ? 'south' : 'north') : 'town';

/** All fixed signage is drawn once. Keep the mutable door/owner and NPC labels independent. */
export class DistrictSigns {
  private readonly pending: Sign[] = [];

  add(text: string, x: number, y: number, z: number, w: number, h: number, background: string,
    rotation: number, font: string, unlit: boolean): THREE.Object3D {
    const pose = new THREE.Object3D();
    pose.position.set(x, y, z);
    pose.rotation.y = rotation;
    this.pending.push({ text, background, font, w, h, unlit, pose });
    return pose;
  }

  flush(scene: THREE.Scene): void {
    const pages: Page[] = [], tiles = new Map<string, Tile>();
    this.pending.sort((a, b) => zone(a.pose.position).localeCompare(zone(b.pose.position)));
    for (const sign of this.pending) {
      const height = Math.max(1, Math.min(limit - 2 * gutter, Math.round(column * sign.h / sign.w)));
      const key = JSON.stringify([sign.text, sign.background, sign.font, height]);
      let tile = tiles.get(key);
      if (!tile) {
        const slotHeight = height + 2 * gutter;
        let page = pages.find(({ used }) => Math.min(...used) + slotHeight <= limit);
        if (!page) { page = { used: [0, 0], tiles: [] }; pages.push(page); }
        const lane = page.used[0] <= page.used[1] ? 0 : 1;
        tile = { x: column * lane, y: page.used[lane], height, signs: [] };
        page.used[lane] += slotHeight;
        page.tiles.push(tile);
        tiles.set(key, tile);
      }
      tile.signs.push(sign);
    }
    this.pending.length = 0;
    for (const { used, tiles } of pages) {
      const canvas = document.createElement('canvas');
      canvas.width = used[1] ? 2 * column : column;
      // WebGL 2 permits mipmaps for non-power-of-two textures: no unused final rows.
      canvas.height = Math.max(...used);
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      const batches = new Map<string, { unlit: boolean; parts: THREE.BufferGeometry[] }>();
      for (const tile of tiles) {
        const first = tile.signs[0], inner = column - 2 * gutter;
        ctx.fillStyle = first.background;
        ctx.fillRect(tile.x, tile.y, column, tile.height + 2 * gutter);
        ctx.save();
        ctx.translate(tile.x + gutter, tile.y + gutter);
        ctx.scale(inner / column, 1);
        ctx.beginPath();
        ctx.rect(0, 0, column, tile.height);
        ctx.clip();
        paintLabel(ctx, first.text, first.background, '#e4dfcb', column, tile.height, first.font);
        ctx.restore();
        for (const sign of tile.signs) {
          const geometry = new THREE.PlaneGeometry(sign.w, sign.h), uv = geometry.getAttribute('uv');
          for (let i = 0; i < uv.count; i++) {
            uv.setXY(i, (tile.x + gutter + inner * uv.getX(i)) / canvas.width,
              1 - (tile.y + gutter + tile.height * (1 - uv.getY(i))) / canvas.height);
          }
          // The runway markings, for example, are laid flat after sign() returns.
          sign.pose.updateMatrix();
          geometry.applyMatrix4(sign.pose.matrix);
          const key = zone(sign.pose.position) + (sign.unlit ? '/unlit' : '/lit');
          let batch = batches.get(key);
          if (!batch) { batch = { unlit: sign.unlit, parts: [] }; batches.set(key, batch); }
          batch.parts.push(geometry);
        }
      }
      let lit: THREE.MeshStandardMaterial | undefined, unlit: THREE.MeshBasicMaterial | undefined;
      for (const [key, batch] of batches) {
        const material = batch.unlit ? (unlit ??= new THREE.MeshBasicMaterial({ map: texture })) :
          (lit ??= new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 }));
        const geometry = mergeGeometries(batch.parts);
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = 'District signs / ' + key;
        mesh.userData.signCount = batch.parts.length;
        mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
        scene.add(mesh);
        for (const part of batch.parts) part.dispose();
      }
    }
  }
}
