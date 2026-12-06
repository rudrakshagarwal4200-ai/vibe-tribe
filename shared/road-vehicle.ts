import { worldDeckContains } from './sky-district.ts';
import { FUEL_METRES_PER_UNIT, FULL_TANK, SHARE_BICYCLE, type RoadService } from './roadside.ts';
import type { Box, Input, Motion } from './types.ts';

export type RoadVehicleKind = 'car' | 'bike' | 'scooter';

export interface RoadVehicle {
  car: string;
  kind?: RoadVehicleKind;
  heading: number;
  speed: number;
  lights: boolean;
  fuel?: number;
  service?: RoadService;
  towSide?: -1 | 1;
}

type PlanarMotion = Pick<Motion, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'grounded'>;

const carSpec = {
  radius: 0.93,
  axle: 0.92,
  width: 1.54,
  speed: 14,
  reverse: 5,
  acceleration: 7.5,
  steering: 1.5,
};
const bikeSpec = {
  radius: 0.41,
  axle: 0.57,
  width: 0.84,
  speed: 8.5,
  reverse: 2,
  acceleration: 5.5,
  steering: 2.25,
};
const scooterSpec = {
  radius: 0.43,
  axle: 0.54,
  width: 0.9,
  speed: 10.5,
  reverse: 3,
  acceleration: 7,
  steering: 1.95,
};

export function roadVehicleKind(car: string, kind?: RoadVehicleKind): RoadVehicleKind {
  if (kind) return kind;
  if (car === 'npc-bike' || car === SHARE_BICYCLE) return 'bike';
  if (car === 'npc-scooter') return 'scooter';
  return 'car';
}

export function roadVehicleSpec(kind: RoadVehicleKind) {
  if (kind === 'bike') return bikeSpec;
  if (kind === 'scooter') return scooterSpec;
  return carSpec;
}

export function roadClear(x: number, z: number, radius: number, boxes: readonly Box[]): boolean {
  return (
    worldDeckContains(x, z, radius) &&
    !boxes.some(
      (box) =>
        box.y + box.h / 2 > 0.1 &&
        box.y - box.h / 2 < 1.65 &&
        Math.abs(x - box.x) < box.w / 2 + radius &&
        Math.abs(z - box.z) < box.d / 2 + radius,
    )
  );
}

export function vehicleFits(
  x: number,
  z: number,
  heading: number,
  boxes: readonly Box[],
  kind: RoadVehicleKind = 'car',
): boolean {
  const { axle, radius } = roadVehicleSpec(kind);
  const dx = Math.sin(heading) * axle;
  const dz = Math.cos(heading) * axle;
  return (
    roadClear(x, z, radius, boxes) &&
    roadClear(x - dx, z - dz, radius, boxes) &&
    roadClear(x + dx, z + dz, radius, boxes)
  );
}

export function driveVehicle(
  position: PlanarMotion,
  vehicle: RoadVehicle,
  input: Pick<Input, 'forward' | 'right' | 'jump'>,
  dt: number,
  boxes: readonly Box[],
): void {
  const kind = roadVehicleKind(vehicle.car, vehicle.kind);
  const spec = roadVehicleSpec(kind);
  if (vehicle.service) {
    vehicle.speed = 0;
    position.vx = position.vy = position.vz = 0;
    return;
  }
  const fuel = vehicle.fuel ?? FULL_TANK;
  const throttle = input.jump || (kind === 'car' && fuel <= 0) ? 0 : input.forward;
  const target = throttle > 0 ? throttle * spec.speed : throttle * spec.reverse;
  const braking = input.jump || vehicle.speed * target < 0;
  const acceleration = braking ? 24 : throttle ? spec.acceleration : 5;
  vehicle.speed +=
    Math.sign(target - vehicle.speed) * Math.min(acceleration * dt, Math.abs(target - vehicle.speed));
  const steering = Math.sign(vehicle.speed) * Math.min(1, Math.abs(vehicle.speed) / 3);
  const heading = (vehicle.heading - input.right * steering * spec.steering * dt) % (2 * Math.PI);
  const dx = Math.sin(heading) * vehicle.speed;
  const dz = Math.cos(heading) * vehicle.speed;
  const x = position.x + dx * dt;
  const z = position.z + dz * dt;
  if (vehicleFits(x, z, heading, boxes, kind)) {
    vehicle.heading = heading;
    Object.assign(position, { x, y: 0, z, vx: dx, vy: 0, vz: dz, grounded: true });
    if (kind === 'car' && throttle) vehicle.fuel = Math.max(0, fuel - Math.abs(vehicle.speed) * dt / FUEL_METRES_PER_UNIT);
  } else {
    vehicle.speed = 0;
    position.vx = position.vy = position.vz = 0;
  }
}
