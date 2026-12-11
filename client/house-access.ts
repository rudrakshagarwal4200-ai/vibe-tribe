import { canEnterHouse, houseContains, houseFor } from '../shared/map.ts';
import type { Door, Player, Vec3 } from '../shared/types.ts';

export function houseDoorGuidance(
  player: Pick<Player, 'id' | 'admin'>,
  position: Vec3,
  door: Door,
  now: number,
) {
  if (!houseFor(door.id) || canEnterHouse(player, door, now) || houseContains(door.id, position)) return;
  return door.owner
    ? 'Use the entrance ring to request entry.'
    : 'Use the entrance ring to occupy this house.';
}
