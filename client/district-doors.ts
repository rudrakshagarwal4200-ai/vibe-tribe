import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { houseFor } from '../shared/map.ts';
import type { Door } from '../shared/types.ts';
import { paintLabel } from './district-signs.ts';

const tileWidth = 512, tileHeight = 128, pad = 4, pageLimit = 64;
type Batch = {
  panel: THREE.InstancedMesh; glass: THREE.InstancedMesh; handles: THREE.InstancedMesh;
  labels: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; columns: number; dirty: boolean; textDirty: boolean;
};
type Hinge = {
  batch: Batch; i: number; x: number; y: number; z: number; w: number; h: number; heading: number;
  angle: number; target: number; textKey?: string;
};

/** A full map page is four meshes. Hinges, panel size, the two brass handles
 * and the outward-facing lettering on both sides retain their own transforms. */
export class DistrictDoors {
  private readonly hinges = new Map<string, Hinge>();
  private readonly batches: Batch[] = [];
  private readonly panelPaint = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  private readonly transform = new THREE.Matrix4();
  constructor(private scene: THREE.Scene, private windowMaterial: THREE.Material, private handleMaterial: THREE.Material) {}

  setDoors(doors: readonly Door[]): void {
    if (this.hinges.size !== doors.length || doors.some(d => !this.hinges.has(d.id))) this.rebuild(doors);
    for (const d of doors) {
      const h = this.hinges.get(d.id)!;
      h.target = d.open ? -Math.PI * 0.48 : 0;
      const text = houseFor(d.id) ? (d.owner ? 'Occupied · ' + (d.ownerName || 'Resident') : 'Available to occupy') :
        d.group ? d.name : d.public ? 'Shared entrance' : d.name;
      const key = (d.owner ? '1/' : '0/') + text;
      if (key === h.textKey) continue;
      h.textKey = key;
      const { batch, i } = h;
      const left = (i % batch.columns) * tileWidth, top = Math.floor(i / batch.columns) * tileHeight;
      const bg = d.owner ? '#394c40' : '#d0c9b0';
      batch.ctx.fillStyle = bg;
      batch.ctx.fillRect(left, top, tileWidth, tileHeight);
      batch.ctx.save();
      batch.ctx.translate(left + pad, top + pad);
      batch.ctx.scale((tileWidth - pad * 2) / tileWidth, (tileHeight - pad * 2) / tileHeight);
      paintLabel(batch.ctx, text, bg, d.owner ? '#e3ddc5' : '#39473f', tileWidth, tileHeight, 'bold 36px sans-serif');
      batch.ctx.restore();
      batch.textDirty = true;
    }
    for (const b of this.batches) if (b.textDirty) {
      b.labels.material.map!.needsUpdate = true;
      b.textDirty = false;
    }
  }

  animate(dt: number): void {
    for (const h of this.hinges.values()) {
      if (h.angle === h.target) continue;
      const next = THREE.MathUtils.damp(h.angle, h.target, 12, dt);
      h.angle = Math.abs(next - h.target) < 0.0001 ? h.target : next;
      this.pose(h);
    }
    for (const b of this.batches) if (b.dirty) {
      for (const mesh of [b.panel, b.glass, b.handles, b.labels]) mesh.instanceMatrix.needsUpdate = true;
      b.dirty = false;
    }
  }

  private rebuild(doors: readonly Door[]): void {
    for (const b of this.batches) {
      for (const mesh of [b.panel, b.glass, b.handles, b.labels]) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      b.panel.geometry.dispose(); // glass and handles share this unit box
      b.labels.geometry.dispose();
      b.labels.material.map!.dispose();
      b.labels.material.dispose();
    }
    this.hinges.clear();
    this.batches.length = 0;
    const color = new THREE.Color(), min = new THREE.Vector3(), max = new THREE.Vector3();
    for (let start = 0; start < doors.length; start += pageLimit) {
      const slice = doors.slice(start, start + pageLimit);
      const box = new THREE.BoxGeometry(), count = slice.length;
      const canvas = document.createElement('canvas'), columns = Math.min(4, count);
      canvas.width = tileWidth * columns;
      canvas.height = tileHeight * Math.ceil(count / columns);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      const paint = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
      paint.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 doorUV;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = doorUV.xy + vMapUv * doorUV.zw;');
      };
      paint.customProgramCacheKey = () => 'vibe-door-atlas-v1';
      const front = new THREE.PlaneGeometry(1.23, 0.31).translate(0, 0, 0.102);
      const back = new THREE.PlaneGeometry(1.23, 0.31).rotateY(Math.PI).translate(0, 0, -0.102);
      const plates = mergeGeometries([front, back]);
      front.dispose(); back.dispose();
      const uv = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      plates.setAttribute('doorUV', uv);
      const batch: Batch = {
        panel: new THREE.InstancedMesh(box, this.panelPaint, count),
        glass: new THREE.InstancedMesh(box, this.windowMaterial, count),
        handles: new THREE.InstancedMesh(box, this.handleMaterial, count * 2),
        labels: new THREE.InstancedMesh(plates, paint, count),
        canvas, ctx: canvas.getContext('2d')!, columns, dirty: true, textDirty: false,
      };
      batch.panel.castShadow = batch.panel.receiveShadow = true;
      const bounds = new THREE.Box3();
      slice.forEach((d, i) => {
        const y = d.y ?? 0, r = d.width * 1.5 + 0.35;
        bounds.expandByPoint(min.set(d.x - r, y, d.z - r));
        bounds.expandByPoint(max.set(d.x + r, y + Math.max(d.height, 2.5), d.z + r));
        const h: Hinge = {
          batch, i, w: d.width, h: d.height, x: d.x - Math.cos(d.rotation) * d.width / 2, y,
          z: d.z + Math.sin(d.rotation) * d.width / 2, heading: d.rotation, angle: 0, target: 0,
        };
        this.hinges.set(d.id, h);
        this.pose(h);
        batch.panel.setColorAt(i, color.set(d.group ? '#526768' : '#636954'));
        uv.setXYZW(i, ((i % columns) * tileWidth + pad) / canvas.width,
          1 - ((Math.floor(i / columns) + 1) * tileHeight - pad) / canvas.height,
          (tileWidth - pad * 2) / canvas.width, (tileHeight - pad * 2) / canvas.height);
      });
      for (const [name, mesh] of Object.entries({ panels: batch.panel, glass: batch.glass, handles: batch.handles, labels: batch.labels })) {
        mesh.name = 'District doors / ' + name;
        mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // A moving door's default box would otherwise be cached only in its initial pose.
        mesh.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
        this.scene.add(mesh);
      }
      this.batches.push(batch);
    }
  }

  private pose(h: Hinge): void {
    const a = h.heading + h.angle, c = Math.cos(a), s = Math.sin(a), b = h.batch;
    const at = (mesh: THREE.InstancedMesh, i: number, dx: number, dy: number, dz: number,
      sx: number, sy: number, sz: number) => {
      this.transform.set(c*sx, 0, s*sz, h.x + c*dx + s*dz, 0, sy, 0, h.y + dy,
        -s*sx, 0, c*sz, h.z - s*dx + c*dz, 0, 0, 0, 1);
      mesh.setMatrixAt(i, this.transform);
    };
    at(b.panel, h.i, h.w/2, h.h/2, 0, h.w, h.h, 0.17);
    at(b.glass, h.i, h.w/2, 1.91, 0, h.w-0.24, 1.1, 0.185);
    at(b.handles, h.i*2, h.w-0.19, 1.05, -0.14, 0.18, 0.035, 0.035);
    at(b.handles, h.i*2+1, h.w-0.19, 1.05, 0.14, 0.18, 0.035, 0.035);
    at(b.labels, h.i, h.w/2, 1.3, 0, 1, 1, 1);
    b.dirty = true;
  }
}
