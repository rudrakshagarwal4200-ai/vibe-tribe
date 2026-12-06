import { insideBuilding } from '../shared/map.ts';
import { roadClear, roadVehicleKind, roadVehicleSpec, vehicleFits } from '../shared/road-vehicle.ts';
import type { Box, Player } from '../shared/types.ts';

export function boardVehicle(
  player: Player,
  car: string,
  boxes: readonly Box[],
  kind = roadVehicleKind(car),
): boolean {
  const heading = (player.yaw + Math.PI) % (2 * Math.PI);
  if (
    player.vehicle ||
    player.deadUntil ||
    player.arrestedUntil ||
    !player.grounded ||
    Math.abs(player.y) > 0.12 ||
    insideBuilding(player) ||
    !vehicleFits(player.x, player.z, heading, boxes, kind)
  )
    return false;
  player.vehicle = { car, heading, speed: 0, lights: true, ...(kind === 'car' ? {} : { kind }) };
  player.vx = player.vy = player.vz = 0;
  player.crouch = false;
  player.emote = null;
  return true;
}

export function exitVehicle(player: Player, boxes: readonly Box[], force = false): boolean {
  const vehicle = player.vehicle;
  if (!vehicle) return false;
  if (!force && Math.abs(vehicle.speed) > 0.8) return false;
  const { width } = roadVehicleSpec(roadVehicleKind(vehicle.car, vehicle.kind));
  const dx = Math.cos(vehicle.heading) * width;
  const dz = -Math.sin(vehicle.heading) * width;
  for (const side of [-1, 1]) {
    const x = player.x + dx * side;
    const z = player.z + dz * side;
    if (!roadClear(x, z, 0.46, boxes)) continue;
    Object.assign(player, { x, z });
    break;
  }
  player.vehicle = null;
  player.vx = player.vy = player.vz = 0;
  return true;
}
