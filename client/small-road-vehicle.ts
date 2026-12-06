import * as THREE from 'three';

const material = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
type Point = [number, number, number];

export function makeSmallRoadVehicle(scooter: boolean, color: string, withRider = true) {
  const exterior = new THREE.Group();
  const paint = material(color);
  const rubber = material('#24292b');
  const alloy = material('#8a9696');
  const clothing = material('#494b5c');
  const trousers = material('#343942');
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff1bf' });
  const rearLamp = new THREE.MeshBasicMaterial({ color: '#e45f4f' });
  const resources = new Set<THREE.Material>([paint, rubber, alloy, clothing, trousers, lamp, rearLamp]);

  function mesh(geometry: THREE.BufferGeometry, surface: THREE.Material, position: Point) {
    const item = new THREE.Mesh(geometry, surface);
    item.position.set(...position);
    exterior.add(item);
    return item;
  }

  function tube(a: Point, b: Point, radius: number, surface: THREE.Material) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const midpoint = start.clone().add(end).multiplyScalar(0.5);
    const axis = end.sub(start);
    const item = mesh(new THREE.CylinderGeometry(radius, radius, axis.length(), 7), surface, [
      midpoint.x,
      midpoint.y,
      midpoint.z,
    ]);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  }

  const rim = scooter ? 0.13 : 0.26;
  const tread = scooter ? 0.043 : 0.034;
  const axleY = rim + tread;
  const wheelbase = scooter ? 0.54 : 0.57;
  for (const z of [-wheelbase, wheelbase]) {
    mesh(new THREE.TorusGeometry(rim, tread, 7, 18).rotateY(Math.PI / 2), rubber, [0, axleY, z]);
    mesh(new THREE.TorusGeometry(rim - tread * 0.6, 0.011, 5, 16).rotateY(Math.PI / 2), alloy, [0, axleY, z]);
    if (scooter)
      mesh(new THREE.CylinderGeometry(rim * 0.7, rim * 0.7, 0.064, 10).rotateZ(Math.PI / 2), alloy, [
        0,
        axleY,
        z,
      ]);
    else {
      for (const angle of [0, 1.05, 2.1]) {
        const dy = Math.sin(angle) * (rim - 0.015);
        const dz = Math.cos(angle) * (rim - 0.015);
        tube([0, axleY - dy, z - dz], [0, axleY + dy, z + dz], 0.007, alloy);
      }
    }
  }

  const handleY = scooter ? 1.09 : 1.03;
  const handleZ = scooter ? 0.43 : 0.4;
  tube([0, axleY, wheelbase], [0, handleY, handleZ], scooter ? 0.035 : 0.026, paint);
  tube([-0.29, handleY, handleZ], [0.29, handleY, handleZ], 0.029, rubber);
  if (scooter) {
    mesh(new THREE.BoxGeometry(0.26, 0.07, 0.83), paint, [0, 0.18, -0.09]);
    mesh(new THREE.BoxGeometry(0.22, 0.015, 0.69), rubber, [0, 0.223, -0.095]);
  } else {
    const crank: Point = [0, 0.36, -0.02];
    const seatPost: Point = [0, 0.8, -0.22];
    tube([0, axleY, -wheelbase], crank, 0.027, paint);
    tube([0, axleY, -wheelbase], seatPost, 0.023, paint);
    tube(seatPost, crank, 0.034, paint);
    tube(seatPost, [0, 0.78, 0.45], 0.029, paint);
    tube(crank, [0, 0.7, 0.47], 0.032, paint);
    mesh(new THREE.BoxGeometry(0.22, 0.07, 0.23), rubber, [0, 0.86, -0.22]);
    for (const side of [-1, 1])
      mesh(new THREE.BoxGeometry(0.15, 0.028, 0.09), rubber, [side * 0.16, 0.34, 0.01]);
  }

  if (withRider) {
    const hipY = scooter ? 1.02 : 0.94;
  const ankleY = scooter ? 0.25 : 0.39;
  const torso = mesh(new THREE.CapsuleGeometry(0.14, 0.29, 3, 7), clothing, [0, hipY + 0.22, -0.16]);
  torso.rotation.x = scooter ? 0.12 : 0.38;
  mesh(new THREE.IcosahedronGeometry(0.143, 1), paint, [0, hipY + 0.51, -0.05]);
  for (const side of [-1, 1]) {
    tube(
      [side * 0.125, hipY + 0.32, -0.09],
      [side * 0.236, handleY + 0.025, handleZ - 0.01],
      0.052,
      clothing,
    );
    const legX = side * 0.131;
    const knee: Point = [legX, (hipY + ankleY) / 2, scooter ? -0.2 : 0.105];
    tube([legX * 0.75, hipY, -0.2], knee, 0.067, trousers);
    tube(knee, [legX, ankleY, scooter ? -0.15 : 0.04], 0.053, trousers);
  }
  }

  const light = mesh(new THREE.BoxGeometry(0.08, 0.06, 0.036), lamp, [0, handleY - 0.07, handleZ + 0.043]);
  mesh(new THREE.BoxGeometry(0.075, 0.04, 0.031), rearLamp, [0, axleY + rim * 0.65, -wheelbase - rim * 0.51]);
  return {
    exterior,
    lights(on: boolean) {
      light.material = on ? lamp : rubber;
    },
    dispose() {
      for (const child of exterior.children) (child as THREE.Mesh).geometry.dispose();
      for (const surface of resources) surface.dispose();
    },
  };
}
