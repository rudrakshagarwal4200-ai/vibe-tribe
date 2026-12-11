import type { Box, Vec3 } from '../shared/types.ts';

// A camera boom, car hull and one render frame of predicted travel all fit within
// this margin. Keep source order in each cell so overlapping surfaces resolve
// the same way as the authority's exhaustive list.
export class StreetColliders {
  private readonly cells = new Map<number, Box[]>();
  constructor(boxes: readonly Box[], private cell = 24, margin = 12) {
    for (const b of boxes) {
      const x0 = Math.floor((b.x - b.w / 2 - margin) / cell), x1 = Math.floor((b.x + b.w / 2 + margin) / cell);
      const z0 = Math.floor((b.z - b.d / 2 - margin) / cell), z1 = Math.floor((b.z + b.d / 2 + margin) / cell);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const key = z * 65536 + x;
        const found = this.cells.get(key);
        if (found) found.push(b); else this.cells.set(key,[b]);
      }
    }
  }
  around(position: Pick<Vec3,'x'|'z'>): readonly Box[] {
    return this.cells.get(Math.floor(position.z / this.cell) * 65536 + Math.floor(position.x / this.cell)) ?? [];
  }
}
