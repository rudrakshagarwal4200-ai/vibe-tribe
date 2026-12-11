import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Point = [number, number, number];
type Section = [z: number, width: number, bottom: number, top: number];
type Profile = (width: number, bottom: number, top: number, z: number) => number[][];

export interface RoadModel {
  exterior: THREE.Group;
  lights(enabled: boolean): void;
  animate(speed: number, steer: number, braking: boolean, distance: number, dt: number): void;
  dispose?(): void;
}

// Closed rings keep the bonnet, shoulders and rear haunches continuous as their widths change.
function loft(sections: Section[], profile: Profile) {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  let n = 0;
  for (const [z, width, bottom, top] of sections) {
    const ring = profile(width, bottom, top, z);
    n = ring.length;
    for (const [x, y] of ring) positions.push(x, y, z);
  }
  for (let k = 0; k < sections.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a = k * n + i, b = k * n + (i + 1) % n;
      indices.push(a, a + n, b, b, a + n, b + n);
    }
  }
  const v = (i: number) => new THREE.Vector3().fromArray(positions, i * 3);
  for (let k = 0; k < sections.length; k++) {
    for (let i = 0; i < n; i++) {
      const j = k * n + i;
      const across = v(k * n + (i + 1) % n).sub(v(j)).normalize().add(v(j).sub(v(k * n + (i + n - 1) % n)).normalize());
      const along = v(Math.min(sections.length - 1, k + 1) * n + i).sub(v(j)).normalize()
        .add(v(j).sub(v(Math.max(0, k - 1) * n + i)).normalize());
      const normal = along.cross(across).normalize(); normals.push(normal.x, normal.y, normal.z);
    }
  }
  // End caps have their own normals so their long triangles cannot dent the sheet panels.
  for (const side of [-1, 1]) {
    const source = side < 0 ? 0 : (sections.length - 1) * n, base = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const p = v(source + i); positions.push(p.x, p.y, p.z); normals.push(0, 0, side);
    }
    for (let i = 1; i < n - 1; i++) indices.push(base, base + i + (side > 0 ? 1 : 0), base + i + (side < 0 ? 1 : 0));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

function joined(parts: THREE.BufferGeometry[]) {
  const common = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    if (g !== part) part.dispose();
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'color') g.deleteAttribute(key);
    return g;
  });
  const result = mergeGeometries(common);
  for (const part of common) part.dispose();
  return result;
}
const box = (w: number, h: number, d: number, at: Point) => new THREE.BoxGeometry(w, h, d).translate(...at);
const round = (w: number, h: number, d: number, radius: number, at: Point) =>
  new RoundedBoxGeometry(w, h, d, 2, radius).translate(...at);
function strut(a: Point, b: Point, width: number, depth: number) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const axis = end.clone().sub(start);
  const frame = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
  const mid = start.lerp(end, 0.5);
  return new THREE.BoxGeometry(width, axis.length(), depth).applyQuaternion(frame).translate(mid.x, mid.y, mid.z);
}
/** A small moulded bead with rounded bends, usable across a lamp, pillar or panel line. */
function bead(path: Point[], radius: number, scaleY = 1) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(p[0], p[1] / scaleY, p[2])));
  return new THREE.TubeGeometry(curve, Math.max(6, (path.length - 1) * 4), radius, 7, false).scale(1, scaleY, 1);
}
function tinted(g: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), data = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < data.length; i += 3) { data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return g;
}
const WHEEL_R = 0.31, HALF_TRACK = 0.759, HALF_BASE = 1.03;
const axle = (radius: number, width: number, x = 0) =>
  new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(-Math.PI / 2).translate(x, 0, 0);

function wheelGeometry() {
  // Revolve one continuous crown and round the shoulders into the sidewalls.
  const tyreProfile = [[0.198, -0.105], [0.248,-0.106], [0.282, -0.096], [0.304,-0.077],
    [WHEEL_R,-0.048],[WHEEL_R,0.048],[0.304,0.077],[0.282,0.096],[0.248,0.106],[0.198,0.105]];
  const tyre = new THREE.LatheGeometry(tyreProfile.map(([r, x]) => new THREE.Vector2(r, x)), 28).rotateZ(-Math.PI / 2);
  const parts = [tinted(tyre, '#252a2d')];
  for (const side of [-1, 1]) {
    parts.push(
      tinted(new THREE.TorusGeometry(0.235, 0.004, 4, 24).rotateY(Math.PI / 2).translate(side * 0.106, 0, 0), '#343a3d'),
      tinted(axle(0.212, 0.012, side * 0.098), '#344047'),
      tinted(new THREE.TorusGeometry(0.187, 0.012, 5, 24).rotateY(Math.PI / 2).translate(side * 0.108, 0, 0), '#d0d6d4'),
      tinted(axle(0.063, 0.016, side * 0.112), '#c7cfcf'),
    );
    for (let i = 0; i < 7; i++) {
      const spoke = new THREE.BoxGeometry(0.013, 0.046, 0.162).rotateX(0.22 * side)
        .translate(side * 0.108, 0, 0.104).rotateX(i * Math.PI * 2 / 7);
      parts.push(tinted(spoke, '#a3b1b9'));
    }
  }
  return joined(parts);
}

function coachGeometry() {
  const shoulder: Profile = (w, bottom, top) => [
    [0, top], [w * 0.68, top - 0.024], [w * 0.91, top - 0.078], [w, top - 0.155],
    [w * 0.984, bottom + 0.035], [w * 0.91, bottom], [0, bottom - 0.012], [-w * 0.91, bottom],
    [-w * 0.984, bottom + 0.035], [-w, top - 0.155], [-w * 0.91, top - 0.078], [-w * 0.68, top - 0.024],
  ];
  const body: Section[] = [[-1.79, 0.60, 0.39, 0.71], [-1.72, 0.75, 0.33, 0.78], [-1.57, 0.828, 0.285, 0.825]];
  for (const centre of [-HALF_BASE, HALF_BASE]) {
    for (let i = 0; i <= 16; i++) {
      const angle = i * Math.PI / 16;
      const z = centre - 0.367 * Math.cos(angle);
      body.push([z, 0.844 + 0.018 * Math.sin(angle), 0.302 + 0.363 * Math.sin(angle), centre < 0 ? 0.876 : 0.852 - 0.032 * (z - centre)]);
    }
    if (centre < 0) body.push([-0.4, 0.83, 0.277, 0.861], [0.39, 0.832, 0.277, 0.85]);
  }
  body.push([1.55, 0.816, 0.28, 0.79], [1.73, 0.724, 0.33, 0.723], [1.808, 0.595, 0.391, 0.654]);
  const canopy: Profile = (w, low, high) => [
    [0, high + 0.011], [w * 0.63, high], [w * 0.78, high - (high - low) * 0.08],
    [w * 0.87, high - (high - low) * 0.26], [w, low + 0.025], [w * 0.98, low], [-w * 0.98, low],
    [-w, low + 0.025], [-w * 0.87, high - (high - low) * 0.26], [-w * 0.78, high - (high - low) * 0.08], [-w * 0.63, high],
  ];
  const cabin = loft([[-1.43, 0.62, 0.813, 0.87], [-1.24, 0.695, 0.815, 1.02],
    [-0.88, 0.754, 0.816, 1.31], [-0.56, 0.756, 0.817, 1.378], [-0.23, 0.753, 0.819, 1.392],
    [0.16, 0.743, 0.819, 1.33], [0.36, 0.716, 0.815, 1.20], [0.77, 0.663, 0.81, 0.899]], canopy);
  const roof = loft([[-0.975, 0.495, 1.256, 1.267], [-0.88, 0.567, 1.289, 1.327],
    [-0.55, 0.594, 1.363, 1.401], [-0.23, 0.595, 1.377, 1.415], [0.148, 0.55, 1.321, 1.35],
    [0.224, 0.48, 1.302, 1.312]], canopy);
  const paint = [loft(body, shoulder), roof];
  const trim = [
    bead([[-0.752,0.414,1.69],[-0.58,0.415,1.815],[0,0.41,1.822],[0.58,0.415,1.815],[0.752,0.414,1.69]], 0.031, 0.68),
    bead([[-0.73,0.424,-1.66],[-0.56,0.425,-1.789],[0,0.419,-1.803],[0.56,0.425,-1.789],[0.73,0.424,-1.66]], 0.029, 0.76),
    round(0.755, 0.122, 0.054, 0.026, [0, 0.493, 1.814]), round(0.398, 0.126, 0.038, 0.018, [0, 0.55, -1.796]),
  ];
  const bright: THREE.BufferGeometry[] = [box(0.325, 0.083, 0.013, [0, 0.55, -1.818]),
    box(0.21, 0.065, 0.013, [0, 0.493, 1.845])];
  const heads: THREE.BufferGeometry[] = [], tails: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    paint.push(
      bead([[s * 0.649,0.854,0.741],[s * 0.659,1.088,0.478],[s * 0.605,1.277,0.225],[s * 0.565,1.33,0.154]],0.025),
      bead([[s * 0.642,0.851,-1.385],[s * 0.668,1.035,-1.22],[s * 0.637,1.225,-0.965],[s * 0.58,1.315,-0.86]],0.034),
      round(0.164, 0.102, 0.187, 0.04, [s * 0.847, 0.968, 0.474]),
    );
    trim.push(
      bead([[s * 0.76,0.844,-0.363],[s * 0.733,1.024,-0.384],[s * 0.678,1.229,-0.413],[s * 0.595,1.37,-0.446]], 0.033),
      strut([s * 0.703, 0.899, 0.422], [s * 0.824, 0.952, 0.475], 0.045, 0.043),
      box(0.043, 0.055, 1.24, [s * 0.811, 0.309, 0]),
      strut([s * 0.824, 0.717, -0.39], [s * 0.819, 0.346, -0.413], 0.009, 0.011),
    );
    bright.push(strut([s * 0.75, 0.827, -1.006], [s * 0.74, 0.839, 0.495], 0.026, 0.023),
      box(0.026, 0.025, 0.116, [s * 0.844, 0.71, -0.248]), box(0.026, 0.025, 0.116, [s * 0.844, 0.712, -0.81]));
    const frontLine: Point[] = [[s * 0.345,0.603,1.815],[s * 0.525,0.604,1.816],[s * 0.633,0.613,1.786],[s * 0.746,0.632,1.684]];
    const tailLine: Point[] = [[s * 0.234,0.641,-1.798],[s * 0.54,0.646,-1.798],[s * 0.633,0.655,-1.779],[s * 0.748,0.665,-1.681]];
    trim.push(bead(frontLine,0.034,1.03),bead(tailLine,0.031,1.13));
    heads.push(bead(frontLine.map(([x,y,z]) => [x,y+0.01,z+0.028]),0.014,0.72));
    tails.push(bead(tailLine.map(([x,y,z]) => [x,y+0.009,z-0.028]),0.018,0.74));
    for (const y of [0.474,0.501,0.522]) {
      bright.push(box(0.211,0.005,0.008,[s*0.235,y,1.842]));
    }
  }
  return { shell: joined(paint), glass: cabin, trim: joined(trim), bright: joined(bright), heads: joined(heads), tails: joined(tails) };
}

function distantGeometry(color: string) {
  // At city-block distance the tyres, coachwork and windows occupy a few dozen pixels together.
  const slab: Profile = (w, low, high) => [[0,high],[w*0.84,high-0.024],[w,high-0.105],
    [w*0.95,low],[-w*0.95,low],[-w,high-0.105],[-w*0.84,high-0.024]];
  const roofline: Profile = (w, low, high) => [[0,high],[w*0.73,high-0.027],[w,low],[-w,low],[-w*0.73,high-0.027]];
  const parts = [
    tinted(loft([[-1.79,0.63,0.35,0.70],[-1.51,0.81,0.30,0.84],[-1.03,0.84,0.57,0.87],
      [-0.65,0.84,0.29,0.86],[0.63,0.84,0.29,0.85],[1.03,0.84,0.57,0.83],[1.52,0.81,0.29,0.78],[1.808,0.60,0.39,0.66]],slab),color),
    tinted(loft([[-1.43,0.62,0.81,0.87],[-0.86,0.754,0.816,1.32],[-0.30,0.75,0.82,1.39],[0.16,0.743,0.82,1.33],[0.77,0.663,0.81,0.899]],roofline),'#344d56'),
    tinted(loft([[-0.87,0.55,1.296,1.332],[-0.31,0.59,1.374,1.408],[0.16,0.55,1.308,1.34]],roofline),color),
  ];
  for (const side of [-1,1]) {
    for (const z of [-HALF_BASE,HALF_BASE]) {
      const wheel = new THREE.CylinderGeometry(WHEEL_R,WHEEL_R,0.203,10).rotateZ(Math.PI/2).translate(side * HALF_TRACK,WHEEL_R,z);
      parts.push(tinted(wheel,'#272b2e'));
    }
    parts.push(tinted(box(0.29,0.042,0.018,[side*0.47,0.61,1.80]),'#ddd8c5'),
      tinted(box(0.34,0.051,0.018,[side*0.41,0.65,-1.79]),'#b74638'));
  }
  return joined(parts);
}

export function createCarFactory() {
  const parts = coachGeometry(), wheel = wheelGeometry();
  const glass = new THREE.MeshStandardMaterial({ color: '#304b59', metalness: 0.37, roughness: 0.17 });
  const trim = new THREE.MeshStandardMaterial({ color: '#202c32', roughness: 0.69 });
  const satin = new THREE.MeshStandardMaterial({ color: '#c0c6bc', metalness: 0.58, roughness: 0.34 });
  const tread = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.61, metalness: 0.16 });
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff2d0' }), lens = new THREE.MeshStandardMaterial({ color: '#a7b4b3', roughness: 0.19 });
  const tail = new THREE.MeshBasicMaterial({ color: '#bc483e' }), brake = new THREE.MeshBasicMaterial({ color: '#ff7461' });
  const paints = new Map<string, THREE.MeshStandardMaterial>();
  const distant = new Map<string, THREE.BufferGeometry>();
  const farMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.19 });
  return (color: string): RoadModel => {
    let paint = paints.get(color);
    if (!paint) {
      paint = new THREE.MeshStandardMaterial({ color, metalness: 0.39, roughness: 0.26 });
      paints.set(color, paint);
    }
    const exterior = new THREE.Group(), suspension = new THREE.Group(), coach = new THREE.Group();
    exterior.name = 'District touring car'; suspension.name = 'Sprung chassis';
    suspension.position.y = 0.42; coach.position.y = -suspension.position.y;
    const lod = new THREE.LOD(), near = new THREE.Group();
    near.add(suspension); suspension.add(coach); exterior.add(lod);
    const main = new THREE.Mesh(parts.shell, paint); main.castShadow = true; main.receiveShadow = true;
    const front = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(parts.heads, lamp);
    const rear = new THREE.Mesh(parts.tails, tail); rear.name = 'Brake lenses';
    coach.add(main, new THREE.Mesh(parts.glass, glass), new THREE.Mesh(parts.trim, trim), new THREE.Mesh(parts.bright, satin), front, rear);
    const wheels = new THREE.InstancedMesh(wheel, tread, 4);
    wheels.castShadow = true;
    wheels.name = 'Four rolling wheels'; wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Local centres stay within this sphere at full steering lock; no per-frame bounds rebuild.
    wheels.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, WHEEL_R, 0), 1.72);
    near.add(wheels); lod.addLevel(near, 0);
    let distantShape = distant.get(color);
    if (!distantShape) { distantShape = distantGeometry(color); distant.set(color, distantShape); }
    const proxy = new THREE.Mesh(distantShape, farMaterial); proxy.name = 'Distant car';
    lod.addLevel(proxy, 63, 0.12);
    const dummy = new THREE.Object3D();
    const spin = [0, 0, 0, 0];
    let softSteer = 0, softSpeed: number | undefined, lastSteer = NaN;
    function setWheels(travel: number) {
      const turnRadius = Math.abs(softSteer) > 0.0001 ? (2 * HALF_BASE) / Math.tan(softSteer) : Infinity;
      for (let i = 0; i < 4; i++) {
        const x = i % 2 ? HALF_TRACK : -HALF_TRACK, frontAxle = i >= 2;
        const localRadius = turnRadius - x;
        const angle = frontAxle ? Math.atan((2 * HALF_BASE) / localRadius) : 0;
        const travelRatio = Number.isFinite(turnRadius)
          ? Math.hypot(localRadius, frontAxle ? 2 * HALF_BASE : 0) / Math.abs(turnRadius) : 1;
        spin[i] = (spin[i] + travel * travelRatio / WHEEL_R) % (2 * Math.PI);
        dummy.position.set(x, WHEEL_R, frontAxle ? HALF_BASE : -HALF_BASE);
        dummy.rotation.set(spin[i], angle, 0, 'YXZ');
        dummy.updateMatrix(); wheels.setMatrixAt(i, dummy.matrix);
      }
      wheels.instanceMatrix.needsUpdate = true; lastSteer = softSteer;
    }
    setWheels(0);
    return {
      exterior,
      lights(enabled) { front.material = enabled ? lamp : lens; },
      animate(speed, steer, braking, travel, dt) {
        if (!near.visible) { softSpeed = speed; softSteer = steer; lastSteer = NaN; return; }
        const damp = 1 - Math.exp(-10 * dt);
        softSteer += (steer - softSteer) * (1 - Math.exp(-16 * dt));
        const previous = softSpeed ?? speed;
        softSpeed = previous + (speed - previous) * damp;
        const accel = dt > 0 ? (softSpeed - previous) / dt : 0;
        const lateral = softSpeed * softSpeed * Math.tan(softSteer) / (2 * HALF_BASE);
        const roll = THREE.MathUtils.clamp(lateral * 0.012, -0.095, 0.095);
        const pitch = THREE.MathUtils.clamp(-accel * 0.007, -0.057, 0.083);
        suspension.rotation.z += (roll - suspension.rotation.z) * damp;
        suspension.rotation.x += (pitch - suspension.rotation.x) * damp;
        rear.material = braking ? brake : tail;
        if (travel || !Number.isFinite(lastSteer) || Math.abs(softSteer - lastSteer) > 0.0001) setWheels(travel);
      },
      dispose() { wheels.dispose(); }, // all geometries and materials are factory shared
    };
  };
}
