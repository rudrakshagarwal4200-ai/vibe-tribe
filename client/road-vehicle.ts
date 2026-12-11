import * as THREE from 'three';
import { createCarFactory, type RoadModel } from './car-model.ts';
import { makeSmallRoadVehicle } from './small-road-vehicle.ts';
import type { Vec3 } from '../shared/types.ts';
import { roadVehicleKind, type RoadVehicle } from '../shared/road-vehicle.ts';
import { RoadsideEffects } from './roadside-scene.ts';

const colors = ['#e2a362', '#72c6bd', '#7890bd', '#a97798', '#d5cbb3', '#739a65'];
type VehicleVisual = RoadModel & {
  car: string; roadside: RoadsideEffects;
  from: THREE.Vector3; to: THREE.Vector3; fromYaw: number; toYaw: number;
  age: number; interval: number;
};
const angleBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class DistrictVehicles {
  private visuals = new Map<string, VehicleVisual>();
  private hint = document.createElement('p');
  private chaseYaw = 0;
  private chaseCar = '';

  constructor(
    private scene: THREE.Scene,
    private createCar: ReturnType<typeof createCarFactory>,
  ) {
    this.hint.className = 'road-vehicle-hint';
    this.hint.textContent = '↑ ↓ Speed · ← → Steer · or WASD · Space Brake · L Lights · G Exit';
    this.hint.hidden = true;
    document.body.append(this.hint);
  }

  showControls(driving: boolean): void {
    this.hint.hidden = !driving;
    if (!driving) this.chaseCar = '';
  }

  /** Dampen turns between fixed simulation ticks while retaining the collision-tested camera boom. */
  cameraHeading(vehicle: RoadVehicle, heading: number, dt: number): number {
    if (this.chaseCar !== vehicle.car) { this.chaseCar = vehicle.car; this.chaseYaw = heading; }
    this.chaseYaw += angleBetween(this.chaseYaw, heading) * (1 - Math.exp(-8 * dt));
    return this.chaseYaw;
  }

  update(id: string, position: Vec3, vehicle: RoadVehicle | null | undefined, dt: number, localHeading?: number): THREE.Object3D | undefined {
    const known = this.visuals.get(id);
    if (known && known.car !== vehicle?.car) {
      known.exterior.removeFromParent();
      known.roadside.clear();
      known.dispose?.();
      this.visuals.delete(id);
    }
    if (!vehicle) return;
    let visual = this.visuals.get(id);
    if (!visual) {
      const color = [...vehicle.car].reduce(
        (hash, letter) => (hash + letter.charCodeAt(0)) % colors.length,
        0,
      );
      const kind = roadVehicleKind(vehicle.car, vehicle.kind);
      const model =
        kind === 'car'
          ? this.createCar(colors[color])
          : makeSmallRoadVehicle(kind === 'scooter', colors[color]);
      visual = { ...model, car: vehicle.car, roadside: new RoadsideEffects(this.scene),
        from: new THREE.Vector3().copy(position), to: new THREE.Vector3().copy(position),
        fromYaw: vehicle.heading, toYaw: vehicle.heading, age: 0, interval: 1 / 30 };
      visual.exterior.position.copy(position);
      visual.exterior.rotation.y = vehicle.heading;
      this.visuals.set(id, visual);
      this.scene.add(visual.exterior);
    }
    const current = visual.exterior.position;
    const jump = current.distanceToSquared(position) > 36;
    const priorX = current.x, priorZ = current.z;
    // The local physics presenter already interpolated this pose. Remote snapshots
    // still need interpolation; feeding the local pose through it again lags the chase camera.
    const heading = localHeading ?? vehicle.heading;
    if (localHeading !== undefined || jump) {
      current.copy(position); visual.from.copy(position); visual.to.copy(position);
      visual.exterior.rotation.y = visual.fromYaw = visual.toYaw = heading;
      visual.age = 0;
    } else if (!visual.to.equals(position) || visual.toYaw !== vehicle.heading) {
      // Interpolate the two actual poses instead of guessing the next one through a wall or a deck edge.
      visual.interval = visual.age > 0.16 ? 1 / 30 : THREE.MathUtils.clamp(visual.age, 1 / 60, 0.12);
      visual.age = 0; visual.from.copy(current); visual.to.copy(position);
      visual.fromYaw = visual.exterior.rotation.y; visual.toYaw = vehicle.heading;
    }
    visual.age += dt;
    const t = Math.min(visual.age / visual.interval, 1);
    current.lerpVectors(visual.from, visual.to, t);
    const yaw = visual.fromYaw + angleBetween(visual.fromYaw, visual.toYaw) * t;
    visual.exterior.rotation.y = yaw;
    const travel = jump ? 0 : (current.x - priorX) * Math.sin(yaw) + (current.z - priorZ) * Math.cos(yaw);
    visual.animate(vehicle.speed, vehicle.steer ?? 0, vehicle.braking ?? false, travel, dt);
    visual.lights(vehicle.lights);
    visual.roadside.update(current, vehicle, dt);
    return visual.exterior;
  }

  prune(ids: ReadonlySet<string>): void {
    for (const id of this.visuals.keys()) if (!ids.has(id)) this.update(id, { x: 0, y: 0, z: 0 }, null, 0);
  }
}
