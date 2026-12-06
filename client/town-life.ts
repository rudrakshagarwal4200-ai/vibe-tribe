import * as THREE from 'three';
import { eyes } from '../shared/movement.ts';
import {
  TOWN_INTERACT_RADIUS,
  TOWN_NPCS,
  townNpcAimHeight,
  townNpcActive,
  townNpcPose,
  withinTownNpcReach,
  type TownNpc,
} from '../shared/town-life.ts';
import type { Box, Vec3 } from '../shared/types.ts';
import { labelTexture } from './world.ts';

type Form = 'box' | 'round' | 'cloth' | 'cap';
type Size = [number, number, number];
type Palette = { skin: string; hair: string; coat: string; trim: string; lining: string; boots: string };
type Piece = { form: Form; node: THREE.Object3D; color: THREE.Color };
type Limb = { hip: THREE.Object3D; knee: THREE.Object3D; arm: THREE.Object3D };
type NpcVisual = { npc: TownNpc; body: THREE.Object3D; pieces: Piece[]; limbs: Limb[]; label: THREE.Sprite };

const PALETTES: Record<TownNpc['style'], Palette> = {
  mayor: {
    skin: '#b77d59',
    hair: '#d4c1a8',
    coat: '#833955',
    trim: '#e3ae55',
    lining: '#3e293f',
    boots: '#3c3034',
  },
  dentist: {
    skin: '#d49b73',
    hair: '#5d392e',
    coat: '#e4dbc2',
    trim: '#34746d',
    lining: '#3c6662',
    boots: '#433a32',
  },
  reception: {
    skin: '#975b41',
    hair: '#35242d',
    coat: '#3f9286',
    trim: '#f2e2bd',
    lining: '#315958',
    boots: '#3d3333',
  },
  nurse: {
    skin: '#e7b99a',
    hair: '#813e28',
    coat: '#5285ab',
    trim: '#f6e8cc',
    lining: '#424763',
    boots: '#3c3035',
  },
  runner: {
    skin: '#a66c4b',
    hair: '#4d3630',
    coat: '#ac572f',
    trim: '#e7b660',
    lining: '#503f45',
    boots: '#50352c',
  },
  weaver: {
    skin: '#d69a71',
    hair: '#51302d',
    coat: '#57499e',
    trim: '#ef9678',
    lining: '#393557',
    boots: '#403124',
  },
  gardener: {
    skin: '#8b583e',
    hair: '#322726',
    coat: '#547649',
    trim: '#e5b456',
    lining: '#425b45',
    boots: '#4e3727',
  },
};

const BODY_DISTANCE_SQUARED = 72 ** 2;
const LABEL_DISTANCE_SQUARED = 12 ** 2;

export class TownLife {
  private readonly visuals: NpcVisual[];
  private readonly groups: Record<Form, THREE.InstancedMesh>;
  private readonly shadows: THREE.InstancedMesh;
  private readonly shadowTransform = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    this.visuals = TOWN_NPCS.map(makeNpcVisual);
    const material = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    const batch = (form: Form, geometry: THREE.BufferGeometry) => {
      const count = this.visuals.reduce(
        (total, { pieces }) => total + pieces.filter((piece) => piece.form === form).length,
        0,
      );
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return mesh;
    };
    this.groups = {
      box: batch('box', new THREE.BoxGeometry()),
      round: batch('round', new THREE.IcosahedronGeometry(0.5, 1)),
      cloth: batch('cloth', new THREE.CylinderGeometry(0.41, 0.52, 1, 7, 1)),
      cap: batch('cap', new THREE.CylinderGeometry(0.5, 0.5, 1, 9, 1)),
    };
    this.shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2).scale(0.35, 1, 0.25),
      new THREE.MeshBasicMaterial({ color: '#292220', transparent: true, opacity: 0.24, depthWrite: false }),
      this.visuals.length,
    );
    this.shadows.count = 0;
    this.shadows.frustumCulled = false;
    this.shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(...Object.values(this.groups), this.shadows, ...this.visuals.map(({ label }) => label));
  }

  update(time: number, camera: Vec3): void {
    const batches = Object.values(this.groups);
    for (const batch of batches) batch.count = 0;
    this.shadows.count = 0;

    for (const { npc, body, pieces, limbs, label } of this.visuals) {
      if (!townNpcActive(npc, time)) {
        label.visible = false;
        continue;
      }
      const pose = townNpcPose(npc, time);
      const distanceSquared = (pose.x - camera.x) ** 2 + (pose.y - camera.y) ** 2 + (pose.z - camera.z) ** 2;
      label.visible = distanceSquared < LABEL_DISTANCE_SQUARED;
      if (distanceSquared > BODY_DISTANCE_SQUARED) continue;

      if (label.visible) label.position.set(pose.x, pose.y + townNpcAimHeight(npc) + 0.59, pose.z);
      const walking = Boolean(npc.patrol);
      const dancing = npc.event?.kind === 'party';
      const beat = time / 260 + pose.x;
      const bounce = walking ? 0.036 * Math.abs(Math.sin(pose.stride)) : dancing ? 0.09 * Math.abs(Math.sin(beat)) : 0;
      body.position.set(pose.x, pose.y + bounce, pose.z);
      body.rotation.y = pose.heading + (dancing ? Math.sin(beat) * 0.32 : 0);

      if (walking) {
        const swing = Math.sin(pose.stride);
        for (let index = 0; index < limbs.length; index++) {
          const { hip, knee, arm } = limbs[index];
          const step = index === 0 ? swing : -swing;
          hip.rotation.x = 0.48 * step;
          knee.rotation.x = 0.55 * Math.max(0, -step);
          arm.rotation.x = -0.35 * step;
        }
      }
      if (dancing) for (const [index, { arm }] of limbs.entries()) {
        arm.rotation.x = -0.6 - 0.5 * Math.sin(beat + index * Math.PI);
      }

      body.updateMatrixWorld(true);
      for (const { form, node, color } of pieces) {
        const batch = this.groups[form];
        batch.setMatrixAt(batch.count, node.matrixWorld);
        batch.setColorAt(batch.count, color);
        batch.count++;
      }
      this.shadowTransform.makeTranslation(pose.x, pose.y + 0.006, pose.z);
      this.shadows.setMatrixAt(this.shadows.count++, this.shadowTransform);
    }

    for (const batch of batches) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  target(visitor: Vec3 & { crouch?: boolean }, look: Vec3, time: number, colliders: Box[]): TownNpc | null {
    const from = eyes(visitor);
    let best: TownNpc | null = null;
    let bestScore = 0.78;
    for (const npc of TOWN_NPCS) {
      if (!townNpcActive(npc, time)) continue;
      const pose = townNpcPose(npc, time);
      const dx = pose.x - from.x;
      const dz = pose.z - from.z;
      if (dx * dx + dz * dz > TOWN_INTERACT_RADIUS ** 2) continue;
      const dy = pose.y + townNpcAimHeight(npc) - from.y;
      const length = Math.hypot(dx, dy, dz);
      const score = length < 0.12 ? 1 : (dx * look.x + dy * look.y + dz * look.z) / length;
      if (score <= bestScore || !withinTownNpcReach(npc, pose, visitor, colliders)) continue;
      best = npc;
      bestScore = score;
    }
    return best;
  }
}

function makeNpcVisual(npc: TownNpc): NpcVisual {
  const palette = PALETTES[npc.style];
  const body = new THREE.Object3D();
  const pieces: Piece[] = [];
  const limbs: Limb[] = [];
  const seated = npc.style === 'mayor';
  const head = seated ? 1.29 : 1.61;
  const waist = seated ? 0.53 : 0.82;

  function group(parent: THREE.Object3D, position: Size) {
    const node = new THREE.Object3D();
    node.position.set(...position);
    parent.add(node);
    return node;
  }

  function piece(form: Form, color: string, position: Size, size: Size, parent = body) {
    const node = group(parent, position);
    node.scale.set(...size);
    pieces.push({ form, node, color: new THREE.Color(color) });
    return node;
  }

  piece('cloth', palette.coat, [0, waist + 0.22, 0], [0.55, 0.57, 0.35]);
  piece('cloth', palette.lining, [0, waist - 0.02, 0], [0.56, 0.21, 0.37]);
  piece('cloth', '#493733', [0, waist + 0.065, 0], [0.56, 0.075, 0.365]);
  piece('box', palette.trim, [0, waist + 0.065, 0.19], [0.072, 0.065, 0.024]);
  piece('round', palette.skin, [0, head - 0.16, 0], [0.14, 0.2, 0.15]);
  piece('round', palette.hair, [0, head + 0.04, -0.033], [0.35, 0.39, 0.33]);
  piece('round', palette.skin, [0, head, 0.033], [0.31, 0.35, 0.29]);
  piece('round', palette.skin, [0, head - 0.023, 0.167], [0.073, 0.078, 0.07]);

  for (const side of [-1, 1]) {
    piece('round', palette.skin, [side * 0.147, head - 0.025, 0.025], [0.068, 0.1, 0.075]);
    piece('box', '#362b2a', [side * 0.065, head + 0.022, 0.162], [0.034, 0.021, 0.012]);
    const hip = group(body, [side * 0.126, waist - 0.04, 0]);
    const knee = group(hip, [0, -0.35, 0]);
    const arm = group(body, [side * 0.255, waist + 0.42, 0]);
    piece('round', palette.coat, [side * 0.012, -0.085, 0], [0.18, 0.26, 0.24], arm);
    piece('cloth', palette.coat, [side * 0.035, -0.24, 0.015], [0.135, 0.25, 0.15], arm);
    piece('cap', palette.trim, [side * 0.036, -0.35, 0.015], [0.14, 0.048, 0.15], arm);
    piece('round', palette.skin, [side * 0.036, -0.405, 0.026], [0.12, 0.12, 0.13], arm);
    piece('cloth', palette.lining, [0, -0.169, 0], [0.192, 0.375, 0.22], hip);
    const bootDrop = seated ? 0.42 : 0.36;
    piece('cloth', palette.boots, [0, -bootDrop / 2, 0], [0.157, bootDrop + 0.035, 0.165], knee);
    piece('round', palette.boots, [0, -bootDrop, 0.07], [0.18, 0.14, 0.29], knee);
    if (seated) {
      hip.rotation.x = -Math.PI / 2;
      knee.rotation.x = Math.PI / 2;
      arm.rotation.x = -0.51;
    }
    limbs.push({ hip, knee, arm });
  }

  if (seated) {
    const oak = '#67472e';
    piece('box', oak, [0, 0.43, -0.08], [0.67, 0.13, 0.66]);
    piece('box', '#874253', [0, 0.507, -0.075], [0.62, 0.072, 0.56]);
    piece('box', oak, [0, 0.92, -0.365], [0.62, 0.95, 0.12]);
    piece('box', '#895c3e', [0, 1.401, -0.365], [0.7, 0.098, 0.155]);
    piece('box', '#893e57', [0, 1.0, -0.296], [0.53, 0.63, 0.036]);
    for (const side of [-1, 1]) {
      piece('box', oak, [side * 0.277, 0.21, 0.19], [0.085, 0.42, 0.083]);
      piece('box', oak, [side * 0.277, 0.21, -0.33], [0.085, 0.42, 0.083]);
      piece('box', oak, [side * 0.326, 0.67, -0.033], [0.11, 0.083, 0.59]);
      piece('box', oak, [side * 0.326, 0.55, 0.22], [0.09, 0.24, 0.09]);
    }
    piece('cap', palette.coat, [0, head + 0.191, -0.02], [0.37, 0.125, 0.34]);
    piece('cap', palette.trim, [0, head + 0.139, -0.018], [0.39, 0.041, 0.365]);
    piece('round', palette.trim, [0, waist + 0.318, 0.18], [0.13, 0.13, 0.047]);
  } else if (npc.style === 'dentist' || npc.style === 'reception' || npc.style === 'nurse') {
    piece('cap', palette.trim, [0, head + 0.142, -0.03], [0.36, 0.055, 0.32]);
    piece('cloth', palette.coat, [0, head + 0.192, -0.037], [0.35, 0.12, 0.31]);
    piece('box', palette.trim, [0.103, waist + 0.322, 0.157], [0.086, 0.088, 0.035]);
    const mark = npc.style === 'dentist' ? '#f7ebc9' : '#417571';
    piece('box', mark, [0.103, waist + 0.321, 0.178], [0.018, 0.053, 0.009]);
    piece('box', mark, [0.103, waist + 0.322, 0.179], [0.052, 0.018, 0.009]);
  } else if (npc.style === 'gardener') {
    piece('cap', palette.trim, [0, head + 0.12, -0.02], [0.59, 0.05, 0.51]);
    piece('cloth', '#a77c41', [0, head + 0.19, -0.025], [0.38, 0.14, 0.35]);
    piece('box', '#ae7643', [0.14, waist + 0.17, 0.158], [0.19, 0.24, 0.083]);
  } else {
    piece('round', palette.trim, [0, head + 0.142, -0.055], [0.42, 0.21, 0.38]);
    piece('box', '#8a593c', [0.103, waist + 0.29, 0.183], [0.054, 0.48, 0.028]).rotation.z = -0.67;
    piece('box', '#8a593c', [0.292, waist + 0.15, -0.02], [0.19, 0.27, 0.25]);
    piece('box', palette.trim, [0.292, waist + 0.23, 0.105], [0.118, 0.04, 0.033]);
  }

  const texture = labelTexture(
    (npc.quest === 'giver' ? '!  ' : npc.quest === 'contact' ? '◆  ' : '') + npc.name + ' · ' + npc.role,
    '#322a30',
    '#fff1ca',
    768,
    144,
    'bold 54px sans-serif',
  );
  const label = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }),
  );
  label.scale.set(2.38, 0.445, 1);
  label.visible = false;
  return { npc, body, pieces, limbs, label };
}
