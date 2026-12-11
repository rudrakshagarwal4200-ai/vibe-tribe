import * as THREE from 'three';
import { MAINLAND, WORLD_DECKS, type WorldDeck } from '../shared/sky-district.ts';
import { SHOWCASE_ISLAND } from '../shared/showcase.ts';
import { ARENA } from '../shared/island-venues.ts';
import type { City } from './world.ts';

export const COASTAL_WATER = 'Coastal water';
const SEA_LEVEL = -12.5;
const TAU = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);

function tile(name: string, color = true) {
  const map = new THREE.TextureLoader().load('/coastal/' + name + '.webp');
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

export function applyCoastalMaterials(city: City) {
  const asphalt = city.material('asphalt');
  asphalt.map = tile('asphalt_02');
  asphalt.normalMap = tile('asphalt_02-normal', false);
  asphalt.normalScale.set(0.32, 0.32);
  asphalt.color.set('#a7a59f');
  const concrete = tile('concrete_floor_02');
  city.material('pavement').map = concrete;
  city.material('pavement').color.set('#e0d6c4');
  city.material('concrete').map = concrete;
  city.material('concrete').color.set('#dfd1bb');
  city.materials.set(
    'coast-plaster',
    new THREE.MeshStandardMaterial({ map: tile('painted_plaster_wall'), roughness: 0.9 }),
  );
  city.materials.set(
    'coast-sand',
    new THREE.MeshStandardMaterial({
      map: tile('coast_sand_01'),
      color: '#d0be94',
      roughness: 1,
      side: THREE.DoubleSide,
    }),
  );
}

export class CoastalWater {
  private readonly day = { value: 1 };
  private readonly time = { value: 0 };
  private readonly sky = { value: new THREE.Color() };
  private readonly sun = { value: new THREE.Vector3() };
  readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const sites = WORLD_DECKS.map((deck) => new THREE.Vector3(deck.x, deck.z, coastRadius(deck)));
    const shader = new THREE.ShaderMaterial({
      name: 'Coastal water',
      uniforms: {
        day: this.day,
        time: this.time,
        horizon: this.sky,
        sunDir: this.sun,
        sites: { value: sites },
      },
      vertexShader: `
        varying vec3 waterPos;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.0);
          waterPos = p.xyz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        varying vec3 waterPos;
        uniform float time;
        uniform float day;
        uniform vec3 horizon;
        uniform vec3 sunDir;
        uniform vec3 sites[5];
        void main() {
          vec2 p = waterPos.xz;
          vec3 eye = normalize(cameraPosition - waterPos);
          float rip = sin(p.x * .64 + p.y * .32 - time * 1.4) * .53
                    + sin(p.x * -.84 + p.y * .51 + time * 1.78) * .33
                    + sin(p.y * 2.1 + p.x * .44 - time * 2.8) * .14;
          float sw = sin(p.x * .14 + p.y * .18 + time * .5);
          float dist = 2000.0;
          for (int i=0; i<5; i++) {
            vec3 site = sites[i];
            vec2 offset = p - site.xy;
            float shape = (sin(offset.x * .19) + cos(offset.y * .23)) * .85;
            dist = min(dist, length(offset) - site.z + shape);
          }
          float shoal = 1.0 - smoothstep(0.5, 23.0, dist);
          float fresnel = pow(1.0 - max(eye.y, 0.0), 3.0);
          vec3 deep = mix(vec3(.009,.027,.043), vec3(.017,.19,.23), day);
          vec3 shallows = mix(vec3(.021,.092,.104), vec3(.058,.51,.43), day);
          vec3 water = mix(deep, shallows, shoal) * (1.0 + rip * .12 + sw * .085);
          float viewingDistance = length(cameraPosition - waterPos);
          vec3 n = normalize(vec3(rip * .13, 1.0, sw * .14));
          float sparkle = pow(max(dot(reflect(-sunDir, n), eye), 0.0), 42.0) * (.35 + rip * .26);
          water += vec3(1.0, .64, .34) * sparkle * day * .8;
          float crest = sin(dist * 2.75 - time * 1.65 + sw * 1.6);
          float foam = (1.0 - smoothstep(1.5, 6.6, abs(dist))) * smoothstep(.74,.99,crest + rip * .28);
          water = mix(water, vec3(.62,.86,.82) * (.21 + day * .59), foam * .75);
          water = mix(water, horizon * .99, clamp(fresnel * .37 + smoothstep(150.0, 660.0, viewingDistance), 0.0, 1.0));
          gl_FragColor = vec4(water, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), shader);
    this.mesh.name = COASTAL_WATER;
    this.mesh.position.y = SEA_LEVEL;
    scene.add(this.mesh);
  }

  illuminate(horizon: THREE.Color, sun: THREE.Vector3, strength: number) {
    this.sky.value.copy(horizon);
    this.sun.value.copy(sun);
    this.day.value = THREE.MathUtils.smoothstep(strength, 0.08, 2.85);
  }

  animate(time: number) {
    this.time.value = time;
  }
}

function coastRadius(deck: WorldDeck) {
  return deck.radius * (deck.id === 'mainland' ? 0.98 : 0.945);
}

// Colored strips are below the playable deck and meet the sea just past the rock face.
export function addBeaches(city: City) {
  for (const [index, deck] of WORLD_DECKS.entries()) {
    const geo = new THREE.PlaneGeometry(1, 1, 120, 3);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const radius = coastRadius(deck);
    for (let i = 0; i < pos.count; i++) {
      const angle = ((i % 121) / 120) * TAU;
      const width = Math.floor(i / 121) / 3;
      const sandbar = 2.1 + (0.5 + 0.5 * Math.sin(angle * 3 + index * 1.72)) ** 4 * 6.1;
      const edge = radius + 1.6 * Math.sin(angle * 13 + index) + sandbar * width;
      const x = Math.cos(angle) * edge;
      const z = Math.sin(angle) * edge;
      pos.setXYZ(i, x, SEA_LEVEL + 2.7 - width * 2.95, z);
      uv.setXY(i, x / 4.5, z / 4.5);
    }
    geo.computeVertexNormals();
    city.add(geo, city.material('coast-sand'), new THREE.Vector3(deck.x, 0, deck.z));
  }
}

function palm(city: City, x: number, z: number, size: number, seed: number, y = 0) {
  const bend = seed * 2.4;
  const floor = new THREE.Vector3(x, y, z);
  const trunk = new THREE.CylinderGeometry(0.115, 0.325, size, 9, 14);
  const points = trunk.attributes.position;
  const lean = new THREE.Vector2(Math.sin(bend), Math.cos(bend)).multiplyScalar(size * 0.16);
  for (let i = 0; i < points.count; i++) {
    const t = points.getY(i) / size + 0.5;
    const ridge = Math.floor(t * 14) % 2 ? 1.15 : 0.88;
    points.setX(i, points.getX(i) * ridge + lean.x * t ** 2);
    points.setZ(i, points.getZ(i) * ridge + lean.y * t ** 2);
  }
  trunk.computeVertexNormals();
  city.add(trunk, city.material('bark'), floor.clone().addScaledVector(up, size / 2));
  floor.set(x + lean.x, size + y, z + lean.y);
  city.add(new THREE.SphereGeometry(0.26, 8, 6), city.material('#48663a'), floor);
  for (let tier = 0; tier < 2; tier++) {
    for (let leaf = 0; leaf < 7; leaf++) {
      const angle = seed + (leaf * TAU) / 7 + tier * 0.37;
      const length = (1.8 + (size - 4) * 0.29 + 0.35 * Math.sin(leaf * 2.72 + seed)) * (tier ? 0.8 : 1);
      const segments = 9;
      const positions: number[] = [];
      const uv: number[] = [];
      const indices: number[] = [];
      for (let n = 0; n <= segments; n++) {
        const t = n / segments;
        const height = Math.sin(t * Math.PI) * (0.48 + tier * 0.46) - t * (tier ? 0.34 : 0.92);
        const half = Math.sin(t * Math.PI) ** 0.82 * (n % 2 ? 0.42 : 0.27);
        const d = length * t;
        positions.push(
          d,
          height,
          0,
          d + 0.13,
          height - half * 0.43,
          -half,
          d + 0.13,
          height - half * 0.43,
          half,
        );
        uv.push(t, 0.5, t, 0, t, 1);
        if (n < segments) {
          const k = n * 3;
          indices.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k, k + 2, k + 3, k + 2, k + 5, k + 3);
        }
      }
      const blade = new THREE.BufferGeometry();
      blade.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      blade.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      blade.setIndex(indices);
      blade.computeVertexNormals();
      city.add(
        blade,
        city.material(leaf % 3 ? 'coast-palm-light' : 'coast-palm-dark'),
        floor,
        new THREE.Euler(0, angle, 0),
      );
    }
  }
}

function renderOceanDistrict(city: City) {
  // Distant skyline is scenery; place it past the flight and pedestrian boundary.
  const render = (shift: number, shore: number, count: number) => {
    city.box(shift, SEA_LEVEL - 0.55, shore, count * 9, 4, 26, '#587b79', -0.16);
    for (let i = 0; i < count; i++) {
      const n = (i * 19 + 13) % 31;
      const x = shift + (i - count / 2) * 8.7;
      const z = shore + (i % 3) * 5.1 + (i - count / 2) * 1.5;
      const h = 9 + (n % 7) * 3.7 + (i % 8 === 0 ? 12 : 0);
      const w = 6 + (n % 4);
      const finish = ['#536971', '#6a858b', '#8a9696', '#537780'][i % 4];
      city.box(x, SEA_LEVEL + h / 2, z, w, h, 8 + (n % 6), finish);
      if (i % 3 !== 1) city.box(x, SEA_LEVEL + h + 1.2, z, w * 0.58, 2.4, 4, finish);
      for (let floor = 3; floor < h - 1; floor += 2.7) {
        city.box(
          x,
          SEA_LEVEL + floor,
          z + (8 + (n % 6)) / 2 + 0.025,
          w - 0.56,
          0.31,
          0.05,
          'coast-skyline-glass',
        );
      }
    }
  };
  render(24, -390, 26);
  render(373, -122, 13);
}

function districtNeon(city: City) {
  for (const [key, color] of [
    ['coast-mint', '#7cf4ca'],
    ['coast-coral', '#f78b65'],
    ['coast-amber', '#f4c27c'],
    ['coast-orchid', '#d9a1ff'],
    ['coast-skyline-glass', '#91bac0'],
  ]) {
    city.materials.set(
      key,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: key.endsWith('glass') ? 0.28 : 0.78,
        roughness: 0.38,
      }),
    );
  }

  // Brushed aluminium and fluorescent arrivals gate; vertical elements sit outside the footway.
  const airportZ = -177;
  for (const side of [-1, 1]) {
    city.box(side * 5.4, 2.05, airportZ, 0.7, 4.1, 0.54, 'coast-plaster');
    city.box(side * 5.02, 2.18, airportZ, 0.06, 3.42, 0.22, 'coast-mint');
  }
  city.box(0, 4.1, airportZ, 11.4, 0.94, 0.58, '#303e45');
  city.box(0, 3.68, airportZ + 0.31, 11, 0.08, 0.1, 'coast-mint');
  city.sign(
    'UNION INTERNATIONAL  /  ARRIVALS',
    0,
    4.13,
    airportZ + 0.31,
    9.4,
    0.47,
    '#263d47',
    0,
    '700 49px sans-serif',
  );

  // Distinct shoreline promenades augment the existing venues and quest access.
  for (const [title, x, z, yaw, tone] of [
    ['LANTERN REACH', 176, -6.5, -Math.PI / 2, 'coast-mint'],
    ['WATCH BRIDGE  /  CINEMA', -176.5, -6.5, Math.PI / 2, 'coast-orchid'],
    ['SOUTHWATCH  /  NIGHT MARKET', -6.9, 176.4, Math.PI, 'coast-coral'],
  ] as const) {
    city.box(x, 1.42, z, 0.17, 2.84, 0.17, '#344244');
    city.box(x, 2.84, z, 3.7, 0.69, 0.17, '#26383c', yaw);
    city.box(x, 2.51, z, 3.73, 0.045, 0.18, tone, yaw);
    city.sign(
      title,
      x + Math.sin(yaw) * 0.095,
      2.87,
      z + Math.cos(yaw) * 0.095,
      3.52,
      0.47,
      '#213433',
      yaw,
      '700 59px sans-serif',
    );
  }
  const { x, z, width, depth } = ARENA;
  for (const side of [-1, 1]) {
    const wall = z + depth / 2 + 0.06;
    for (let tier = 0; tier < 3; tier++) {
      city.box(
        x + side * (width / 2 - 1.7 - tier * 0.61),
        2 + tier * 0.34,
        wall,
        0.105,
        2.8 - tier * 0.53,
        0.08,
        'coast-orchid',
      );
    }
  }
  for (const [z, width] of [
    [-9, 7.2],
    [27.5, 6.3],
  ]) {
    // Outlined paint on existing plaza paving.
    for (const side of [-1, 1]) city.box(side * width, 0.035, z, 0.11, 0.016, 5.2, 'coast-amber');
  }
}

export function addCoastalWorld(city: City) {
  districtNeon(city);
  addBeaches(city);
  renderOceanDistrict(city);
  for (const [key, color] of [
    ['coast-palm-light', '#527446'],
    ['coast-palm-dark', '#314f34'],
  ]) {
    city.materials.set(
      key,
      new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }),
    );
  }
  // Inset in landscaped strips beside bridge landings, sidewalks and venue approaches.
  const streets: [number, number, number?][] = [
    [-12.2, 17],
    [12.2, 18],
    [-12.2, 32],
    [12.2, 43],
    [11.5, -17],
    [-14.4, -25],
    [-15.5, 74],
    [15.5, 74],
    [-19, 101],
    [22, 99],
    [-41, 59],
    [37, 59],
    [-17, -121],
    [17, -121],
    [125, -9],
    [123, 9],
    [-125, -10],
    [-124, 11],
    [-20, -187],
    [15, -181],
    [-38, -215],
    [41, -215],
    [-46, -250],
    [51, -235],
    [176, -15],
    [176, 17],
    [189, -32],
    [213, -36],
    [241, -23],
    [243, 18],
    [219, 38],
    [197, 34],
    [-177, -16],
    [-177, 17],
    [-210, -36],
    [-228, -30],
    [-234, 20],
    [-217, 34],
    [-15, 178],
    [12, 182],
    [-30, 185],
    [32, 193],
    [38, 215],
    [-33, 224],
    [13, 248],
    [-14, 247],
    [12, 46, SHOWCASE_ISLAND.y],
    [-15, 45, SHOWCASE_ISLAND.y],
    [-37, 23, SHOWCASE_ISLAND.y],
    [34, -29, SHOWCASE_ISLAND.y],
    [-13, -45, SHOWCASE_ISLAND.y],
  ];
  for (const [i, [x, z, y]] of streets.entries()) palm(city, x, z, 4.7 + ((i * 23) % 19) / 8, i, y ?? 0);
  // Scatter palms along the outer mainland instead of along the road.
  for (let i = 0; i < 19; i++) {
    const angle = (i * TAU) / 19 + 0.14;
    const x = Math.cos(angle) * (MAINLAND.radius - 4.2);
    const z = Math.sin(angle) * (MAINLAND.radius - 4.2);
    if (Math.min(Math.abs(x), Math.abs(z)) > 12) palm(city, x, z, 5.3 + (i % 4) * 0.4, i + 71);
  }
  return new CoastalWater(city.scene);
}
