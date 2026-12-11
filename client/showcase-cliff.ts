import * as THREE from 'three';
import type { City } from './world.ts';

/** The summit remains the precise walkable disk. Weathering only affects the
 * rock face underneath, which is visible during the shuttle ascent. */
export function addShowcaseCliff(city: City, radius: number, altitude: number): void {
  const rings = [
    [1, 0],
    [0.988, 0.85],
    [0.955, 2.5],
    [0.903, 4.9],
    [0.831, 7.35],
    [0.73, 10.4],
    [0.606, 13.8],
    [0.434, 17.1],
    [0.243, 19.7],
    [0, 21],
  ] as const;
  const colors = [
    '#797e62',
    '#7b795e',
    '#97896f',
    '#867a66',
    '#817a72',
    '#82786b',
    '#786f69',
    '#716c6b',
    '#615f63',
    '#57545a',
  ].map((c) => new THREE.Color(c));
  const steps = 80;
  const vertices: number[] = [],
    pigments: number[] = [],
    uv: number[] = [];
  const points = rings.map(([scale, depth], layer) =>
    Array.from({ length: steps }, (_, i) => {
      const a = (i * Math.PI * 2) / steps;
      const irregularity =
        (0.65 * Math.sin(5 * a + 0.14 * layer) +
          0.4 * Math.sin(11 * a - 0.12 * layer) +
          0.24 * Math.cos(17 * a + 0.11 * layer)) *
        Math.min(1, layer * 0.63);
      const r = scale * (radius + irregularity);
      const y =
        -depth +
        Math.min(1, layer * 0.46) * scale * (0.4 * Math.sin(7 * a) + 0.22 * Math.cos(13 * a + 0.49 * layer));
      return new THREE.Vector3(r * Math.cos(a), y - 0.015, r * Math.sin(a));
    }),
  );
  const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, layer: number, noise: number) => {
    const tint = colors[layer].clone().multiplyScalar(0.91 + 0.12 * noise);
    for (const p of [a, b, c]) {
      vertices.push(p.x, p.y, p.z);
      pigments.push(tint.r, tint.g, tint.b);
      uv.push(p.x * 0.4, p.y * 0.4);
    }
  };
  for (let l = 0; l < rings.length - 1; l++)
    for (let i = 0; i < steps; i++) {
      const j = (i + 1) % steps,
        a = points[l][i],
        b = points[l][j],
        c = points[l + 1][j],
        d = points[l + 1][i];
      const noise = 0.5 + 0.5 * Math.sin(i * 12.26 + l * 7.06);
      triangle(a, b, c, l, noise);
      if (l < rings.length - 2) triangle(a, c, d, l, 0.4 + 0.6 * noise);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(pigments, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  city.add(
    g,
    new THREE.MeshStandardMaterial({ name: 'Showcase / rock face', vertexColors: true, roughness: 1 }),
    new THREE.Vector3(0, altitude, 0),
  );
}
