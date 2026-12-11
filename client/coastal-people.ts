import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { WalkStyle } from './gait.ts';

const looks = ['marin', 'sol', 'nia', 'rei', 'rory'] as const;
type Look = (typeof looks)[number];
const loaded = new Map<Look, THREE.Group>();
let startup: Promise<void> | undefined;

export function preloadResidents() {
  return (startup ??= (async () => {
    const loader = new GLTFLoader();
    await Promise.all(
      looks.map(async (look) => {
        try {
          const { scene } = await loader.loadAsync('/coastal/people/' + look + '.glb');
          scene.traverse((object) => {
            if (object instanceof THREE.SkinnedMesh) {
              // Templates, vertex buffers and their texture atlases are shared.
              object.userData.residentGeometry = true;
              object.frustumCulled = false;
              object.castShadow = true;
              object.receiveShadow = true;
            }
          });
          loaded.set(look, scene);
        } catch {
          console.warn('The resident model ' + look + ' could not be loaded.');
        }
      }),
    );
  })());
}

// The guides beside the fountain should be recognizable at a glance.
const squareResidents = new Map<string, Look>([
  ['square-host', 'nia'],
  ['meetup-host', 'rei'],
  ['gardener', 'sol'],
  ['weaver', 'marin'],
]);

function lookFor(id: string, suited: boolean): Look {
  if (suited) return 'rory';
  const local = squareResidents.get(id);
  if (local) return local;
  let hash = 5381;
  for (const char of id) hash = (Math.imul(hash, 33) ^ char.charCodeAt(0)) >>> 0;
  return looks[hash % (looks.length - 1)];
}

type PersonPose = {
  time: number;
  phase?: number;
  style?: WalkStyle;
  stride?: number;
  strafe?: number;
  crouch?: number;
  jump?: number;
  head?: number;
  seated?: boolean;
  dance?: boolean;
  arms?: [number, number, number, number, number, number];
};

const sides = ['l', 'r'] as const;
const euler = new THREE.Euler();
const rot = new THREE.Quaternion();
const a = new THREE.Vector3();
const b = new THREE.Vector3();

export class ResidentRig {
  readonly root: THREE.Object3D;
  private readonly bones = new Map<string, THREE.Bone>();
  private readonly armRest: THREE.Quaternion[] = [];
  private readonly elbowRest: THREE.Quaternion[] = [];
  private readonly elbowAxes: THREE.Vector3[] = [];
  private readonly level: number;

  constructor(template: THREE.Group, outfit: number, shadows: boolean) {
    this.root = clone(template);
    this.root.name = 'Coastal resident';
    this.root.traverse((o) => {
      if (o instanceof THREE.Bone) this.bones.set(o.name, o);
      if (o instanceof THREE.SkinnedMesh) {
        o.castShadow = shadows;
        if (outfit & 1 && !Array.isArray(o.material) && o.material.name === 'outfit') {
          o.material = o.material.clone();
          (o.material as THREE.MeshStandardMaterial).color.set('#ffab96');
          o.userData.residentMaterial = true;
        }
      }
    });
    this.level = this.bone('pelvis').position.y;
    for (const [i, side] of sides.entries()) {
      const sign = i ? 1 : -1;
      const down = a.set(sign * 0.18, -1, 0.07).normalize();
      const shoulderLine = b.copy(this.bone('lowerarm_' + side).position).normalize();
      const rest = new THREE.Quaternion().setFromUnitVectors(shoulderLine, down);
      this.armRest.push(rest);
      const inverseRest = rest.clone().invert();
      this.elbowAxes.push(new THREE.Vector3(1, 0, 0).applyQuaternion(inverseRest));
      const forearmLine = b
        .copy(this.bone('hand_' + side).position)
        .normalize()
        .applyQuaternion(rest);
      const relaxed = a.set(sign * 0.01, -1, -0.17).normalize();
      this.elbowRest.push(
        new THREE.Quaternion()
          .setFromUnitVectors(forearmLine, relaxed)
          .premultiply(inverseRest)
          .multiply(rest),
      );
    }
    if (outfit & 2) this.addShades();
  }

  private bone(name: string) {
    return this.bones.get(name)!;
  }

  private addShades() {
    const head = this.bone('head');
    const frame = new THREE.MeshStandardMaterial({ color: '#1f3639', metalness: 0.28, roughness: 0.43 });
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.059, 0.025, 0.012), frame);
      lens.position.set(side * 0.034, 0.098, -0.103);
      lens.rotation.y = side * 0.16;
      head.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.005, 0.009), frame);
    bridge.position.set(0, 0.104, -0.104);
    head.add(bridge);
  }

  pose({
    time,
    phase = 0,
    style,
    stride = 0,
    strafe = 0,
    crouch = 0,
    jump = 0,
    head = 0,
    seated = false,
    dance = false,
    arms,
  }: PersonPose) {
    const breath = Math.sin(time * 2.15);
    const pelvis = this.bone('pelvis');
    const step = Math.cos(phase) * stride;
    const movement = Math.min(1, Math.hypot(stride, strafe));
    pelvis.position.y = this.level + breath * 0.005 + Math.abs(step) * 0.016 - (seated ? 0.3 : crouch * 0.31);
    pelvis.rotation.set(
      -crouch * 0.18,
      dance ? Math.sin(time * 6.7) * 0.15 : step * 0.19,
      step * 0.065 * (style?.sway ?? 1) + strafe * 0.055,
    );
    this.bone('spine_01').rotation.set(
      0.08 + crouch * 0.49 + Math.abs(stride) * 0.13,
      -step * 0.24,
      -step * 0.06 - strafe * 0.05,
    );
    this.bone('spine_03').rotation.set(
      (seated ? -0.09 : 0) + breath * 0.022,
      -step * 0.09,
      dance ? breath * 0.12 : 0,
    );
    this.bone('head').rotation.set(
      head * 0.63 - crouch * 0.18,
      Math.sin(time * 1.1) * 0.08 * (1 - Math.abs(stride)),
      0,
    );

    for (const [i, side] of sides.entries()) {
      const sign = i ? -1 : 1;
      const cycle = phase + i * Math.PI;
      const lift = Math.max(0, -Math.sin(cycle)) * movement;
      const swing = Math.cos(cycle) * stride * (1 - crouch * 0.5) * (style?.reach ?? 1);
      const thigh = this.bone('thigh_' + side);
      const calf = this.bone('calf_' + side);
      const hipAngle = seated ? 1.47 : 0.06 + 0.48 * swing + 1.02 * crouch + 0.39 * jump;
      const calfAngle = seated ? -1.4 : -0.06 - 0.6 * lift - 1.52 * crouch - 0.58 * jump;
      thigh.rotation.set(hipAngle, 0, -strafe * Math.cos(cycle) * 0.19);
      calf.rotation.x = calfAngle;
      this.bone('foot_' + side).rotation.x = -hipAngle - calfAngle + lift * 0.12;
      const advance = dance ? 0.85 + Math.sin(time * 7 + i * 3.14) * 0.43 : -step * sign * 0.47 * (style?.arm ?? 1);
      const armPitch = arms?.[i * 3] ?? (seated ? 0.55 : advance);
      const armRoll = arms?.[i * 3 + 2] ?? (dance ? sign * 0.36 : 0);
      const elbowPitch = arms?.[i * 3 + 1] ?? (seated ? 0.85 : dance ? 1.1 : 0.06 + lift * 0.4);
      const upper = this.bone('upperarm_' + side);
      const elbow = this.bone('lowerarm_' + side);
      upper.quaternion.copy(rot.setFromEuler(euler.set(armPitch, 0, armRoll))).multiply(this.armRest[i]);
      rot.setFromAxisAngle(this.elbowAxes[i], elbowPitch);
      elbow.quaternion.copy(rot).multiply(this.elbowRest[i]);
    }
  }
}

export function residentRig(
  id: string,
  options: { suited?: boolean; wardrobe?: number; shadows?: boolean } = {},
) {
  const look = lookFor(id, Boolean(options.suited));
  const template = loaded.get(look);
  return template ? new ResidentRig(template, options.wardrobe ?? 0, options.shadows ?? true) : undefined;
}
