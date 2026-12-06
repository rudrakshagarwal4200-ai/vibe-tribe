import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export function createCarFactory() {
  const shell = mergeGeometries([box(1.72, 0.53, 3.54, 0, 0.57, 0), box(1.43, 0.1, 1.58, 0, 1.23, -0.3)]);
  const glazing = box(1.45, 0.46, 1.62, 0, 0.98, -0.3);
  const window = new THREE.MeshStandardMaterial({ color: '#314b54', roughness: 0.22 });
  const tyres = new THREE.MeshStandardMaterial({ color: '#25272a', roughness: 0.93 });
  const wheels = mergeGeometries(
    [-1, 1].flatMap((side) =>
      [-1, 1].map((end) =>
        new THREE.CylinderGeometry(0.28, 0.28, 0.2, 9)
          .rotateZ(Math.PI / 2)
          .translate(side * 0.83, 0.29, end * 1.02),
      ),
    ),
  );
  const headlights = mergeGeometries([-1, 1].map((x) => box(0.29, 0.13, 0.035, x * 0.54, 0.61, 1.783)));
  const taillights = mergeGeometries([-1, 1].map((x) => box(0.26, 0.14, 0.035, x * 0.59, 0.63, -1.783)));
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff2c0' });
  const tail = new THREE.MeshBasicMaterial({ color: '#fb5450' });
  const off = new THREE.MeshStandardMaterial({ color: '#627379', roughness: 0.52 });
  const paints = new Map<string, THREE.MeshStandardMaterial>();
  return (color: string) => {
    let paint = paints.get(color);
    if (!paint) {
      paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.16 });
      paints.set(color, paint);
    }
    const exterior = new THREE.Group();
    const front = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(headlights, lamp);
    exterior.add(
      new THREE.Mesh(shell, paint),
      new THREE.Mesh(glazing, window),
      new THREE.Mesh(wheels, tyres),
      front,
      new THREE.Mesh(taillights, tail),
    );
    return {
      exterior,
      lights(enabled: boolean) {
        front.material = enabled ? lamp : off;
      },
    };
  };
}
