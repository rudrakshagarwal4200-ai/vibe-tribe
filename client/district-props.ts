import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { City } from './world.ts';

type Section = [z: number, bottomHalfWidth: number, topHalfWidth: number, bottom: number, top: number];

function bodySection(start: Section, end: Section): THREE.BufferGeometry {
  const positions = new Float32Array(2 * 4 * 3);
  [start, end].forEach(([z, bottomHalfWidth, topHalfWidth, bottom, top], i) => {
    positions.set([-bottomHalfWidth, bottom, z, bottomHalfWidth, bottom, z,
      topHalfWidth, top, z, -topHalfWidth, top, z], i * 12);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([
    0, 2, 1, 0, 3, 2,
    4, 5, 6, 4, 6, 7,
    0, 1, 5, 0, 5, 4,
    1, 2, 6, 1, 6, 5,
    2, 3, 7, 2, 7, 6,
    3, 0, 4, 3, 4, 7,
  ]);
  const flat = geometry.toNonIndexed();
  geometry.dispose();
  flat.computeVertexNormals();
  return flat;
}

export function addParkedCar(city: City, x: number, z: number, color: string, yaw: number): void {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const part = (geometry: THREE.BufferGeometry, dx: number, y: number, dz: number, finish: string) =>
    city.add(geometry, city.material(finish), new THREE.Vector3(x + dx * cos + dz * sin, y, z + dz * cos - dx * sin),
      new THREE.Euler(0, yaw, 0));
  const box = (dx: number, y: number, dz: number, w: number, h: number, d: number, finish: string) =>
    part(new THREE.BoxGeometry(w, h, d), dx, y, dz, finish);
  if (!city.materials.has(color)) {
    city.materials.set(color, new THREE.MeshStandardMaterial({ color, metalness: 0.22, roughness: 0.31 }));
  }
  if (!city.materials.has('car-glass')) {
    city.materials.set('car-glass', new THREE.MeshStandardMaterial({ color: '#284350', metalness: 0.36, roughness: 0.26 }));
  }
  const valance = '#263139';
  const rims = '#acb2a7';
  const rubber = '#1d252a';
  const window = 'car-glass';
  const wheelbase = [-1.31, 1.26];
  const archRadius = 0.338;
  const rocker = new THREE.Shape();
  rocker.moveTo(-2.07, 0.35);
  rocker.lineTo(-1.94, 0.29);
  for (const axle of wheelbase) {
    rocker.lineTo(axle - archRadius, 0.31);
    rocker.absarc(axle, 0.31, archRadius, Math.PI, 0, true);
  }
  rocker.lineTo(1.92, 0.30);
  rocker.lineTo(2.08, 0.37);
  rocker.lineTo(2.08, 0.62);
  rocker.lineTo(1.85, 0.71);
  rocker.lineTo(0.72, 0.77);
  rocker.lineTo(-1.53, 0.75);
  rocker.lineTo(-2.03, 0.66);
  rocker.closePath();
  const rockerMesh = new THREE.ExtrudeGeometry(rocker, { depth: 1.49, bevelEnabled: false, curveSegments: 10 });
  part(rockerMesh.translate(0, 0, -0.745).rotateY(-Math.PI / 2), 0, 0, 0, color);

  for (const [start, end] of [
    [[-2.01, 0.748, 0.60, 0.63, 0.71], [-1.54, 0.775, 0.73, 0.74, 0.81]],
    [[-1.54, 0.775, 0.73, 0.74, 0.81], [0.62, 0.775, 0.73, 0.755, 0.85]],
    [[0.62, 0.775, 0.73, 0.755, 0.85], [1.91, 0.75, 0.66, 0.69, 0.77]],
    [[1.91, 0.75, 0.66, 0.69, 0.77], [2.085, 0.624, 0.58, 0.59, 0.66]],
  ] as [Section, Section][]) {
    part(bodySection(start, end), 0, 0, 0, color);
  }

  const cabinFront: Section = [0.82, 0.685, 0.685, 0.81, 0.81];
  const cabinBack: Section = [-1.51, 0.68, 0.68, 0.79, 0.79];
  const roofFront: Section = [0.17, 0.70, 0.555, 0.83, 1.315];
  const roofBack: Section = [-0.99, 0.69, 0.55, 0.81, 1.315];
  part(bodySection(cabinBack, roofBack), 0, 0, 0, window);
  part(bodySection(roofBack, roofFront), 0, 0, 0, window);
  part(bodySection(roofFront, cabinFront), 0, 0, 0, window);
  part(bodySection([-1.06, 0.581, 0.527, 1.31, 1.40], [0.23, 0.581, 0.536, 1.31, 1.40]), 0, 0, 0, color);
  for (const side of [-1, 1]) {
    for (const [a, b, paint] of [
      [[0.68, 0.82, 0.82], [0.56, 1.345, 0.17], color],
      [[0.69, 0.82, -1.51], [0.56, 1.345, -0.99], color],
      [[0.704, 0.84, -0.39], [0.557, 1.34, -0.40], valance],
    ] as [number[], number[], string][]) {
      const start = new THREE.Vector3(side * a[0], a[1], a[2]);
      const end = new THREE.Vector3(side * b[0], b[1], b[2]);
      const axis = end.clone().sub(start);
      const upright = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
      const panel = new THREE.BoxGeometry(0.075, axis.length(), 0.095).applyQuaternion(upright);
      const center = start.lerp(end, 0.5);
      part(panel, center.x, center.y, center.z, paint);
    }
    box(side * 0.772, 0.70, -0.48, 0.024, 0.039, 0.17, valance);
    box(side * 0.762, 0.853, 0.42, 0.16, 0.12, 0.28, valance);
    for (const dz of wheelbase) {
      part(new THREE.CylinderGeometry(0.31, 0.31, 0.181, 14).rotateZ(Math.PI / 2), side * 0.756, 0.31, dz, rubber);
      part(new THREE.CylinderGeometry(0.189, 0.189, 0.032, 12).rotateZ(Math.PI / 2), side * 0.833, 0.31, dz, rims);
      part(new THREE.CylinderGeometry(0.084, 0.084, 0.016, 8).rotateZ(Math.PI / 2), side * 0.842, 0.31, dz, valance);
    }
    box(side * 0.53, 0.625, 2.085, 0.28, 0.105, 0.029, 'car-headlight');
    box(side * 0.51, 0.64, -2.068, 0.31, 0.095, 0.024, 'car-tail-light');
  }
  box(0, 0.438, 2.052, 1.40, 0.13, 0.095, valance);
  box(0, 0.415, -2.043, 1.40, 0.13, 0.105, valance);
  box(0, 0.573, 2.087, 0.51, 0.10, 0.023, valance);
  box(0, 0.56, -2.075, 0.34, 0.105, 0.026, '#cfb99c');
}

export function addTownWasteBin(city: City, x: number, z: number): void {
  const iron = '#323d36';
  const paint = '#536958';
  const timber = '#624e39';
  const band = '#ac9065';
  const box = (dx: number, y: number, dz: number, w: number, h: number, d: number, finish: string) =>
    city.box(x + dx, y, z + dz, w, h, d, finish);
  box(0, 0.006, -0.12, 3.85, 0.037, 2.38, 'pavement');
  box(0, 0.18, 0, 2.86, 0.28, 1.52, iron);
  box(0, 0.78, 0, 2.93, 1.23, 1.62, timber);
  for (const side of [-1, 1]) {
    for (let board = -5; board <= 5; board++) {
      const zFace = side * 0.81;
      box(board * 0.263, 0.81, zFace, 0.249, 1.15, 0.052, board % 5 ? paint : '#5e715b');
    }
    for (let board = -2; board <= 2; board++)
      box(side * 1.47, 0.80, board * 0.3, 0.062, 1.15, 0.286, paint);
    box(0, 0.34, side * 0.845, 3.02, 0.17, 0.07, iron);
    box(0, 1.28, side * 0.845, 3.02, 0.13, 0.09, iron);
    for (const [dx, dz] of [[side * 1.37, -0.72], [side * 1.37, 0.72]])
      box(dx, 0.80, dz, 0.22, 1.32, 0.21, iron);
    const lidShape = new THREE.BoxGeometry(1.56, 0.15, 1.79).rotateX(-0.14);
    city.add(lidShape, city.material(side < 0 ? '#59674c' : '#607253'), new THREE.Vector3(x + side * 0.80, 1.52, z));
    for (const brace of [-1, 1]) {
      const strap = new THREE.BoxGeometry(0.10, 0.035, 1.76).rotateX(-0.14);
      city.add(strap, city.material(iron), new THREE.Vector3(x + side * 0.80 + brace * 0.50, 1.606, z));
    }
    box(side * 0.79, 1.47, -0.76, 0.34, 0.075, 0.18, band);
  }
  box(0, 0.88, -0.85, 1.35, 0.39, 0.075, iron);
  const label = city.sign('TOWN WASTE', x, 0.88, z - 0.898, 1.26, 0.32, iron, Math.PI, 'bold 88px Georgia');
  label.name = 'Town waste bin';
}

const routes = [
  { x: -28, z: -12, radiusX: 31, radiusZ: 42, height: 20.6, start: 0.35, speed: 0.16 },
  { x: 35, z: 12, radiusX: 34, radiusZ: 47, height: 22, start: 2.32, speed: 0.14 },
  { x: 0, z: 30, radiusX: 43, radiusZ: 38, height: 21.9, start: 4.45, speed: -0.17 },
] as const;

export class PatrolDrones {
  private readonly aircraft: THREE.Group[] = [];
  private readonly rotors: THREE.InstancedMesh;
  private readonly rotorTransform = new THREE.Object3D();
  private readonly rotorLocations = [
    [-0.94, 0.57], [0.94, 0.57], [-0.94, -0.54], [0.94, -0.54],
  ] as const;

  constructor(scene: THREE.Scene) {
    const hullParts: THREE.BufferGeometry[] = [
      new THREE.IcosahedronGeometry(0.56, 0).scale(0.89, 0.41, 1.40),
      new THREE.BoxGeometry(1.84, 0.13, 0.17).translate(0, 0.075, -0.46),
      new THREE.BoxGeometry(1.84, 0.13, 0.17).translate(0, 0.075, 0.48),
    ];
    const guardParts: THREE.BufferGeometry[] = [];
    for (const [x, z] of this.rotorLocations) {
      hullParts.push(new THREE.CylinderGeometry(0.12, 0.14, 0.20, 8).translate(x, 0.10, z));
      guardParts.push(new THREE.TorusGeometry(0.33, 0.032, 5, 12).rotateX(Math.PI / 2).translate(x, 0.19, z));
    }
    const flatHull = hullParts.map((geometry) => geometry.index ? geometry.toNonIndexed() : geometry);
    const hullGeometry = mergeGeometries(flatHull);
    const guardGeometry = mergeGeometries(guardParts);
    for (const geometry of new Set([...hullParts, ...flatHull, ...guardParts])) geometry.dispose();
    const body = new THREE.MeshStandardMaterial({ color: '#546c63', metalness: 0.45, roughness: 0.52 });
    const guards = new THREE.MeshStandardMaterial({ color: '#bd915b', metalness: 0.39, roughness: 0.52 });
    const sensor = new THREE.MeshBasicMaterial({ color: '#9cc9b4', toneMapped: false });
    const taillight = new THREE.MeshBasicMaterial({ color: '#e5a06e', toneMapped: false });
    const lamp = new THREE.BoxGeometry(0.19, 0.11, 0.075);
    for (let i = 0; i < routes.length; i++) {
      const drone = new THREE.Group();
      drone.name = 'Patrol drone ' + (i + 1);
      const front = new THREE.Mesh(lamp, sensor);
      front.position.set(0, -0.125, 0.62);
      const rear = new THREE.Mesh(lamp, taillight);
      rear.position.set(0, 0.02, -0.60);
      drone.add(new THREE.Mesh(hullGeometry, body), new THREE.Mesh(guardGeometry, guards), front, rear);
      this.aircraft.push(drone);
      scene.add(drone);
    }
    const blades = new THREE.BoxGeometry(0.57, 0.025, 0.065);
    const rotor = new THREE.MeshStandardMaterial({ color: '#394a59', metalness: 0.35, roughness: 0.49 });
    this.rotors = new THREE.InstancedMesh(blades, rotor, routes.length * this.rotorLocations.length);
    this.rotors.frustumCulled = false;
    this.rotors.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.rotors);
    this.update(0);
  }

  update(time: number): void {
    for (let i = 0; i < routes.length; i++) {
      const route = routes[i];
      const angle = route.start + time * route.speed;
      const dx = -route.radiusX * Math.sin(angle) * route.speed;
      const dz = route.radiusZ * Math.cos(angle) * route.speed;
      const drone = this.aircraft[i];
      drone.position.set(route.x + route.radiusX * Math.cos(angle),
        route.height + 1.1 * Math.sin(angle * 2 + i), route.z + route.radiusZ * Math.sin(angle));
      drone.rotation.set(0.05, Math.atan2(dx, dz), Math.sin(angle) * 0.11, 'YXZ');
      drone.updateMatrix();
      for (let rotor = 0; rotor < this.rotorLocations.length; rotor++) {
        const [x, z] = this.rotorLocations[rotor];
        this.rotorTransform.position.set(x, 0.20, z);
        this.rotorTransform.rotation.y = ((rotor + i) % 2 ? 1 : -1) * time * 25 + rotor;
        this.rotorTransform.updateMatrix();
        this.rotorTransform.matrix.premultiply(drone.matrix);
        this.rotors.setMatrixAt(i * this.rotorLocations.length + rotor, this.rotorTransform.matrix);
      }
    }
    this.rotors.instanceMatrix.needsUpdate = true;
  }
}

