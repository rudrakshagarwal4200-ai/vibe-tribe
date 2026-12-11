import { insideBuilding } from '../shared/map.ts';
import { roadVehicleKind, roadVehicleSpec, vehicleFits } from '../shared/road-vehicle.ts';
import { FULL_TANK, GAS_STATIONS, gasStationAt } from '../shared/roadside.ts';
import type { Box, Player, Vec3 } from '../shared/types.ts';

type Job =
  | { kind: 'pump'; fullSince?: number }
  | { kind: 'tow'; started: number };

const PUMP_PER_SECOND = 20;
const SPILL_DELAY = 1000;
const TOW_HOOK_MS = 1500;
const TOW_RIDE_MS = 4300;

export function validRoadFuel(value: unknown): value is Record<string, number> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length <= 240 &&
    Object.entries(value).every(([key, fuel]) =>
      /^[a-z0-9_-]{1,72}$/i.test(key) && typeof fuel === 'number' && Number.isFinite(fuel) &&
      fuel >= 0 && fuel <= FULL_TANK);
}

export class RoadsideService {
  private jobs = new Map<string, Job>();

  constructor(
    private residents: ReadonlyMap<string, Player>,
    private notify: (id: string, text: string, tone?: 'success' | 'error') => void,
  ) {}

  cancel(player: Player): void {
    this.jobs.delete(player.id);
    if (player.vehicle) {
      delete player.vehicle.service;
      delete player.vehicle.towSide;
    }
  }

  togglePump(player: Player): string | undefined {
    const car = player.vehicle;
    const job = this.jobs.get(player.id);
    if (job?.kind === 'pump') {
      this.cancel(player);
      return;
    }
    if (job || !car || roadVehicleKind(car.car, car.kind) !== 'car')
      return 'Sit in your car to use the gas pump.';
    if (!gasStationAt(player.x, player.z) || Math.abs(car.speed) > 0.65)
      return 'Park in a marked Gas bay first.';
    this.jobs.set(player.id, { kind: 'pump' });
    car.service = 'fueling';
    car.speed = 0;
  }

  callTow(player: Player, now: number, boxes: readonly Box[]): string | undefined {
    const car = player.vehicle;
    if (!car || roadVehicleKind(car.car, car.kind) !== 'car') return 'Sit in your car to call a tow.';
    if (this.jobs.has(player.id)) return 'Roadside assistance is already active.';
    if ((car.fuel ?? FULL_TANK) > 0 || Math.abs(car.speed) > 0.65) return 'Towing is available once your car runs out of gas and stops.';
    if (gasStationAt(player.x, player.z)) return 'You’re already at a Gas bay.';
    if (!this.gasBay(player, boxes)) return 'All Gas bays are busy. Try again in a moment.';
    const angle = car.heading;
    const side = vehicleFits(player.x + Math.sin(angle) * 3.8, player.z + Math.cos(angle) * 3.8, angle, boxes)
      ? 1 : -1;
    this.jobs.set(player.id, { kind: 'tow', started: now });
    car.towSide = side;
    car.service = 'tow-attach';
    car.speed = 0;
  }

  isTowing(player: Player): boolean {
    return this.jobs.get(player.id)?.kind === 'tow';
  }

  step(player: Player, now: number, dt: number, boxes: readonly Box[]): void {
    const job = this.jobs.get(player.id);
    const car = player.vehicle;
    if (!job) return;
    if (!car || player.deadUntil || player.arrestedUntil) {
      this.cancel(player);
      return;
    }
    if (job.kind === 'pump') {
      if (!gasStationAt(player.x, player.z)) {
        this.cancel(player);
        this.notify(player.id, 'Gas pump shut off.');
        return;
      }
      car.fuel = Math.min(FULL_TANK, (car.fuel ?? FULL_TANK) + dt * PUMP_PER_SECOND);
      if (car.fuel >= FULL_TANK) {
        job.fullSince ??= now;
        car.service = now - job.fullSince >= SPILL_DELAY ? 'spilling' : 'full';
      }
      return;
    }
    if (now - job.started < TOW_HOOK_MS) return;
    car.service = 'towing';
    if (now - job.started < TOW_RIDE_MS) {
      const side = car.towSide ?? 1;
      const dx = Math.sin(car.heading) * side;
      const dz = Math.cos(car.heading) * side;
      const x = player.x + dx * dt * 1.6;
      const z = player.z + dz * dt * 1.6;
      if (vehicleFits(x, z, car.heading, boxes) && vehicleFits(x + dx * 3.8, z + dz * 3.8, car.heading, boxes))
        Object.assign(player, { x, z });
      return;
    }
    const destination = this.gasBay(player, boxes);
    this.cancel(player);
    if (!destination) {
      this.notify(player.id, 'All Gas bays are busy. Call again when a bay is clear.', 'error');
      return;
    }
    Object.assign(player, destination, { vx: 0, vy: 0, vz: 0, grounded: true });
    car.heading = 0;
    this.notify(player.id, 'Tow complete. Use the Gas pump before driving away.', 'success');
  }

  private gasBay(player: Player, boxes: readonly Box[]): Vec3 | undefined {
    const nearby = [...this.residents.values()].filter((p) => p.id !== player.id && Math.abs(p.y) < 2);
    const towed = roadVehicleSpec('car'); // A towed car always parks facing +Z.
    const stations = [...GAS_STATIONS].sort((a, b) =>
      Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
    for (const station of stations) {
      for (const offset of [0, -2.8, 2.8]) {
        const position = { x: station.x, y: 0, z: station.z + offset };
        if (insideBuilding(position) || !vehicleFits(position.x, position.z, 0, boxes)) continue;
        if (nearby.some((p) => {
          const dx = Math.abs(p.x - position.x), dz = Math.abs(p.z - position.z);
          if (dx * dx + dz * dz < 3.1 ** 2) return true;
          if (!p.vehicle) return false;
          const { axle, radius } = roadVehicleSpec(roadVehicleKind(p.vehicle.car, p.vehicle.kind));
          // Enclose both vehicles' axle collision boxes in the drop-off plane.
          return dx < towed.radius + radius + Math.abs(Math.sin(p.vehicle.heading)) * axle &&
            dz < towed.axle + towed.radius + radius + Math.abs(Math.cos(p.vehicle.heading)) * axle;
        })) continue;
        return position;
      }
    }
  }
}
