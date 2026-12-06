import * as THREE from 'three';
import { createCarFactory } from './car-model.ts';
import { ISLAND_TRAFFIC } from '../shared/island-venues.ts';

function roadLoop(x: number, z: number, reverse: boolean, offsetX = 0, offsetZ = 0, turn = 4.5): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const corners = [
    [-x, -z],
    [x, -z],
    [x, z],
    [-x, z],
  ];
  if (reverse) corners.reverse();
  const points = corners.map(([x, z]) => new THREE.Vector3(offsetX + x, 0.025, offsetZ + z));
  const edge = (from: THREE.Vector3, towards: THREE.Vector3) =>
    from.clone().add(towards.clone().sub(from).normalize().multiplyScalar(turn));
  points.forEach((corner, index) => {
    const previous = points[(index + 3) % 4];
    const next = points[(index + 1) % 4];
    const out = edge(corner, next);
    path.add(new THREE.QuadraticBezierCurve3(edge(corner, previous), corner, out));
    path.add(new THREE.LineCurve3(out, edge(next, corner)));
  });
  return path;
}

export class RoadTraffic {
  private fleets: { route: THREE.CurvePath<THREE.Vector3>; cars: THREE.Group[]; speed: number; x: number; z: number }[];
  private next = new THREE.Vector3();

  constructor(scene: THREE.Scene, car = createCarFactory()) {
    const colors = ['#8a554b', '#b9aa81', '#457f7a', '#7a828d', '#b5b5a8', '#87695e'];
    const routes = [
      { x: 0, z: 0, route: roadLoop(64.2, 63.2, false), speed: 8.4, count: 6 },
      { x: 0, z: 0, route: roadLoop(69.8, 68.8, true), speed: 8.4, count: 6 },
      ...ISLAND_TRAFFIC.map(({ x, z, halfWidth, halfDepth }) => ({
        x, z, route: roadLoop(halfWidth, halfDepth, false, x, z, 2.9), speed: 4.1, count: 3,
      })),
    ];
    this.fleets = routes.map(({ route, speed, count, x, z }, lane) => ({
      x, z, route, speed,
      cars: Array.from({ length: count }, (_, index) => {
        const { exterior } = car(colors[(index + lane * 2) % colors.length]);
        scene.add(exterior);
        return exterior;
      }),
    }));
  }

  update(now: number, eye: THREE.Vector3): void {
    for (const [lane, { route, cars, speed, x, z }] of this.fleets.entries()) {
      if (eye.y < 36 && (eye.x - x) ** 2 + (eye.z - z) ** 2 > (lane < 2 ? 200 : 108) ** 2) {
        for (const car of cars) car.visible = false;
        continue;
      }
      const progress = (now / 1000) * speed / route.getLength();
      for (const [index, car] of cars.entries()) {
        const fraction = (progress + index / cars.length + lane * 0.07) % 1;
        route.getPoint(fraction, car.position);
        car.visible = eye.y > 36 || car.position.distanceToSquared(eye) < 110 ** 2;
        if (!car.visible) continue;
        route.getPoint((fraction + 0.001) % 1, this.next);
        car.rotation.y = Math.atan2(this.next.x - car.position.x, this.next.z - car.position.z);
      }
    }
  }
}
