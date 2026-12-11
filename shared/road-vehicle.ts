import { worldDeckContains } from './sky-district.ts';
import { FUEL_METRES_PER_UNIT, FULL_TANK, SHARE_BICYCLE, type RoadService } from './roadside.ts';
import type { Box, Input, Motion } from './types.ts';

export type RoadVehicleKind = 'car' | 'bike' | 'scooter';

export interface RoadVehicle {
  car: string;
  kind?: RoadVehicleKind;
  heading: number;
  speed: number;
  /** Actual front wheel angle, in radians toward local +X. Older snapshots omit it. */
  steer?: number;
  braking?: boolean;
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
  acceleration: 6.1,
  wheelbase: 2.06,
  lock: 0.57,
  lateralGrip: 7.2,
  rolling: 0.85,
  brake: 12.5,
};
const bikeSpec = {
  radius: 0.41,
  axle: 0.57,
  width: 0.84,
  speed: 8.5,
  reverse: 2,
  acceleration: 5.5,
  wheelbase: 1.14,
  lock: 0.59,
  lateralGrip: 4.3,
  rolling: 1.05,
  brake: 8,
};
const scooterSpec = {
  radius: 0.43,
  axle: 0.54,
  width: 0.9,
  speed: 10.5,
  reverse: 3,
  acceleration: 7,
  wheelbase: 1.08,
  lock: 0.53,
  lateralGrip: 5,
  rolling: 0.95,
  brake: 9,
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
  if (!worldDeckContains(x, z, radius) || !worldDeckContains(x - dx, z - dz, radius)
    || !worldDeckContains(x + dx, z + dz, radius)) return false;
  // The same three footprint probes as roadClear, with a single broad-phase walk.
  for (const b of boxes) {
    if (b.y + b.h * 0.5 <= 0.1 || b.y - b.h * 0.5 >= 1.65) continue;
    const rx = x - b.x, rz = z - b.z;
    const w = b.w * 0.5 + radius, d = b.d * 0.5 + radius;
    if (Math.abs(rx) >= w + Math.abs(dx) || Math.abs(rz) >= d + Math.abs(dz)) continue;
    if ((Math.abs(rx) < w && Math.abs(rz) < d)
      || (Math.abs(rx + dx) < w && Math.abs(rz + dz) < d)
      || (Math.abs(rx - dx) < w && Math.abs(rz - dz) < d)) return false;
  }
  return true;
}

const toward = (from: number, to: number, by: number) => from + Math.max(-by, Math.min(by, to - from));
const unit = (n: number) => Math.max(-1, Math.min(1, n));

/** Bicycle geometry: full parking lock at a crawl and a bounded cornering load at road speed. */
export function steeringLimit(kind: RoadVehicleKind, speed: number): number {
  const { lock, wheelbase, lateralGrip } = roadVehicleSpec(kind);
  return Math.atan(1 / (1 / Math.tan(lock) + speed * speed / (wheelbase * lateralGrip)));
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
    vehicle.steer = 0;
    vehicle.braking = true;
    position.vx = position.vy = position.vz = 0;
    return;
  }
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  const steps = Math.ceil(Math.min(dt, 0.25) * 30);
  const h = Math.min(dt, 0.25) / steps;
  for (let i = 0; i < steps; i++) {
    const fuel = vehicle.fuel ?? FULL_TANK;
    const stalled = kind === 'car' && fuel <= 0;
    const pedal = unit(input.forward);
    const throttle = stalled ? 0 : pedal;
    const previous = vehicle.speed;
    const speed = Math.abs(previous);
    const opposing = previous * pedal < 0;
    vehicle.braking = Boolean(input.jump || opposing);
    // W/S first brakes to a stop before engaging the other direction. Space never reverses.
    if (vehicle.braking || stalled) {
      vehicle.speed = toward(previous, 0, (stalled && !vehicle.braking ? 5 : spec.brake) * h);
    } else if (throttle) {
      const top = throttle > 0 ? spec.speed : spec.reverse;
      const motor = spec.acceleration * (throttle < 0 ? 0.62 : 1) * (1 - 0.63 * Math.min(1, speed / top));
      vehicle.speed = toward(previous, throttle * top, motor * h);
    } else {
      vehicle.speed = toward(previous, 0, (spec.rolling + 0.007 * speed * speed) * h);
    }
    const oldSteer = vehicle.steer ?? 0;
    const limit = steeringLimit(kind, vehicle.speed);
    const target = -unit(input.right) * limit;
    const steer = toward(oldSteer, target, (target === 0 ? 2.8 : 1.85) * h);
    vehicle.steer = steer;
    const travel = (previous + vehicle.speed) * 0.5 * h;
    if (!travel) {
      position.vx = position.vy = position.vz = 0;
      continue;
    }
    const turn = travel * Math.tan((oldSteer + steer) * 0.5) / spec.wheelbase;
    const mid = vehicle.heading + turn * 0.5;
    const heading = (vehicle.heading + turn) % (2 * Math.PI);
    const x = position.x + Math.sin(mid) * travel;
    const z = position.z + Math.cos(mid) * travel;
    if (!vehicleFits(x, z, heading, boxes, kind)) {
      vehicle.speed = 0;
      position.vx = position.vy = position.vz = 0;
      break;
    }
    vehicle.heading = heading;
    position.x = x; position.y = 0; position.z = z;
    position.vx = Math.sin(heading) * vehicle.speed; position.vy = 0; position.vz = Math.cos(heading) * vehicle.speed;
    position.grounded = true;
    if (kind === 'car' && throttle && !vehicle.braking) vehicle.fuel = Math.max(0, fuel - Math.abs(travel) / FUEL_METRES_PER_UNIT);
  }
}
