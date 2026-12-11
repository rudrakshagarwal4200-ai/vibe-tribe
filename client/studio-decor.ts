import * as THREE from 'three';
import { studioLayoutBoxes, studioPlacement, studioProposalColliders, type StudioRoom, type StudioDecor } from '../shared/vibe-studio.ts';
import type { Block } from '../shared/types.ts';
import { studioFurniture } from './studio-furniture.ts';
import { showcaseKit } from '../shared/showcase-interiors.ts';

type SceneRoom = Pick<StudioRoom, 'house' | 'proposal'>;

export class StudioDecorScene {
  private readonly items = new Map<string, { key: string; root: THREE.Group }>();
  private readonly layout = new THREE.Group();
  private layoutKey = '';
  private published: readonly StudioRoom[] = [];
  private preview?: SceneRoom;
  private previewKey?: string;
  colliders: Block[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.layout);
  }

  setRooms(rooms: readonly StudioRoom[]): void {
    this.published = rooms;
    this.colliders = rooms.flatMap(({ house, proposal }) => studioProposalColliders(house, proposal));
    this.renderRooms();
  }

  setPreview(room?: SceneRoom): void {
    const key = room && JSON.stringify(room);
    if (key === this.previewKey) return;
    this.preview = room;
    this.previewKey = key;
    this.renderRooms();
  }

  private renderRooms(): void {
    const preview = this.preview;
    const rooms = preview ? [...this.published.filter(({ house }) => house !== preview.house), preview] : this.published;
    this.setLayout(rooms);
    const nextKeys = new Set<string>();
    for (const room of rooms) for (const item of room.proposal.decor) {
      const key = `${room.house}:${item.slot}`;
      nextKeys.add(key);
      const signature = JSON.stringify([item.kind, item.label, item.color]);
      const prior = this.items.get(key);
      if (prior?.key === signature) continue;
      if (prior) this.remove(key, prior.root);
      const placement = studioPlacement(room.house, item.slot);
      if (!placement) continue;
      const root = this.make(item);
      root.position.set(placement.x, placement.y, placement.z);
      root.rotation.y = placement.rotation;
      this.scene.add(root);
      this.items.set(key, { key: signature, root });
    }
    for (const [key, { root }] of this.items) if (!nextKeys.has(key)) this.remove(key, root);
  }

  private setLayout(rooms: readonly SceneRoom[]): void {
    const layouts = rooms.filter((room) => room.proposal.layout?.length);
    const key = JSON.stringify(layouts.map(({ house, proposal }) => [house, proposal.layout]));
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    for (const child of [...this.layout.children]) {
      const mesh = child as THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
      mesh.removeFromParent();
    }
    const geometry = layouts.flatMap(({ house, proposal }) =>
      studioLayoutBoxes(house, showcaseKit(house, proposal.layout)?.extra ?? proposal.layout!));
    if (!geometry.length) return;
    const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 }), geometry.length);
    const transform = new THREE.Object3D();
    const color = new THREE.Color();
    geometry.forEach((box, index) => {
      transform.position.set(box.x, box.y, box.z);
      transform.scale.set(box.w, box.h, box.d);
      transform.updateMatrix();
      blocks.setMatrixAt(index, transform.matrix);
      blocks.setColorAt(index, color.set(box.material));
    });
    this.layout.add(blocks);
  }

  private remove(key: string, root: THREE.Group): void {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const material = object.material as THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    });
    root.removeFromParent();
    this.items.delete(key);
  }

  private make(item: StudioDecor): THREE.Group {
    const root = new THREE.Group();
    root.name = 'room-decor:' + item.slot;
    if (item.kind === 'sofa' || item.kind === 'armchair' || item.kind === 'bed' || item.kind === 'dining-table' || item.kind === 'desk') {
      root.add(studioFurniture(item.kind, item.color));
      return root;
    }
    const color = new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.69 });
    const dark = new THREE.MeshStandardMaterial({ color: '#263530', roughness: 0.85 });
    const brass = new THREE.MeshStandardMaterial({ color: '#d4ac6d', roughness: 0.57, metalness: 0.12 });
    const glow = new THREE.MeshStandardMaterial({ color: '#efcf89', emissive: '#d8aa62', emissiveIntensity: 0.75 });
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      root.add(mesh);
      return mesh;
    };
    const box = (w: number, h: number, d: number, m: THREE.Material, y: number, x = 0, z = 0) =>
      add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
    if (item.kind === 'plant') {
      add(new THREE.CylinderGeometry(0.28, 0.19, 0.36, 9), color, 0, 0.18, 0);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        const leaf = add(new THREE.IcosahedronGeometry(0.24, 0), i % 2 ? color : dark, Math.cos(angle) * 0.18, 0.48 + i * 0.035, Math.sin(angle) * 0.18);
        leaf.scale.set(1, 1.9, 0.65);
        leaf.rotation.set(0.42, angle, 0.31);
      }
    } else if (item.kind === 'lamp') {
      add(new THREE.CylinderGeometry(0.23, 0.29, 0.08, 8), dark, 0, 0.04, 0);
      add(new THREE.CylinderGeometry(0.036, 0.045, 1.08, 8), brass, 0, 0.58, 0);
      add(new THREE.CylinderGeometry(0.18, 0.31, 0.29, 8, 1, true), color, 0, 1.18, 0);
      add(new THREE.SphereGeometry(0.14, 8, 5), glow, 0, 1.12, 0);
    } else if (item.kind === 'shelf') {
      for (const x of [-0.32, 0.32]) box(0.065, 1.37, 0.38, dark, 0.69, x);
      for (const y of [0.14, 0.57, 0.98, 1.36]) box(0.71, 0.048, 0.39, color, y);
      for (let i = 0; i < 6; i++) box(0.06, 0.2 + (i % 3) * 0.04, 0.19, i % 2 ? brass : color, 0.71, -0.24 + i * 0.085, 0.03);
    } else if (item.kind === 'sign') {
      box(0.56, 0.04, 0.34, dark, 0.04);
      box(0.08, 1.02, 0.07, brass, 0.53);
      box(0.78, 0.42, 0.07, color, 1.07);
    } else {
      box(0.65, 1.03, 0.47, color, 0.54);
      box(0.71, 0.49, 0.41, dark, 1.16);
      box(0.56, 0.33, 0.033, glow, 1.17, 0, 0.22);
    }
    if (item.label && (item.kind === 'sign' || item.kind === 'terminal')) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 96;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#233732';
      context.fillRect(0, 0, 256, 96);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = 'bold 34px sans-serif';
      context.fillStyle = '#fff0c9';
      context.fillText(item.label, 128, 48, 231);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const title = new THREE.MeshStandardMaterial({ map, roughness: 0.8, emissive: '#272e28' });
      add(new THREE.PlaneGeometry(item.kind === 'sign' ? 0.71 : 0.51, 0.25), title, 0, item.kind === 'sign' ? 1.07 : 1.17, item.kind === 'sign' ? 0.04 : 0.244);
    }
    for (const material of [color, dark, brass, glow]) if (!root.children.some((mesh) => mesh instanceof THREE.Mesh && mesh.material === material)) material.dispose();
    return root;
  }
}
