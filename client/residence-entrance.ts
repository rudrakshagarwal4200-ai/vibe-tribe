import { HOUSES, houseContains, onHouseRing } from '../shared/map.ts';
import type { Door, Vec3 } from '../shared/types.ts';

export function residenceAtRing(position: Vec3, doors: readonly Door[]): Door | undefined {
  const house = HOUSES.find((candidate) => onHouseRing(position, candidate));
  return house && doors.find((door) => door.id === house.id);
}

// An indoor fallback for the latch if the crosshair misses it. Stay within the
// door opening so a nearby wall or a room on the floor above cannot trigger it.
export function residenceExitAt(position: Vec3, doors: readonly Door[]): Door | undefined {
  if (Math.abs(position.y) > 0.65) return;
  const house = HOUSES.find(({ entrance }) => Math.hypot(position.x - entrance.x, position.z - entrance.z) < 4);
  if (!house || !houseContains(house.id, position)) return;
  const door = doors.find((candidate) => candidate.id === house.id);
  if (!door) return;
  const dx = position.x - door.x, dz = position.z - door.z;
  const across = dx * Math.cos(door.rotation) - dz * Math.sin(door.rotation);
  const depth = dx * Math.sin(door.rotation) + dz * Math.cos(door.rotation);
  return Math.abs(across) <= door.width / 2 && Math.abs(depth) <= 1.8 ? door : undefined;
}

export function faceEntrance(position: Vec3, door: Door): number {
  return Math.atan2(position.x - door.x, position.z - door.z);
}
