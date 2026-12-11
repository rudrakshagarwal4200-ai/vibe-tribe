import type { BRAND_ROOMS } from '../shared/showcase.ts';
import type { Box } from '../shared/types.ts';

type Room = (typeof BRAND_ROOMS)[number];
export type ExhibitWall = 'rear' | 'left' | 'right';

export function showcaseDisplayFace(room: Room, wall: ExhibitWall = 'rear') {
  const side = wall === 'left' ? -1 : wall === 'right' ? 1 : 0;
  const width = Math.min(5.7, room.width * 0.57);
  return {
    x: room.x + side * room.front * (room.width / 2 - 0.46),
    y: room.y + 2.18,
    z: room.z + room.front * (side ? -room.depth * 0.15 : -room.depth / 2 + 0.46),
    nx: -side * room.front,
    front: side ? 0 : room.front,
    width,
    height: (width * 352) / 768,
  };
}

/** Give an approved tall backdrop or cabinet its own space. Pick the least obstructed wall
 * without moving the author's furniture or changing the buildable room. Once per layout. */
export function chooseExhibitWall(room: Room, solids: readonly Box[]): ExhibitWall {
  const overlap = (offset: number, size: number, span: number) =>
    Math.max(0, Math.min(offset + size / 2, span / 2) - Math.max(offset - size / 2, -span / 2));
  const obstruction = (wall: ExhibitWall) => {
    const f = showcaseDisplayFace(room, wall);
    let area = 0;
    for (const b of solids) {
      const dx = b.x - f.x,
        dz = b.z - f.z;
      const intoRoom = dx * f.nx + dz * f.front,
        thickness = f.nx ? b.w : b.d;
      if (intoRoom + thickness / 2 < -0.07 || intoRoom - thickness / 2 > 2.4) continue;
      area +=
        overlap(dx * f.front - dz * f.nx, f.nx ? b.d : b.w, f.width) * overlap(b.y - f.y, b.h, f.height);
    }
    return area;
  };
  let best: ExhibitWall = 'rear',
    score = obstruction(best);
  if (score > 0.35)
    for (const wall of ['left', 'right'] as const) {
      const next = obstruction(wall);
      if (next + 0.3 < score) {
        best = wall;
        score = next;
      }
    }
  return best;
}
