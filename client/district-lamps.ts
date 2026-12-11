import * as THREE from 'three';
import type { Vec3 } from '../shared/types.ts';

const fadeStartSq = 64;
const fadeEndSq = 250;
const radius = Math.sqrt(fadeEndSq);
const cellSize = 16;
const cell = (value: number) => Math.floor(value / cellSize);
const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
const empty: readonly THREE.Vector3[] = [];

/** Warm fixtures come up before sunset and fade through sunrise on the district clock. */
export function districtLampStrength(fraction: number): number {
  const dusk = THREE.MathUtils.smoothstep(fraction, 0.285, 0.485);
  const lateNight = 1 - THREE.MathUtils.smoothstep(fraction, 0.96, 1.14);
  const dawn = 1 - THREE.MathUtils.smoothstep(fraction + 1, 0.96, 1.14);
  return 0.11 + 0.89 * (dusk * lateNight + dawn);
}

/** Static fixtures share two unshadowed lights, or one at low quality. */
export class DistrictLamps {
  private readonly cells = new Map<string, THREE.Vector3[]>();
  private readonly lastFocus = new THREE.Vector3(Infinity, Infinity, Infinity);
  private readonly lastCell = new THREE.Vector3(Infinity, Infinity, Infinity);
  private nearby: readonly THREE.Vector3[] = empty;
  private readonly lights: [THREE.PointLight, THREE.PointLight];
  private firstFade = 0;
  private secondFade = 0;

  constructor(scene: THREE.Scene) {
    const light = () => new THREE.PointLight('#ffe4b3', 0, 7.7, 2);
    this.lights = [light(), light()];
    scene.add(...this.lights);
  }

  add(x: number, y: number, z: number): void {
    const position = new THREE.Vector3(x, y, z);
    // Each camera cell gets a short list; the exact distance check handles its corners.
    for (let cx = cell(x - radius); cx <= cell(x + radius); cx++)
      for (let cy = cell(y - radius); cy <= cell(y + radius); cy++)
        for (let cz = cell(z - radius); cz <= cell(z + radius); cz++) {
          const id = key(cx, cy, cz);
          const bucket = this.cells.get(id);
          if (bucket) bucket.push(position);
          else this.cells.set(id, [position]);
        }
    this.lastCell.x = this.lastFocus.x = Infinity;
  }

  setQuality(high: boolean): void {
    // Keep the shader's light count stable as the player walks between fixtures.
    this.lights[1].visible = high;
  }

  update(focus: Vec3, strength: number): void {
    if (!this.lastFocus.equals(focus)) {
      this.lastFocus.copy(focus);
      const x = cell(focus.x), y = cell(focus.y), z = cell(focus.z);
      if (this.lastCell.x !== x || this.lastCell.y !== y || this.lastCell.z !== z) {
        this.lastCell.set(x, y, z);
        this.nearby = this.cells.get(key(x, y, z)) ?? empty;
      }
      let d1 = fadeEndSq, d2 = fadeEndSq;
      let first: THREE.Vector3 | undefined, second: THREE.Vector3 | undefined;
      for (const fixture of this.nearby) {
        const d = fixture.distanceToSquared(focus);
        if (d < d1) {
          d2 = d1; second = first;
          d1 = d; first = fixture;
        } else if (d < d2) {
          d2 = d; second = fixture;
        }
      }
      if (first) this.lights[0].position.copy(first);
      if (second) this.lights[1].position.copy(second);
      this.firstFade = 1 - THREE.MathUtils.smoothstep(d1, fadeStartSq, fadeEndSq);
      this.secondFade = 1 - THREE.MathUtils.smoothstep(d2, fadeStartSq, fadeEndSq);
    }
    this.lights[0].intensity = 26 * strength * this.firstFade;
    this.lights[1].intensity = this.lights[1].visible ? 26 * strength * this.secondFade : 0;
  }
}
