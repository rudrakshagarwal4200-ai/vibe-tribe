import * as THREE from 'three';
import { createCarFactory } from './car-model.ts';
import { makeSmallRoadVehicle } from './small-road-vehicle.ts';
import type { Vec3 } from '../shared/types.ts';
import { roadVehicleKind, type RoadVehicle } from '../shared/road-vehicle.ts';
import { RoadsideEffects } from './roadside-scene.ts';

const colors = ['#e2a362', '#72c6bd', '#7890bd', '#a97798', '#d5cbb3', '#739a65'];
type VehicleVisual = ReturnType<ReturnType<typeof createCarFactory>> & {
  dispose?: () => void;
  roll?: (speed: number, dt: number) => void;
  car: string;
  roadside: RoadsideEffects;
};

export class DistrictVehicles {
  private visuals = new Map<string, VehicleVisual>();
  private hint = document.createElement('p');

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
  }

  update(id: string, position: Vec3, vehicle: RoadVehicle | null | undefined, dt: number, localHeading?: number): void {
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
      visual = { ...model, car: vehicle.car, roadside: new RoadsideEffects(this.scene) };
      visual.exterior.position.copy(position);
      visual.exterior.rotation.y = vehicle.heading;
      this.visuals.set(id, visual);
      this.scene.add(visual.exterior);
    }
    // Local presentation already interpolates fixed simulation steps and corrects snapshots.
    const ease = localHeading !== undefined ? 1 : 1 - Math.exp(-23 * dt);
    const current = visual.exterior.position;
    if (current.distanceToSquared(position) > 36) current.copy(position);
    current.set(
      THREE.MathUtils.lerp(current.x, position.x, ease),
      THREE.MathUtils.lerp(current.y, position.y, ease),
      THREE.MathUtils.lerp(current.z, position.z, ease),
    );
    const delta = (localHeading ?? vehicle.heading) - visual.exterior.rotation.y;
    visual.exterior.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * ease;
    visual.lights(vehicle.lights);
    visual.roll?.(vehicle.speed, dt);
    visual.roadside.update(current, vehicle, dt);
  }

  prune(ids: ReadonlySet<string>): void {
    for (const id of this.visuals.keys()) if (!ids.has(id)) this.update(id, { x: 0, y: 0, z: 0 }, null, 0);
  }
}
