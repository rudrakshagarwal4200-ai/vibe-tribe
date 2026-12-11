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
    // Interpolate the authored sections along the body so a close pass has a rounded snout,
    // muscular shoulders and a narrow caudal peduncle without faceted changes in diameter.
    const curve = (i: number, k: 1 | 2 | 3, t: number) => {
      const a = rings[Math.max(0, i - 1)][k] ?? 0,
        b = rings[i][k] ?? 0,
        c = rings[i + 1][k] ?? 0,
        d = rings[Math.min(rings.length - 1, i + 2)][k] ?? 0;
      return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (-a + 3 * b - 3 * c + d)));
    };
    const samples: Ring[] = [];
    for (let n = 0; n < rings.length - 1; n++)
      for (let s = 0; s < 3; s++) {
        const t = s / 3;
        samples.push([
          THREE.MathUtils.lerp(rings[n][0], rings[n + 1][0], t),
          Math.max(0.006, curve(n, 1, t)),
          Math.max(0.006, curve(n, 2, t)),
          curve(n, 3, t),
        ]);
      }
    samples.push(rings[rings.length - 1]);
    for (let i = 0; i < samples.length; i++) {
      const [z, width, height, center = 0] = samples[i];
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
    const contour = outline.map(([x, y, z]) => new THREE.Vector2(vertical ? y : x, z));
    const pigment = new THREE.Color(color);
    const tint = new THREE.Color(),
      edges = contour.map((a, i) => [a, contour[(i + 1) % contour.length]]);
    const indices = new Map<string, number>(),
      steps = 5;
    // Give membranes a foil section. Interior subdivisions bend with a ray's wingbeat;
    // the two skins meet at the original outline, including the fork of a fish's tail.
    function edgeDistance(x: number, z: number) {
      let closest = Infinity;
      for (const [a, b] of edges) {
        const dx = b.x - a.x,
          dz = b.y - a.y;
        const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.y) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        closest = Math.min(closest, Math.hypot(x - a.x - t * dx, z - a.y - t * dz));
      }
      return closest;
    }
    for (const [ia, ib, ic] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const a = outline[ia],
        b = outline[ib],
        c = outline[ic];
      for (const side of [-1, 1]) {
        const index = (i: number, j: number) => {
          const u = i / steps,
            v = j / steps,
            w = 1 - u - v;
          let x = w * a[0] + u * b[0] + v * c[0],
            y = w * a[1] + u * b[1] + v * c[1];
          const z = w * a[2] + u * b[2] + v * c[2],
            depth = edgeDistance(vertical ? y : x, z);
          const camber = Math.min(depth * 0.25, 0.11) * side;
          if (vertical) x += camber;
          else y += camber;
          const key = [Math.round(x * 1e5), Math.round(y * 1e5), Math.round(z * 1e5), side].join('/');
          let id = indices.get(key);
          if (id === undefined) {
            id = this.vertices.length / 3;
            indices.set(key, id);
            tint.copy(pigment).multiplyScalar(0.81 + 0.19 * Math.min(1, depth * 8));
            if (!vertical && side < 0) tint.lerp(new THREE.Color('#c2c7ae'), 0.42);
            this.vertex(x, y, z, tint);
          }
          return id;
        };
        const face = (p: number, q: number, r: number) => {
          if ((vertical ? 1 : -1) * side > 0) this.indices.push(p, q, r);
          else this.indices.push(r, q, p);
        };
        for (let i = 0; i < steps; i++)
          for (let j = 0; j < steps - i; j++) {
            face(index(i, j), index(i + 1, j), index(i, j + 1));
            if (i + j < steps - 1) face(index(i + 1, j), index(i + 1, j + 1), index(i, j + 1));
          }
      }
    }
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
  const eyes = [-1, 1].flatMap((side) => [
    tinted(new THREE.SphereGeometry(size, 14, 9).scale(0.55, 1, 1).translate(x * side, y, z), '#ae9e6e'),
    tinted(
      new THREE.SphereGeometry(size * 0.76, 12, 8)
        .scale(0.55, 1, 1)
        .translate((x + size * 0.24) * side, y, z - 0.007),
      '#111c21',
    ),
    tinted(
      new THREE.SphereGeometry(size * 0.19, 8, 5).translate(
        (x + size * 0.57) * side,
        y + size * 0.25,
        z - size * 0.21,
      ),
      '#e2e7d9',
    ),
  ]);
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
    18,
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
    32,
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
    30,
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
    roughness: motion === 'school' ? 0.36 : 0.57,
    metalness: motion === 'school' ? 0.12 : 0.015,
  });
  material.customProgramCacheKey = () => motion;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.swimTime = clock;
    const wave =
      motion === 'ray'
        ? 'return pow(clamp(abs(p.x)/4.67,0.,1.),1.5)*1.28*sin(2.03*swimTime-.49*p.z-.44*abs(p.x)) + .056*sin(swimTime*2.03-p.z*.51);'
        : motion === 'shark'
          ? 'return (.025+.68*pow(smoothstep(-1.8,3.8,p.z),1.65))*sin(swimTime*2.37-p.z*.97);'
          : 'return (.008+.23*pow(smoothstep(-.65,1.17,p.z),1.65))*sin(tailBeat-p.z*2.86);';
    const axis = motion === 'ray' ? 'vec3(0.,1.,0.)' : 'vec3(1.,0.,0.)';
    shader.vertexShader =
      (motion === 'school' ? 'attribute float tailBeat;\n' : '') +
      'uniform float swimTime; varying vec3 anatomy;float stroke(vec3 p){' +
      wave +
      '}\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n' +
            'vec3 grad=vec3(stroke(position+vec3(.015,0.,0.))-stroke(position-vec3(.015,0.,0.)),0.,stroke(position+vec3(0.,0.,.015))-stroke(position-vec3(0.,0.,.015)))/.03;objectNormal=normalize(objectNormal-grad*dot(' +
            axis +
            ',objectNormal));',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nanatomy=position;transformed+=' + axis + '*stroke(position);',
        );
    const markings =
      motion === 'shark'
        ? [
            'float gills=smoothstep(.54,.72,abs(anatomy.x))*(1.-smoothstep(.20,.46,abs(anatomy.y+.015)));',
            'gills*=smoothstep(-2.37,-2.30,anatomy.z)*(1.-smoothstep(-1.82,-1.73,anatomy.z));',
            'diffuseColor.rgb*=1.-.44*gills*pow(.5+.5*cos((anatomy.z+anatomy.y*.26)*52.),8.);',
            'float mouth=(1.-smoothstep(.012,.045,abs(anatomy.y+.18+.055*cos(anatomy.z*4.))))*smoothstep(-3.29,-3.15,anatomy.z)*(1.-smoothstep(-2.74,-2.61,anatomy.z));diffuseColor.rgb*=1.-.48*mouth;',
          ]
        : motion === 'ray'
          ? [
              'float saddle=abs(abs(anatomy.x)-(.88+.59*(anatomy.z+1.4)));',
              'float stripe=(1.-smoothstep(.04,.36,saddle))*smoothstep(-1.55,-1.22,anatomy.z)*(1.-smoothstep(-.1,.38,anatomy.z));',
              'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.52,.51),.64*stripe);',
            ]
          : [
              'float stripe=1.-smoothstep(.012,.049,abs(anatomy.y+.04*cos(anatomy.z*2.2)));',
              'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.70,.63),stripe*.48);',
            ];
    shader.fragmentShader =
      'varying vec3 anatomy;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n' + markings.join('\n'),
      );
  };
  return material;
}

function paddle(side: number, rear: boolean) {
  const v: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14,
      blade = (0.055 + 0.27 * Math.sin(Math.PI * t) ** 0.8) * (rear ? 0.78 : 1);
    for (let j = 0; j < 14; j++) {
      const a = (TAU * j) / 14;
      v.push(
        side * (t * (rear ? 0.65 : 1.42)),
        Math.sin(a) * (0.035 + blade * 0.22) - 0.16 * t * t,
        t * t * (rear ? 0.34 : 0.77) - Math.sin(Math.PI * t) * 0.16 + Math.cos(a) * blade,
      );
      if (i) {
        const k = (i - 1) * 14 + j,
          m = (i - 1) * 14 + ((j + 1) % 14);
        if (side > 0) indices.push(k, m, k + 14, m, m + 14, k + 14);
        else indices.push(k, k + 14, m, m, k + 14, m + 14);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function turtle() {
  const animal = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: '#92936b', roughness: 0.69, side: THREE.DoubleSide });
  const shell = new THREE.MeshStandardMaterial({ color: '#786547', roughness: 0.54 });
  shell.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 shellP;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshellP=position;');
    shader.fragmentShader =
      'varying vec3 shellP;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          'vec2 uv=shellP.xz*vec2(1.0,1.24);float first=9.,second=9.,cell=0.;',
          'for(int row=-3;row<=3;row++){for(int col=-2;col<=2;col++){vec2 c=vec2(float(col)*.47,(float(row)+.5*mod(abs(float(col)),2.))*.38);',
          'float d=length((uv-c)*vec2(.90,1.0));if(d<first){second=first;first=d;cell=c.x*9.+c.y*17.;}else second=min(second,d);}}',
          'float seam=1.-smoothstep(.008,.036,second-first);float rings=.5+.5*sin(first*91.+.6*sin(cell));',
          'diffuseColor.rgb*=.80+.17*rings+.16*sin(cell+1.1);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.073,.043),.72*seam);',
          'diffuseColor.rgb+=vec3(.07,.046,.019)*(1.-smoothstep(.035,.075,second-first))*(1.-seam);',
        ].join('\n'),
      );
  };
  function part(g: THREE.BufferGeometry, m: THREE.Material, s: Vertex, at: Vertex) {
    const mesh = new THREE.Mesh(g, m);
    mesh.scale.set(...s);
    mesh.position.set(...at);
    animal.add(mesh);
    return mesh;
  }
  part(new THREE.SphereGeometry(1, 42, 26), shell, [0.88, 0.46, 1.21], [0, 0.055, 0]);
  part(new THREE.SphereGeometry(1, 26, 16), skin, [0.81, 0.19, 1.08], [0, -0.18, 0.02]);
  part(new THREE.SphereGeometry(1, 20, 14), skin, [0.2, 0.17, 0.39], [0, -0.08, -1.04]);
  part(new THREE.SphereGeometry(1, 26, 16), skin, [0.27, 0.23, 0.4], [0, -0.07, -1.37]);
  const eye = new THREE.MeshStandardMaterial({ color: '#18211e', roughness: 0.2 });
  for (const side of [-1, 1])
    part(new THREE.SphereGeometry(1, 12, 8), eye, [0.046, 0.056, 0.068], [side * 0.238, -0.005, -1.51]);
  const flippers = [-1, 1].map((side) => ({
    side,
    forward: part(paddle(side, false), skin, [1, 1, 1], [side * 0.62, -0.15, -0.63]),
    rear: part(paddle(side, true), skin, [1, 1, 1], [side * 0.61, -0.17, 0.65]),
  }));
  return { animal, flippers };
}

const schools = [
  { x: 9, z: 24, y: -17, radius: 10, speed: 0.135, count: 32, color: '#c2d8d7' },
  { x: -24, z: 51, y: -21, radius: 15, speed: 0.11, count: 27, color: '#e0c487' },
  { x: 34, z: 98, y: -33, radius: 17, speed: 0.1, count: 31, color: '#89bcc0' },
  { x: -43, z: 178, y: -55, radius: 22, speed: 0.074, count: 23, color: '#b6b8a5' },
  { x: -85, z: -53, y: -30, radius: 15, speed: 0.12, count: 22, color: '#c5cbbc' },
  { x: 92, z: -97, y: -49, radius: 25, speed: 0.082, count: 26, color: '#76abae' },
  { x: -161, z: 78, y: -78, radius: 25, speed: 0.095, count: 21, color: '#c7bd9d' },
  { x: 50, z: 281, y: -110, radius: 28, speed: 0.073, count: 24, color: '#a7bcc2' },
];

export class OceanWildlife {
  private readonly fish: THREE.InstancedMesh;
  private readonly shark: THREE.Mesh;
  private readonly manta: THREE.Mesh;
  private readonly turtle = turtle();
  private readonly pose = new THREE.Object3D();
  private readonly flee: Float32Array;
  private readonly previous: Float32Array;
  private readonly headings: Float32Array;
  private readonly beats: THREE.InstancedBufferAttribute;
  private readonly offsets: Float32Array;
  private readonly clearance = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private lastTime = -Infinity;

  constructor(scene: THREE.Scene, clock: { value: number }) {
    const count = schools.reduce((sum, s) => sum + s.count, 0),
      geo = silverside();
    this.beats = new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.offsets = new Float32Array(count * 5);
    this.flee = new Float32Array(count * 3);
    this.previous = new Float32Array(count * 3);
    this.headings = new Float32Array(count);
    geo.setAttribute('tailBeat', this.beats);
    this.fish = new THREE.InstancedMesh(geo, swimmingMaterial(clock, 'school'), count);
    this.fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fish.frustumCulled = false;
    const tint = new THREE.Color();
    let n = 0;
    for (const school of schools)
      for (let k = 0; k < school.count; k++, n++) {
        for (let j = 0; j < 5; j++) this.offsets[n * 5 + j] = seed(n * 17 + j + 1);
        this.beats.setX(n, seed(n + 0.9) * TAU);
        this.fish.setColorAt(n, tint.set(school.color).multiplyScalar(0.72 + seed(n + 0.4) * 0.48));
      }
    this.shark = new THREE.Mesh(shark(), swimmingMaterial(clock, 'shark'));
    this.manta = new THREE.Mesh(manta(), swimmingMaterial(clock, 'ray'));
    this.shark.name = 'Reef shark';
    this.manta.name = 'Reef manta';
    this.turtle.animal.name = 'Green sea turtle';
    this.turtle.animal.scale.setScalar(1.13);
    this.shark.castShadow = this.manta.castShadow = true;
    this.turtle.animal.traverse((part) => {
      if (part instanceof THREE.Mesh) part.castShadow = true;
    });
    scene.add(this.fish, this.shark, this.manta, this.turtle.animal);
  }

  update(time: number, sub: THREE.Vector3, dt: number) {
    const fresh = time - this.lastTime > 0.8;
    this.lastTime = time;
    this.patrol(this.shark, time * 0.095 + 1.3, 18, 42, 15, 22, -21, 2.4);
    this.patrol(this.manta, time * 0.079 + 2.9, -10, 33, 13, 19, -17.8, 2.2);
    this.patrol(this.turtle.animal, time * 0.083, -10, 19, 6, 9, -21.5, 1.4);
    [this.shark, this.manta, this.turtle.animal].forEach((animal, i) => {
      const p = animal.position,
        dx = p.x - sub.x,
        dy = p.y - sub.y,
        dz = p.z - sub.z;
      const d = Math.hypot(dx, dy, dz),
        alert = 1 - THREE.MathUtils.smoothstep(d, 2, 19);
      const offset = this.clearance[i],
        k = fresh ? 1 : -Math.expm1(-dt * (alert > 0.08 ? 2.2 : 0.92));
      const reach = ((i === 1 ? 13 : 10) * alert) / Math.max(0.25, d);
      offset.x += (dx * reach - offset.x) * k;
      offset.y += ((dy - 0.35) * reach - offset.y) * k;
      offset.z += (dz * reach - offset.z) * k;
      p.add(offset);
      p.y = Math.min(-3.2, Math.max(reefClearance(p.x, p.z), p.y));
    });
    const beat = time * 2.45,
      glide = 0.23 + 0.77 * THREE.MathUtils.smoothstep(Math.sin(time * 0.39), -0.83, 0.28);
    for (const { side, forward, rear } of this.turtle.flippers) {
      forward.rotation.set(
        0.1 * Math.cos(beat) * glide,
        side * (0.08 + 0.4 * Math.cos(beat) * glide),
        side * (0.04 + 0.62 * Math.sin(beat) * glide),
        'YXZ',
      );
      rear.rotation.y = side * (0.29 + 0.12 * Math.sin(beat * 0.51 + 0.4));
    }
    let n = 0;
    for (const [si, school] of schools.entries()) {
      const t = time * school.speed + si * 1.73,
        r = school.radius;
      const cx = school.x + r * (Math.sin(t) + 0.27 * Math.sin(2.19 * t)),
        cz = school.z + r * (1.3 * Math.cos(0.81 * t + 0.32) + 0.16 * Math.sin(2.05 * t));
      const vx = r * (Math.cos(t) + 0.5913 * Math.cos(2.19 * t)),
        vz = r * (-1.053 * Math.sin(0.81 * t + 0.32) + 0.328 * Math.cos(2.05 * t));
      const norm = Math.hypot(vx, vz) || 1,
        fx = vx / norm,
        fz = vz / norm;
      for (let i = 0; i < school.count; i++, n++) {
        const k = n * 5,
          o = n * 3,
          ox = (this.offsets[k] - 0.5) * 8.6,
          along = (this.offsets[k + 1] - 0.5) * 11;
        const phase = time * 0.84 + this.offsets[k + 4] * TAU;
        let x = cx + ox * fz + along * fx + 0.48 * Math.sin(phase),
          z = cz - ox * fx + along * fz + 0.43 * Math.cos(phase * 1.13);
        let y = school.y + (this.offsets[k + 2] - 0.5) * 5.2 + 1.03 * Math.sin(t + phase * 0.4);
        let ex = 0,
          ey = 0,
          ez = 0,
          alert = 0;
        for (let h = 0; h < 2; h++) {
          const threat = h ? this.shark.position : sub,
            range = h ? 11 : 20;
          const dx = x - threat.x,
            dy = y - threat.y,
            dz = z - threat.z,
            d = Math.max(0.25, Math.hypot(dx, dy, dz));
          const a = 1 - THREE.MathUtils.smoothstep(d, 3, range);
          ex += (dx / d) * a * 8.2;
          ey += (dy / d) * a * 4.2;
          ez += (dz / d) * a * 8.2;
          alert = Math.max(alert, a);
        }
        const blend = fresh ? 1 : -Math.expm1(-dt * (alert > 0.15 ? 3.8 : 1.3));
        this.flee[o] += (ex - this.flee[o]) * blend;
        this.flee[o + 1] += (ey - this.flee[o + 1]) * blend;
        this.flee[o + 2] += (ez - this.flee[o + 2]) * blend;
        x += this.flee[o];
        z += this.flee[o + 2];
        y = Math.max(expeditionSeafloor(x, z) + 1.2, y + this.flee[o + 1]);
        const dx = fresh ? fx : x - this.previous[o],
          dy = fresh ? 0 : y - this.previous[o + 1],
          dz = fresh ? fz : z - this.previous[o + 2];
        const yaw = Math.hypot(dx, dz) > 0.0001 ? Math.atan2(-dx, -dz) : this.headings[n];
        const turn = Math.atan2(Math.sin(yaw - this.headings[n]), Math.cos(yaw - this.headings[n]));
        this.headings[n] = fresh ? yaw : this.headings[n] + turn * -Math.expm1(-dt * 6);
        this.previous[o] = x;
        this.previous[o + 1] = y;
        this.previous[o + 2] = z;
        this.pose.position.set(x, y, z);
        this.pose.rotation.set(
          THREE.MathUtils.clamp(Math.atan2(dy, Math.max(0.001, Math.hypot(dx, dz))), -0.37, 0.37),
          this.headings[n],
          fresh ? 0 : THREE.MathUtils.clamp(turn * 0.35, -0.34, 0.34),
          'YXZ',
        );
        const size = 0.27 + this.offsets[k + 3] * 0.39;
        this.pose.scale.set(size * (si % 3 === 1 ? 0.84 : 1), size * (si % 3 === 1 ? 1.32 : 1), size);
        this.pose.updateMatrix();
        this.fish.setMatrixAt(n, this.pose.matrix);
        this.beats.setX(n, (this.beats.getX(n) + dt * (4.9 + 3 * this.offsets[k + 1] + alert * 6.1)) % TAU);
      }
    }
    this.fish.instanceMatrix.needsUpdate = true;
    this.beats.needsUpdate = true;
  }

  private patrol(
    animal: THREE.Object3D,
    t: number,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    y: number,
    drift: number,
  ) {
    const x = cx + rx * (Math.cos(t) + 0.24 * Math.sin(t * 1.91)),
      z = cz + rz * (Math.sin(t * 0.86) + 0.22 * Math.sin(t * 1.72 + 0.5));
    const dx = rx * (-Math.sin(t) + 0.4584 * Math.cos(t * 1.91)),
      dz = rz * (0.86 * Math.cos(t * 0.86) + 0.3784 * Math.cos(t * 1.72 + 0.5));
    const dy = drift * 1.53 * Math.cos(t * 1.53);
    animal.position.set(x, Math.max(y + Math.sin(t * 1.53) * drift, expeditionSeafloor(x, z) + 3.3), z);
    animal.rotation.set(
      Math.atan2(dy, Math.hypot(dx, dz)),
      Math.atan2(-dx, -dz),
      0.11 * Math.sin(t * 0.91),
      'YXZ',
    );
  }
}

const reefClearance = (x: number, z: number) => expeditionSeafloor(x, z) + 2.8;
