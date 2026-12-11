import type { RoadVehicle } from '../shared/road-vehicle.ts';
import type { Vec3 } from '../shared/types.ts';

const shortest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Interpolate the last two fixed physics poses. The mesh and chase camera share this sample. */
export class LocalVehiclePose {
  readonly sample = { x: 0, y: 0, z: 0, heading: 0 };
  private previous = { x: 0, y: 0, z: 0, heading: 0 };
  private error = { x: 0, y: 0, z: 0, heading: 0 };
  private car: string | undefined;

  beforeStep(p: Vec3, v: RoadVehicle) {
    Object.assign(this.previous, { x: p.x, y: p.y, z: p.z, heading: v.heading });
    this.car = v.car;
  }

  reconcile(from: Vec3, old: RoadVehicle | undefined, to: Vec3, next: RoadVehicle | undefined) {
    if (!next) {
      this.car = undefined;
      return;
    }
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const dh = shortest(next.heading - (old?.heading ?? next.heading));
    const e = this.error;
    // Board, teleport, and large authority corrections take effect immediately.
    if (this.car !== next.car || old?.car !== next.car ||
        Math.hypot(dx, dy, dz) > 1.25 || Math.hypot(e.x - dx, e.y - dy, e.z - dz) > 1.25 ||
        Math.abs(dh) > 0.65) {
      this.beforeStep(to, next);
      e.x = e.y = e.z = e.heading = 0;
      return;
    }
    // Rebase the previous endpoint too, then remove the small visual error over several frames.
    // This never touches the authoritative or predicted motion used for collision and interaction.
    this.previous.x += dx; this.previous.y += dy; this.previous.z += dz; this.previous.heading += dh;
    e.x -= dx; e.y -= dy; e.z -= dz; e.heading -= dh;
  }

  at(p: Vec3, v: RoadVehicle, alpha: number, dt: number) {
    const a = Math.max(0, Math.min(1, alpha)), decay = Math.exp(-18 * dt);
    if (this.car !== v.car) this.reconcile(p, undefined, p, v);
    const s = this.sample, b = this.previous, e = this.error;
    s.x = b.x + (p.x - b.x) * a + (e.x *= decay);
    s.y = b.y + (p.y - b.y) * a + (e.y *= decay);
    s.z = b.z + (p.z - b.z) * a + (e.z *= decay);
    s.heading = b.heading + shortest(v.heading - b.heading) * a + (e.heading *= decay);
    return s;
  }
}
