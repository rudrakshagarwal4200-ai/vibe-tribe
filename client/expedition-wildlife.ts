import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { expeditionSeafloor } from '../shared/expedition.ts';

const TAU = Math.PI * 2;
const seed = (key: number) => THREE.MathUtils.euclideanModulo(Math.sin(key * 53.73 + 4.31) * 43758.5453, 1);
type Ring = readonly [z: number, width: number, height: number, centerY?: number];
type Vertex = [x: number, y: number, z: number];

class AnimalMesh {
  private readonly vertices: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  private vertex(x: number, y: number, z: number, color: THREE.Color) {
    this.vertices.push(x, y, z);
    this.colors.push(color.r, color.g, color.b);
  }

  body(rings: readonly Ring[], back: string, belly: string, fineness: number, stripes = 0) {
    const top = new THREE.Color(back),
      underside = new THREE.Color(belly),
      color = new THREE.Color();
    const start = this.vertices.length / 3;
    for (let i = 0; i < rings.length; i++) {
      const [z, width, height, center = 0] = rings[i];
      for (let j = 0; j < fineness; j++) {
        const angle = (TAU * j) / fineness;
        const across = Math.sin(angle),
          vertical = Math.cos(angle);
        const tone = THREE.MathUtils.smoothstep(vertical, -0.76, 0.67);
        const bar = 0.81 + 0.19 * Math.sin(z * stripes + vertical * 1.1);
        color
          .copy(underside)
          .lerp(top, tone)
          .multiplyScalar(stripes ? 0.82 + bar * 0.18 : 1);
        this.vertex(across * width, center + vertical * height, z, color);
        if (i === 0) continue;
        const a = start + (i - 1) * fineness + j;
        const b = start + (i - 1) * fineness + ((j + 1) % fineness);
        this.indices.push(a, a + fineness, b, b, a + fineness, b + fineness);
      }
    }
  }

  fin(outline: Vertex[], color: string, vertical: boolean) {
    const start = this.vertices.length / 3;
    const contour = outline.map(([x, y, z]) => new THREE.Vector2(vertical ? y : x, z));
    const pigment = new THREE.Color(color);
    outline.forEach(([x, y, z], index) =>
      this.vertex(x, y, z, pigment.clone().multiplyScalar(index % 2 ? 0.79 : 1)),
    );
    for (const face of THREE.ShapeUtils.triangulateShape(contour, []))
      this.indices.push(...face.map((index) => start + index));
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(this.indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

function tinted(geometry: THREE.BufferGeometry, color: string) {
  const shade = new THREE.Color(color);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([shade.r, shade.g, shade.b], i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

function withEyes(geometry: THREE.BufferGeometry, x: number, y: number, z: number, size: number) {
  const eyes = [-1, 1].map((side) =>
    tinted(new THREE.SphereGeometry(size, 8, 6).scale(0.5, 1, 1).translate(x * side, y, z), '#101a21'),
  );
  const merged = mergeGeometries([geometry, ...eyes]);
  geometry.dispose();
  eyes.forEach((eye) => eye.dispose());
  return merged;
}

function silverside() {
  const mesh = new AnimalMesh();
  mesh.body(
    [
      [-1.07, 0.015, 0.018],
      [-0.99, 0.071, 0.089],
      [-0.82, 0.135, 0.17],
      [-0.58, 0.185, 0.24],
      [-0.28, 0.207, 0.265],
      [0.07, 0.169, 0.221],
      [0.32, 0.115, 0.14],
      [0.61, 0.05, 0.069],
      [0.78, 0.023, 0.046],
    ],
    '#537886',
    '#ded8b0',
    12,
    11,
  );
  mesh.fin(
    [
      [0, 0.06, 0.69],
      [0, 0.34, 1.17],
      [0, 0.1, 1.1],
      [0, 0, 0.99],
      [0, -0.35, 1.16],
      [0, -0.05, 0.71],
    ],
    '#788f8c',
    true,
  );
  mesh.fin(
    [
      [0, 0.225, -0.56],
      [0, 0.42, -0.22],
      [0, 0.26, 0.22],
      [0, 0.12, 0.44],
    ],
    '#748e91',
    true,
  );
  mesh.fin(
    [
      [0, -0.21, 0.05],
      [0, -0.34, 0.39],
      [0, -0.07, 0.64],
    ],
    '#b5b087',
    true,
  );
  for (const side of [-1, 1])
    mesh.fin(
      [
        [side * 0.15, -0.1, -0.41],
        [side * 0.4, -0.19, 0.13],
        [side * 0.12, -0.16, 0.05],
      ],
      '#abbcaa',
      false,
    );
  return withEyes(mesh.geometry(), 0.122, 0.06, -0.83, 0.045);
}

function shark() {
  const mesh = new AnimalMesh();
  mesh.body(
    [
      [-3.39, 0.06, 0.052],
      [-3.24, 0.35, 0.18],
      [-2.84, 0.56, 0.4],
      [-2.24, 0.73, 0.58],
      [-1.56, 0.88, 0.71],
      [-0.78, 0.83, 0.72],
      [0.06, 0.65, 0.56],
      [0.81, 0.43, 0.39],
      [1.54, 0.28, 0.28],
      [2.2, 0.14, 0.16],
      [2.61, 0.072, 0.12],
    ],
    '#476678',
    '#dedbd1',
    23,
  );
  mesh.fin(
    [
      [0, 0.59, -1.48],
      [0, 1.66, -0.3],
      [0, 1.37, -0.05],
      [0, 0.72, 0.17],
      [0, 0.4, 0.88],
    ],
    '#4f6e7e',
    true,
  );
  mesh.fin(
    [
      [0, 0.22, 1.19],
      [0, 0.66, 1.9],
      [0, 0.19, 2.17],
    ],
    '#587482',
    true,
  );
  mesh.fin(
    [
      [0, 0.1, 2.34],
      [0, 1.52, 3.81],
      [0, 0.95, 3.65],
      [0, -0.07, 3.1],
      [0, -0.83, 3.58],
      [0, -0.66, 3.09],
      [0, -0.12, 2.36],
    ],
    '#597586',
    true,
  );
  for (const side of [-1, 1]) {
    mesh.fin(
      [
        [side * 0.58, -0.26, -1.76],
        [side * 1.31, -0.39, -1.04],
        [side * 2.05, -0.66, 0.41],
        [side * 1.27, -0.57, 0.17],
        [side * 0.49, -0.39, -0.15],
      ],
      '#637e8d',
      false,
    );
    mesh.fin(
      [
        [side * 0.34, -0.26, 0.77],
        [side * 0.99, -0.47, 1.65],
        [side * 0.2, -0.22, 1.57],
      ],
      '#71888f',
      false,
    );
  }
  return withEyes(mesh.geometry(), 0.57, 0.13, -2.77, 0.103);
}

function manta() {
  const mesh = new AnimalMesh();
  mesh.body(
    [
      [-2.38, 0.39, 0.13],
      [-2.07, 0.79, 0.32],
      [-1.47, 1.02, 0.46],
      [-0.72, 1.06, 0.54],
      [0.26, 0.79, 0.4],
      [0.98, 0.49, 0.21],
      [1.56, 0.22, 0.12],
      [1.96, 0.09, 0.066],
      [2.54, 0.067, 0.049, -0.09],
      [3.48, 0.039, 0.033, -0.18],
      [4.78, 0.01, 0.013, -0.28],
    ],
    '#2b5161',
    '#d5d4bd',
    22,
  );
  for (const side of [-1, 1]) {
    const edge: Vertex[] = [
      [side * 0.64, 0.06, -1.73],
      [side * 1.38, 0.07, -1.74],
      [side * 2.57, 0.11, -1.22],
      [side * 3.59, 0.26, -0.7],
      [side * 4.67, 0.4, -0.2],
      [side * 3.68, 0.04, 0.43],
      [side * 2.71, -0.15, 0.96],
      [side * 1.37, -0.1, 1.21],
      [side * 0.63, -0.02, 1.25],
    ];
    mesh.fin(edge, '#315b69', false);
    mesh.fin(
      [
        [side * 0.3, 0.07, -1.58],
        [side * 0.76, -0.05, -2.54],
        [side * 0.46, -0.16, -2.72],
        [side * 0.27, -0.12, -2.03],
      ],
      '#486a70',
      false,
    );
  }
  return withEyes(mesh.geometry(), 0.77, 0.13, -2.07, 0.088);
}

function swimmingMaterial(clock: { value: number }, motion: 'school' | 'shark' | 'ray') {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.5,
  });
  material.customProgramCacheKey = () => motion;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.swimTime = clock;
    const stroke =
      motion === 'ray'
        ? 'transformed.y+=pow(abs(position.x)/4.67,1.65)*0.89*sin(swimTime*2.1-position.z*0.66);'
        : motion === 'shark'
          ? 'transformed.x+=pow(smoothstep(-1.2,3.8,position.z),1.6)*0.58*sin(swimTime*2.4-position.z*0.92);'
          : `
          float cycle=swimTime*6.2+instanceMatrix[3].x*0.91+instanceMatrix[3].z*0.39;
          transformed.x+=pow(smoothstep(-0.35,1.17,position.z),1.9)*0.19*sin(cycle-position.z*3.1);
        `;
    shader.vertexShader =
      'uniform float swimTime;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + stroke);
  };
  return material;
}

function turtle() {
  const animal = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: '#8d9975', roughness: 0.78 });
  const shell = new THREE.MeshStandardMaterial({ color: '#625946', roughness: 0.73, flatShading: true });
  function part(geometry: THREE.BufferGeometry, material: THREE.Material, scale: Vertex, at: Vertex) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(...scale);
    mesh.position.set(...at);
    animal.add(mesh);
    return mesh;
  }
  part(new THREE.SphereGeometry(1, 14, 9), shell, [0.88, 0.44, 1.2], [0, 0.035, 0]);
  part(new THREE.SphereGeometry(1, 14, 8), skin, [0.78, 0.21, 1.01], [0, -0.22, 0.04]);
  part(new THREE.SphereGeometry(1, 13, 9), skin, [0.28, 0.24, 0.39], [0, -0.12, -1.31]);
  const eye = new THREE.MeshStandardMaterial({ color: '#1c2220' });
  for (const side of [-1, 1])
    part(new THREE.SphereGeometry(1, 8, 5), eye, [0.059, 0.059, 0.065], [side * 0.23, -0.06, -1.48]);
  const flippers = [-1, 1].map((side) => {
    const forward = part(
      new THREE.SphereGeometry(1, 13, 8).translate(side * 0.67, 0, -0.13),
      skin,
      [0.7, 0.105, 0.29],
      [side * 0.62, -0.16, -0.62],
    );
    const rear = part(
      new THREE.SphereGeometry(1, 11, 7),
      skin,
      [0.42, 0.086, 0.23],
      [side * 0.75, -0.16, 0.66],
    );
    rear.rotation.y = -side * 0.53;
    return { side, forward };
  });
  return { animal, flippers };
}

const schools = [
  { x: 12, z: 28, y: -18.3, radius: 10, speed: 0.12, count: 32, color: '#bedaeb' },
  { x: -29, z: 54, y: -21.7, radius: 15, speed: 0.082, count: 26, color: '#e4c38b' },
  { x: 39, z: 105, y: -29, radius: 17, speed: 0.09, count: 28, color: '#80bbc1' },
  { x: -46, z: 190, y: -51, radius: 22, speed: 0.073, count: 22, color: '#b6b4ad' },
];

export class OceanWildlife {
  private readonly fish: THREE.InstancedMesh;
  private readonly shark: THREE.Mesh;
  private readonly manta: THREE.Mesh;
  private readonly turtle = turtle();
  private readonly pose = new THREE.Object3D();

  constructor(scene: THREE.Scene, clock: { value: number }) {
    this.fish = new THREE.InstancedMesh(
      silverside(),
      swimmingMaterial(clock, 'school'),
      schools.reduce((sum, school) => sum + school.count, 0),
    );
    this.fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fish.frustumCulled = false;
    const tint = new THREE.Color();
    let index = 0;
    for (const school of schools)
      for (let fish = 0; fish < school.count; fish++, index++)
        this.fish.setColorAt(index, tint.set(school.color).multiplyScalar(0.68 + seed(index + 3) * 0.46));
    this.shark = new THREE.Mesh(shark(), swimmingMaterial(clock, 'shark'));
    this.manta = new THREE.Mesh(manta(), swimmingMaterial(clock, 'ray'));
    this.turtle.animal.scale.setScalar(0.91);
    scene.add(this.fish, this.shark, this.manta, this.turtle.animal);
  }

  update(time: number): void {
    let index = 0;
    for (const [schoolIndex, school] of schools.entries()) {
      const theta = time * school.speed + schoolIndex * 1.76;
      for (let i = 0; i < school.count; i++, index++) {
        const key = index * 17.1;
        const arc = theta + (seed(key + 2) - 0.5) * 0.74;
        const radius = school.radius + (seed(key + 4) - 0.5) * 11;
        const phase = time * 1.6 + key;
        this.pose.position.set(
          school.x + Math.cos(arc) * radius + Math.sin(phase * 0.84) * 0.28,
          school.y + (seed(key + 7) - 0.5) * 7 + Math.sin(phase * 0.7) * 0.53,
          school.z + Math.sin(arc) * radius * 1.18 + (seed(key + 9) - 0.5) * 3.8,
        );
        this.pose.rotation.set(
          Math.sin(phase * 0.7) * 0.05,
          Math.atan2(Math.sin(arc), -1.18 * Math.cos(arc)),
          0.16,
        );
        this.pose.scale.setScalar(0.24 + seed(key + 5) * 0.4);
        this.pose.updateMatrix();
        this.fish.setMatrixAt(index, this.pose.matrix);
      }
    }
    this.fish.instanceMatrix.needsUpdate = true;
    this.patrol(this.shark, time * 0.105 + 1.1, 28, 51, 12, 18, -23, 2.8);
    this.patrol(this.manta, time * 0.083 + 3, -20, 47, 12, 21, -20, 1.9);
    this.patrol(this.turtle.animal, time * 0.095, -15, 21, 5, 10, -27, 1.3);
    for (const { side, forward } of this.turtle.flippers) {
      forward.rotation.y = side * (0.49 + Math.sin(time * 2.4) * 0.42);
      forward.rotation.z = side * (Math.sin(time * 2.4 + 0.6) * 0.28 - 0.17);
    }
  }

  private patrol(
    animal: THREE.Object3D,
    angle: number,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    y: number,
    drift: number,
  ) {
    const x = cx + Math.cos(angle) * rx,
      z = cz + Math.sin(angle) * rz;
    animal.position.set(x, Math.max(y + Math.sin(angle * 2) * drift, expeditionSeafloor(x, z) + 4), z);
    animal.rotation.set(
      Math.cos(angle * 2) * 0.052,
      Math.atan2(Math.sin(angle) * rx, -Math.cos(angle) * rz),
      0.1,
    );
  }
}
