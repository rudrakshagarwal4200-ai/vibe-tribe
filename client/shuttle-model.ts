import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shuttleHome } from '../shared/shuttle.ts';

const ivory = '#e3e0cf',
  teal = '#226269',
  charcoal = '#263b41',
  metal = '#879692';
const copper = '#c87b49',
  rubber = '#253038';
const motors = [
  [-1.86, -1.16],
  [1.86, -1.16],
  [-1.86, 1.16],
  [1.86, 1.16],
] as const;

function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}
function strut(a: number[], b: number[], r: number, r2 = r) {
  const p = new THREE.Vector3(...a),
    q = new THREE.Vector3(...b);
  const axis = q.clone().sub(p);
  return new THREE.CylinderGeometry(r2, r, axis.length(), 8)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
    .translate(...p.lerp(q, 0.5).toArray());
}

/** A coachbuilt shell from elliptical transverse sections (z, beam, bottom, crown). */
function hull(sections: readonly number[][], sides = 32): THREE.BufferGeometry {
  const pos: number[] = [],
    faces: number[] = [];
  for (const [z, halfBeam, low, high] of sections)
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      pos.push(Math.cos(a) * halfBeam, (low + high + (high - low) * Math.sin(a)) / 2, z);
    }
  for (let j = 0; j < sections.length - 1; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * sides + i,
        b = j * sides + ((i + 1) % sides);
      faces.push(a, b, a + sides, b, b + sides, a + sides);
    }
  const end = (sections.length - 1) * sides;
  for (let i = 1; i < sides - 1; i++) faces.push(0, i + 1, i, end, end + i, end + i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}
function pane(points: number[][]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}
function duct(profile: number[][], x: number, y: number, z: number) {
  return new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r, h)),
    32,
  ).translate(x, y, z);
}
function decal() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1c464d';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ffb873';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(10 + 25 * i, 69);
    ctx.lineTo(28 + 25 * i, 26);
    ctx.lineTo(42 + 25 * i, 26);
    ctx.lineTo(24 + 25 * i, 69);
    ctx.fill();
  }
  ctx.fillStyle = '#f3f0d9';
  ctx.font = 'bold 47px Arial, sans-serif';
  ctx.fillText('VIBE TRANSIT', 96, 65);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: tex });
}

// Freeze the static shell once; every ferry reuses its geometry and materials.
class Batch {
  private geos: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, tint?: string) {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const key of Object.keys(flat.attributes))
      if (key !== 'position' && key !== 'normal') flat.deleteAttribute(key);
    if (tint) {
      const c = new THREE.Color(tint),
        n = flat.getAttribute('position').count;
      const colors = new Float32Array(3 * n);
      for (let i = 0; i < 3 * n; i += 3) {
        colors[i] = c.r;
        colors[i + 1] = c.g;
        colors[i + 2] = c.b;
      }
      flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    this.geos.push(flat);
  }
  mesh(material: THREE.Material) {
    return new THREE.Mesh(mergeGeometries(this.geos), material);
  }
}

export function shuttleModels() {
  const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.47, metalness: 0.36 });
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true });
  const glass = new THREE.MeshStandardMaterial({
    color: '#39788a',
    metalness: 0.29,
    roughness: 0.2,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const plate = new Batch(),
    lights = new Batch(),
    windows = new Batch();
  plate.add(
    hull([
      [-2.05, 0.24, -0.16, -0.045],
      [-1.88, 0.88, -0.3, 0.02],
      [-1.43, 1.27, -0.4, 0.05],
      [-0.68, 1.37, -0.43, 0.052],
      [0.68, 1.38, -0.42, 0.052],
      [1.4, 1.29, -0.36, 0.05],
      [1.93, 0.98, -0.22, 0.043],
      [2.16, 0.51, -0.08, 0.025],
    ]),
    teal,
  );
  // A flat walk-through cabin floor and an accessible forward sill.
  plate.add(box(2.24, 0.045, 3.39, 0, 0.017, -0.04), '#4c5a58');
  for (let i = 0; i < 20; i++) plate.add(box(1.9, 0.012, 0.012, 0, 0.047, -1.35 + i * 0.145), '#364848');
  // Rear battery fairing and crash structure, below a wrap-around rear screen.
  plate.add(
    hull([
      [-2.15, 0.37, 0.03, 0.58],
      [-2.01, 0.86, 0.0, 0.75],
      [-1.75, 1.14, 0.01, 0.9],
      [-1.54, 1.22, 0.03, 0.94],
      [-1.43, 1.1, 0.02, 0.8],
    ]),
    teal,
  );
  plate.add(
    hull([
      [-2.13, 0.37, 0.52, 0.57],
      [-1.98, 0.87, 0.61, 0.69],
      [-1.72, 1.13, 0.75, 0.81],
      [-1.53, 1.14, 0.82, 0.88],
    ]),
    copper,
  );
  plate.add(box(1.5, 0.055, 0.62, 0, 0.012, 1.85), metal);
  for (let i = 0; i < 7; i++) plate.add(box(1.42, 0.008, 0.018, 0, 0.044, 1.64 + i * 0.075), charcoal);
  plate.add(
    hull([
      [-1.96, 0.18, 1.89, 2.06],
      [-1.7, 0.87, 1.92, 2.24],
      [-1.11, 1.16, 1.97, 2.31],
      [0.24, 1.24, 1.99, 2.32],
      [1.29, 1.13, 1.97, 2.24],
      [1.82, 0.88, 1.92, 2.08],
      [1.94, 0.48, 1.91, 1.99],
    ]),
    ivory,
  );
  plate.add(
    hull([
      [-1.92, 0.21, 1.87, 1.94],
      [-1.47, 0.98, 1.9, 2.05],
      [-0.66, 1.2, 1.94, 2.07],
      [0.66, 1.22, 1.93, 2.07],
      [1.58, 0.99, 1.91, 2.04],
      [1.91, 0.51, 1.9, 1.98],
    ]),
    teal,
  );
  // Rooftop condenser fins, a vent cap, and two navigation antennae.
  for (let i = 0; i < 7; i++) plate.add(box(0.62, 0.026, 0.028, 0, 2.31, -0.58 + i * 0.1), metal);
  for (const s of [-1, 1]) {
    // Swept cabin pillars join the lower sill to the roof and carry the rotor loads.
    plate.add(
      hull(
        [
          [-1.95, 0.04, 0.51, 0.76],
          [-1.78, 0.13, 0.44, 1.35],
          [-1.55, 0.15, 0.4, 1.93],
          [-1.34, 0.09, 0.56, 2.07],
          [-1.22, 0.04, 1.62, 2.07],
        ],
        22,
      ).translate(s * 1.01, 0, 0),
      ivory,
    );
    plate.add(
      hull(
        [
          [1.17, 0.046, 1.65, 2.05],
          [1.34, 0.083, 1.49, 2.02],
          [1.55, 0.106, 0.49, 1.87],
          [1.72, 0.092, 0.39, 1.41],
          [1.84, 0.04, 0.33, 0.62],
        ],
        20,
      ).translate(s * 1.01, 0, 0),
      teal,
    );
    const wnd = [
      [s * 1.22, 0.7, -1.51],
      [s * 1.28, 0.7, 1.39],
      [s * 1.06, 1.95, 1.48],
      [s * 1.01, 1.98, -1.42],
    ];
    windows.add(pane(wnd));
    for (const z of [-1.46, -0.48, 0.53, 1.4]) {
      plate.add(
        strut([s * 1.26, 0.64, z], [s * 1.055, 1.99, z + 0.035], z === -0.48 || z === 0.53 ? 0.025 : 0.052),
        charcoal,
      );
    }
    plate.add(strut([s * 1.24, 0.67, -1.5], [s * 1.29, 0.67, 1.49], 0.045), metal);
    plate.add(strut([s * 1.205, 1.09, -1.43], [s * 1.24, 1.09, 1.44], 0.021), metal);
    plate.add(
      hull(
        [
          [-1.75, 0.035, 0.1, 0.3],
          [-1.4, 0.13, 0.08, 0.65],
          [-0.65, 0.16, 0.095, 0.71],
          [0.7, 0.16, 0.095, 0.71],
          [1.48, 0.12, 0.09, 0.59],
          [1.83, 0.04, 0.07, 0.22],
        ],
        20,
      ).translate(s * 1.17, 0, 0),
      ivory,
    );
    plate.add(
      hull(
        [
          [-1.2, 0.08, 0.3, 0.45],
          [-1.1, 0.24, 0.28, 0.5],
          [0.94, 0.24, 0.28, 0.5],
          [1.04, 0.08, 0.3, 0.47],
        ],
        14,
      ).translate(s * 1.02, 0, 0),
      '#966f55',
    );
    for (const z of [-0.69, 0.09, 0.85]) {
      plate.add(
        hull(
          [
            [-0.29, 0.029, 0.48, 0.77],
            [-0.235, 0.1, 0.45, 0.9],
            [0.235, 0.1, 0.45, 0.9],
            [0.29, 0.029, 0.48, 0.77],
          ],
          14,
        ).translate(s * 1.15, 0, z),
        '#785b49',
      );
      plate.add(strut([s * 0.96, 0.08, z], [s * 1.06, 0.37, z], 0.048), metal);
    }
    plate.add(strut([s * 1.32, 0.2, -1.35], [s * 1.32, 0.2, 1.32], 0.023), copper);
    // Inboard and outboard skid runners.
    plate.add(strut([s * 0.95, -0.33, -1.29], [s * 0.95, -0.33, 1.29], 0.074), rubber);
    lights.add(strut([s * 1.05, 0.07, 1.56], [s * 0.84, 0.07, 1.82], 0.043), '#fff2cb');
    lights.add(strut([s * 1.01, 0.15, -1.55], [s * 0.78, 0.14, -1.81], 0.034), '#f58258');
    for (const z of [-1.16, 1.16]) {
      plate.add(
        hull(
          [
            [1.02, 0.36, 0.41, 0.7],
            [1.29, 0.31, 0.46, 0.79],
            [1.55, 0.22, 0.6, 0.86],
            [1.79, 0.16, 0.72, 0.91],
          ],
          18,
        )
          .rotateY((s * Math.PI) / 2)
          .translate(0, 0, z),
        ivory,
      );
      plate.add(strut([s * 1.12, 0.25, z * 0.83], [s * 1.8, 0.77, z], 0.055, 0.082), metal);
    }
  }
  windows.add(
    pane([
      [-1.15, 0.7, -1.59],
      [1.15, 0.7, -1.59],
      [0.96, 1.95, -1.46],
      [-0.96, 1.95, -1.46],
    ]),
  );
  plate.add(strut([-1.18, 0.68, -1.58], [1.18, 0.68, -1.58], 0.055), teal);
  plate.add(strut([0, 0.69, -1.6], [0, 1.96, -1.46], 0.044), charcoal);
  for (const [x, z] of motors) {
    plate.add(
      duct(
        [
          [0.405, -0.14],
          [0.46, -0.17],
          [0.525, -0.11],
          [0.55, 0.095],
          [0.53, 0.15],
          [0.46, 0.16],
          [0.405, 0.11],
          [0.405, -0.14],
        ],
        x,
        0.91,
        z,
      ),
      teal,
    );
    plate.add(
      duct(
        [
          [0.452, 0.13],
          [0.51, 0.14],
          [0.525, 0.158],
          [0.508, 0.174],
          [0.452, 0.18],
          [0.437, 0.158],
          [0.452, 0.13],
        ],
        x,
        0.91,
        z,
      ),
      ivory,
    );
    plate.add(
      duct(
        [
          [0.524, -0.1],
          [0.533, -0.063],
          [0.537, -0.042],
          [0.526, -0.068],
        ],
        x,
        0.91,
        z,
      ),
      copper,
    );
    plate.add(new THREE.CylinderGeometry(0.105, 0.12, 0.11, 14).translate(x, 1.009, z), metal);
    plate.add(new THREE.CylinderGeometry(0.072, 0.086, 0.037, 14).translate(x, 1.077, z), charcoal);
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3;
      plate.add(
        strut([x, 0.8, z], [x + Math.sin(a) * 0.424, 0.82, z + Math.cos(a) * 0.424], 0.017),
        charcoal,
      );
    }
    const sign = x < 0 ? -1 : 1;
    lights.add(
      strut([x + sign * 0.53, 0.94, z - 0.11], [x + sign * 0.53, 0.94, z + 0.11], 0.021),
      x < 0 ? '#ff9370' : '#88f2be',
    );
  }
  const nameplates = new THREE.Group(),
    paint = decal();
  for (const s of [-1, 1]) {
    const name = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), paint);
    name.rotation.y = (s * Math.PI) / 2;
    name.position.set(s * 1.336, 0.46, -0.02);
    nameplates.add(name);
  }
  const frame = new THREE.Group();
  const shell = plate.mesh(enamel);
  shell.castShadow = shell.receiveShadow = true;
  frame.add(shell, windows.mesh(glass), lights.mesh(lamp), nameplates);
  const underwing = new Batch();
  underwing.add(box(1.84, 0.044, 0.85, 0, 0.014, 1.49), metal);
  for (let i = 0; i < 8; i++) underwing.add(box(1.73, 0.009, 0.027, 0, 0.042, 1.11 + i * 0.101), charcoal);
  underwing.add(box(1.84, 0.017, 0.043, 0, 0.044, 1.9), copper);
  const rampModel = underwing.mesh(enamel);

  // Forward sliding doors fold away behind the curved window posts on either side.
  const doorModels = [-1, 1].map((s) => {
    const trim = new Batch(),
      paneGlass = new Batch(),
      signal = new Batch();
    const inner = s * 0.034,
      outer = s * 0.7;
    const f = [
      [inner, 0.12, 1.89],
      [outer, 0.12, 1.83],
      [outer, 1.87, 1.65],
      [inner, 1.87, 1.72],
    ];
    paneGlass.add(pane(f));
    trim.add(strut(f[0], f[3], 0.027), charcoal);
    trim.add(strut(f[1], f[2], 0.035), metal);
    trim.add(strut(f[0], f[1], 0.04), teal);
    signal.add(strut([inner + 0.025 * s, 0.99, 1.81], [outer - 0.025 * s, 0.99, 1.752], 0.018), '#e1b477');
    const group = new THREE.Group();
    group.add(trim.mesh(enamel), paneGlass.mesh(glass), signal.mesh(lamp));
    return group;
  });
  const blades = new Batch();
  for (let i = 0; i < 5; i++) {
    const shape = new THREE.Shape();
    shape.moveTo(0.057, -0.032);
    shape.quadraticCurveTo(0.24, -0.083, 0.429, -0.038);
    shape.lineTo(0.436, -0.007);
    shape.quadraticCurveTo(0.3, 0.058, 0.089, 0.043);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false, curveSegments: 3 });
    blades.add(g.rotateX(-Math.PI / 2).rotateY((i * 2 * Math.PI) / 5), '#51666a');
  }
  const blade = blades.mesh(enamel);
  const far = new Batch();
  far.add(
    hull(
      [
        [-2, 0.3, -0.15, 0],
        [-1.3, 1.35, -0.4, 0.15],
        [1.3, 1.35, -0.36, 0.13],
        [2.15, 0.51, -0.13, 0.03],
      ],
      12,
    ),
    teal,
  );
  far.add(
    hull(
      [
        [-1.6, 0.34, 0.3, 1.85],
        [-1.16, 1.04, 0.3, 2.05],
        [1.35, 1.08, 0.25, 2.01],
        [1.85, 0.5, 0.22, 1.75],
      ],
      12,
    ),
    '#617d7c',
  );
  far.add(
    hull(
      [
        [-1.91, 0.25, 1.92, 2.05],
        [-1.16, 1.16, 1.95, 2.3],
        [1.35, 1.14, 1.95, 2.19],
        [1.92, 0.48, 1.9, 2],
      ],
      12,
    ),
    ivory,
  );
  for (const [x, z] of motors) {
    far.add(new THREE.CylinderGeometry(0.55, 0.5, 0.24, 14).translate(x, 0.95, z), teal);
    far.add(new THREE.CylinderGeometry(0.5, 0.53, 0.05, 14).translate(x, 1.086, z), ivory);
    far.add(new THREE.CylinderGeometry(0.41, 0.41, 0.01, 14).translate(x, 1.115, z), charcoal);
  }
  const farModel = far.mesh(enamel);
  const rootMaterial = new THREE.MeshStandardMaterial({ color: '#344a4d', roughness: 0.73, metalness: 0.25 });
  const marking = new THREE.MeshBasicMaterial({ color: '#e6b883' });
  const platform = new THREE.CylinderGeometry(2.5, 2.45, 0.11, 48);
  const padRing = new THREE.RingGeometry(1.91, 1.97, 56).rotateX(-Math.PI / 2);
  const groundRing = new THREE.RingGeometry(2.4, 2.44, 64).rotateX(-Math.PI / 2);
  const stripe = box(0.1, 0.019, 0.87);
  const createPad = (house: string) => {
    const home = shuttleHome(house);
    if (!home) return;
    const pad = new THREE.Group();
    pad.position.copy(home.pad);
    pad.rotation.y = home.heading;
    pad.add(new THREE.Mesh(platform, rootMaterial));
    const ring = new THREE.Mesh(padRing, marking);
    ring.position.y = 0.063;
    pad.add(ring);
    for (const s of [-1, 1]) {
      const line = new THREE.Mesh(stripe, marking);
      line.position.set(s * 0.24, 0.065, 0);
      pad.add(line);
    }
    const cross = new THREE.Mesh(stripe, marking);
    cross.rotation.y = Math.PI / 2;
    cross.scale.z = 0.64;
    cross.position.y = 0.067;
    pad.add(cross);
    return pad;
  };
  const createCraft = () => {
    const root = new THREE.Group(),
      body = new THREE.Group();
    const doors = doorModels.map((d) => d.clone());
    const fans = new THREE.InstancedMesh(blade.geometry, blade.material, 4);
    fans.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const matrix = new THREE.Matrix4();
    const driveFans = (angle: number) => {
      for (let i = 0; i < 4; i++) {
        const [x, z] = motors[i];
        matrix.makeRotationY(angle * (i === 0 || i === 3 ? 1 : -1) + i * 0.47);
        matrix.setPosition(x, 1.004, z);
        fans.setMatrixAt(i, matrix);
      }
      fans.instanceMatrix.needsUpdate = true;
    };
    driveFans(0);
    fans.computeBoundingSphere();
    const distant = farModel.clone();
    distant.visible = false;
    const ramp = rampModel.clone();
    body.add(frame.clone(), ...doors, ramp, fans);
    root.add(body, distant);
    return {
      root,
      body,
      distant,
      doors,
      ramp,
      driveFans,
      dispose: () => fans.dispose(),
      marker: new THREE.Mesh(groundRing, marking),
    };
  };
  return { createPad, createCraft };
}
