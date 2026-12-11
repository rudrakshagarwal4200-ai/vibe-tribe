import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS } from '../shared/map.ts';
import { BRIDGES, WORLD_DECKS } from '../shared/sky-district.ts';

type P = [x: number, y: number, z: number];
type Station = [z: number, width: number, height: number, center?: number];
type Paint = THREE.Material;
const tau = Math.PI * 2;
const metal = (color: string, metalness: number, roughness: number) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
const light = (color: string, power = 1) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });

// Sections are perpendicular to the keel. Chamfered stations keep a hard chine on the carrier;
// elliptical stations give the pressure hull a continuous, rounded cross-section.
function hull(rows: Station[], round = false) {
  const xy = round
    ? Array.from({ length: 36 }, (_, n) => [Math.cos((tau * n) / 36), Math.sin((tau * n) / 36)])
    : [
        [1, 0.28],
        [0.72, 1],
        [-0.72, 1],
        [-1, 0.28],
        [-1, -0.3],
        [-0.58, -1],
        [0.58, -1],
        [1, -0.3],
      ];
  const v: number[] = [],
    f: number[] = [];
  rows.forEach(([z, w, h, cy = 0], i) => {
    for (const [x, y] of xy) v.push(x * w, y * h + cy, z);
    if (!i) return;
    for (let j = 0; j < xy.length; j++) {
      const a = (i - 1) * xy.length + j,
        c = (i - 1) * xy.length + ((j + 1) % xy.length);
      f.push(a, c, a + xy.length, c, c + xy.length, a + xy.length);
    }
  });
  for (let j = 1; j < xy.length - 1; j++) {
    const last = (rows.length - 1) * xy.length;
    f.push(0, j + 1, j, last, last + j, last + j + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(f);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.computeVertexNormals();
  return geo;
}

class Yard {
  readonly root = new THREE.Group();
  private readonly layers = new Map<Paint, THREE.BufferGeometry[]>();
  put(geo: THREE.BufferGeometry, paint: Paint, at: P = [0, 0, 0], rot: P = [0, 0, 0]) {
    geo.rotateX(rot[0]);
    geo.rotateY(rot[1]);
    geo.rotateZ(rot[2]);
    geo.translate(...at);
    const flat = geo.index ? geo.toNonIndexed() : geo;
    flat.deleteAttribute('uv');
    if (flat !== geo) geo.dispose();
    const layers = this.layers.get(paint) ?? [];
    layers.push(flat);
    this.layers.set(paint, layers);
  }
  box(p: Paint, at: P, w: number, h: number, d: number, rot: P = [0, 0, 0]) {
    this.put(new THREE.BoxGeometry(w, h, d), p, at, rot);
  }
  tube(p: Paint, at: P, r1: number, r2: number, len: number, alongZ = true) {
    this.put(new THREE.CylinderGeometry(r1, r2, len, 32), p, at, alongZ ? [Math.PI / 2, 0, 0] : [0, 0, 0]);
  }
  rod(p: Paint, from: P, to: P, r: number) {
    const a = new THREE.Vector3(...from),
      b = new THREE.Vector3(...to),
      diff = b.clone().sub(a);
    const geo = new THREE.CylinderGeometry(r, r, diff.length(), 8);
    geo.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize()),
    );
    this.put(geo, p, a.lerp(b, 0.5).toArray() as P);
  }
  finish() {
    for (const [paint, parts] of this.layers) {
      const merged = mergeGeometries(parts);
      parts.forEach((g) => g.dispose());
      this.root.add(new THREE.Mesh(merged, paint));
    }
    this.layers.clear();
    return this.root;
  }
}

export interface ExpeditionCraft {
  root: THREE.Group;
  update(time: number, dt: number, speed: number, vertical: number, burn?: number): void;
}

/** A small local reflection probe gives the glass, ceramic and bare metal different
 * highlights under the same direct light. It is only created when a vessel is used. */
export function craftReflections(marine: boolean) {
  const w = 96,
    h = 48,
    rgb = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const lat = ((y + 0.5) / h) * Math.PI - Math.PI / 2,
        lon = ((x + 0.5) / w) * tau;
      const up = Math.sin(lat),
        dx = Math.cos(lat) * Math.cos(lon),
        dz = Math.cos(lat) * Math.sin(lon);
      const rim = Math.exp(-((up - 0.15) ** 2) / 0.07),
        panel = Math.max(0, dx * 0.56 + up * 0.76 - dz * 0.32) ** 18;
      const sky = marine
        ? 0.095 + Math.max(up, 0) * 0.49
        : 0.015 + 0.3 * Math.max(0, -dx * 0.7 - up * 0.53 + dz * 0.45) ** 3;
      const i = 4 * (y * w + x);
      const values = [
        sky * (marine ? 0.58 : 0.76) + panel * 0.99 + rim * 0.044,
        sky * (marine ? 0.87 : 0.91) + panel * 0.92 + rim * 0.068,
        sky + panel * 0.83 + rim * 0.083,
      ];
      for (let n = 0; n < 3; n++) rgb[i + n] = Math.round(255 * Math.min(1, values[n]));
      rgb[i + 3] = 255;
    }
  const texture = new THREE.DataTexture(rgb, w, h);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function subPaint() {
  const paint = metal('#d48334', 0.22, 0.36);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f3e8ca';
  ctx.fillRect(0, 0, 768, 128);
  ctx.fillStyle = '#253738';
  ctx.font = 'bold 72px Arial';
  ctx.fillText('NERITIC', 22, 92);
  ctx.fillRect(423, 18, 4, 90);
  ctx.font = 'bold 45px Arial';
  ctx.fillText('RS   07', 473, 79);
  for (let n = 0; n < 7; n++) ctx.fillRect(474 + n * 25, 87, 14, 4);
  const decal = new THREE.CanvasTexture(canvas);
  decal.colorSpace = THREE.SRGBColorSpace;
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.registry = { value: decal };
    shader.vertexShader =
      'varying vec3 shellPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshellPoint=position;');
    shader.fragmentShader =
      'uniform sampler2D registry; varying vec3 shellPoint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          'vec3 sp=shellPoint;float stern=smoothstep(3.48,3.54,sp.z);',
          'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.70,.62),stern*.92);',
          'float boot=1.-smoothstep(-.75,-.69,sp.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.060,.069),boot);',
          'float band=1.-smoothstep(.10,.15,abs(sp.z-3.58));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.097,.15,.15),band);',
          'float seam=abs(fract((sp.z+.53)*.47)-.5);float weld=1.-smoothstep(.002,.006+fwidth(seam)*.45,seam);',
          'diffuseColor.rgb*=1.-.28*weld;',
          'vec2 reg=vec2(.5-sp.z*sign(sp.x)/3.72,(sp.y+.60)/.63);',
          'if(abs(sp.x)>2.0 && all(greaterThan(reg,vec2(0.))) && all(lessThan(reg,vec2(1.))))diffuseColor.rgb=texture2D(registry,reg).rgb;',
        ].join('\n'),
      );
  };
  return paint;
}

function arkDeck(yard: Yard, skin: Paint, panel: Paint, window: Paint) {
  const scale = 0.0155,
    y = 1.38,
    z = 0.45;
  const canopy = new THREE.MeshPhysicalMaterial({
    color: '#79b7c5',
    metalness: 0.12,
    roughness: 0.18,
    transparent: true,
    opacity: 0.21,
    depthWrite: false,
    clearcoat: 0.7,
  });
  const turf = metal('#657257', 0.12, 0.78),
    rock = metal('#535756', 0.25, 0.81);
  const homes = metal('#d4c9a9', 0.2, 0.62);
  for (const deck of WORLD_DECKS) {
    const x = deck.x * scale,
      dz = z + deck.z * scale,
      r = deck.radius * scale;
    yard.tube(rock, [x, y - 0.2, dz], r, r * 0.67, 0.44, false);
    yard.tube(turf, [x, y + 0.035, dz], r * 0.985, r, 0.045, false);
    yard.put(new THREE.TorusGeometry(r, 0.036, 6, 64), panel, [x, y + 0.04, dz], [Math.PI / 2, 0, 0]);
    yard.put(new THREE.SphereGeometry(r, 40, 16, 0, tau, 0, Math.PI / 2).scale(1, 0.52, 1), canopy, [
      x,
      y + 0.06,
      dz,
    ]);
    const rib = new THREE.TorusGeometry(r, 0.014, 5, 48, Math.PI).scale(1, 0.52, 1);
    for (let i = 0; i < 4; i++) yard.put(rib.clone(), skin, [x, y + 0.065, dz], [0, (i * Math.PI) / 4, 0]);
    rib.dispose();
  }
  for (const bridge of BRIDGES) {
    const along = (bridge.start + bridge.end) * 0.5 * scale,
      x = bridge.axis === 'x';
    const len = (bridge.end - bridge.start) * scale;
    yard.box(panel, [x ? along : 0, y, z + (x ? 0 : along)], x ? len : 0.14, 0.075, x ? 0.14 : len);
  }
  for (const building of BUILDINGS) {
    const h = Math.max(0.055, building.floors * 3.4 * scale);
    yard.box(
      homes,
      [building.x * scale, y + 0.07 + h * 0.5, z + building.z * scale],
      building.w * scale,
      h,
      building.d * scale,
      [0, building.rotation, 0],
    );
  }
  yard.box(window, [0, y + 0.37, z - 0.57], 0.12, 0.05, 0.1);
}

function drivePlume() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: { power: { value: 0 }, seconds: { value: 0 } },
    vertexShader:
      'varying vec2 nozzle; void main(){nozzle=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: [
      'uniform float power,seconds; varying vec2 nozzle; void main(){',
      'float u=nozzle.y; float shock=.72+.28*cos(32.*u-seconds*5.0+1.4*sin(nozzle.x*31.4));',
      'vec3 c=mix(vec3(.065,.30,.94),vec3(.70,.91,1.),u*u);',
      'gl_FragColor=vec4(c,power*u*u*shock*.74);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
}

export function surveyCarrier(): ExpeditionCraft {
  const y = new Yard(),
    ceramic = metal('#d6d2bd', 0.38, 0.4),
    dark = metal('#293746', 0.56, 0.5);
  const alloy = metal('#72808a', 0.66, 0.36),
    copper = metal('#af6739', 0.53, 0.42);
  const black = metal('#151d25', 0.44, 0.62),
    glass = metal('#163645', 0.42, 0.15);
  const glow = light('#afdfff', 2.4),
    amber = light('#eb9953', 1.3);
  y.put(
    hull([
      [-10, 0.15, 0.12, 0.28],
      [-8.9, 1.12, 0.52, 0.3],
      [-6.1, 2.04, 0.92, 0.22],
      [-2, 2.76, 1.12],
      [3.5, 2.96, 1.1],
      [6.45, 2.36, 0.88],
      [7.3, 1.6, 0.65],
    ]),
    dark,
  );
  y.put(
    hull([
      [-9.86, 0.12, 0.03, 0.38],
      [-8.75, 0.97, 0.25, 0.62],
      [-6, 1.89, 0.37, 0.77],
      [-2.4, 2.46, 0.31, 0.87],
      [4.6, 2.57, 0.22, 0.95],
      [6, 1.8, 0.1, 0.94],
    ]),
    ceramic,
  );
  // Raked bridge glazing, alternating mullions and nose ranging array.
  y.put(
    hull([
      [-8.1, 0.4, 0.07, 0.89],
      [-7.38, 1.02, 0.32, 1.04],
      [-5.56, 1.22, 0.44, 1.08],
      [-4.86, 0.91, 0.14, 1.03],
    ]),
    glass,
  );
  for (const z of [-7.45, -6.67, -5.84]) y.box(alloy, [0, 1.43 - (z + 6.2) ** 2 * 0.1, z], 1.82, 0.09, 0.09);
  for (const side of [-1, 1]) {
    y.rod(copper, [side * 0.48, 0.72, -8.5], [side * 1.65, 0.98, -4.65], 0.085);
    y.put(
      hull([
        [-6.5, 0.07, 0.12],
        [-4.35, 0.54, 0.28],
        [-0.6, 0.96, 0.48],
        [3.1, 1.55, 0.44],
        [5.4, 1.2, 0.38],
        [6, 0.58, 0.2],
      ]),
      alloy,
      [side * 2.8, -0.16, 0.45],
      [0, side * 0.24, 0],
    );
    y.put(
      hull([
        [-4.0, 0.09, 0.1],
        [-1.2, 0.7, 0.33],
        [2.8, 1.07, 0.62],
        [5.5, 0.88, 0.48],
        [6.2, 0.49, 0.24],
      ]),
      ceramic,
      [side * 4.14, -0.12, 0.5],
      [0, side * 0.22, 0],
    );
    const cx = side * 4.7;
    y.put(
      hull([
        [-3.3, 0.12, 0.17],
        [-2.45, 0.65, 0.59],
        [0.7, 0.94, 0.79],
        [3.2, 0.89, 0.72],
        [4.35, 0.74, 0.68],
      ]),
      dark,
      [cx, -0.15, 2.42],
    );
    for (const z of [3.85, 4.55, 5.25, 5.95]) y.tube(alloy, [cx, -0.15, z], 0.85, 0.82, 0.13);
    y.tube(copper, [cx, -0.15, 6.9], 0.76, 0.9, 1.1);
    y.tube(black, [cx, -0.15, 7.48], 0.71, 0.67, 0.14);
    y.tube(glow, [cx, -0.15, 7.57], 0.5, 0.5, 0.05);
    // Heat exchanger blades and recessed inspection lights on both sponsons.
    for (let n = 0; n < 9; n++) {
      y.box(black, [side * 3.77, 0.48, 0.72 + n * 0.46], 0.89, 0.12, 0.24, [0, side * 0.11, 0]);
      y.box(alloy, [side * 3.77, 0.55, 0.7 + n * 0.46], 0.84, 0.05, 0.075);
      if (n % 2 === 0) y.box(amber, [side * 2.72, 0.08, -3.5 + n * 0.91], 0.12, 0.12, 0.35);
    }
    y.rod(dark, [side * 2.02, -0.52, -4.1], [side * 4.63, -0.44, 1.55], 0.19);
    y.box(copper, [side * 1.1, 0.99, -3.82], 0.34, 0.16, 1.28);
    y.box(side < 0 ? light('#fa6962') : light('#8fedc4'), [side * 5.75, 0.11, 4.72], 0.14, 0.12, 0.4);
  }
  y.tube(black, [0, -0.35, 7.16], 1.13, 0.91, 1.5);
  y.tube(alloy, [0, -0.35, 7.95], 1.1, 1.15, 0.17);
  y.tube(glow, [0, -0.35, 8.06], 0.8, 0.8, 0.05);
  const lifts: P[] = [
    [-2.1, -1.0, 2.7],
    [2.1, -1.0, 2.7],
    [0, -0.72, -4.5],
  ];
  for (const [x, cy, z] of lifts) {
    y.tube(dark, [x, cy, z], 0.67, 0.53, 0.43, false);
    y.tube(copper, [x, cy - 0.23, z], 0.55, 0.61, 0.11, false);
  }
  arkDeck(y, alloy, dark, glow);
  const root = y.finish();
  root.name = 'Meridian · district survey carrier';
  root.scale.setScalar(0.83);
  const jet = drivePlume();
  const jets: THREE.Mesh[] = [];
  const liftFlame = drivePlume(),
    liftJets = lifts.map(([x, cy, z]) => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.49, 0.035, 1, 24, 1, true).translate(0, -0.5, 0),
        liftFlame,
      );
      m.position.set(x, cy - 0.29, z);
      root.add(m);
      return m;
    });
  for (const [x, cy, z, r] of [
    [0, -0.35, 8.1, 0.83],
    [-4.7, -0.15, 7.61, 0.54],
    [4.7, -0.15, 7.61, 0.54],
  ]) {
    const geo = new THREE.CylinderGeometry(r, r * 0.07, 1, 28, 1, true)
      .translate(0, -0.5, 0)
      .rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, jet);
    m.position.set(x, cy, z);
    root.add(m);
    jets.push(m);
  }
  return {
    root,
    update(time, _dt, speed, vertical, burn = 0) {
      const load = THREE.MathUtils.clamp(Math.max(burn, Math.abs(speed) / 47, Math.abs(vertical) / 36), 0, 1);
      jet.uniforms.power.value = 0.2 + load * 0.78;
      jet.uniforms.seconds.value = time;
      const lift = THREE.MathUtils.clamp(vertical / 6, 0, 1) * burn;
      liftFlame.uniforms.power.value = lift;
      liftFlame.uniforms.seconds.value = time;
      for (const m of liftJets) {
        m.visible = lift > 0.01;
        m.scale.y = 0.4 + 3.7 * lift;
      }
      jets.forEach((m, i) => (m.scale.z = (0.4 + load * 4.4) * (1 + 0.035 * Math.sin(time * 18 + i))));
    },
  };
}

export function surveySubmarine(): ExpeditionCraft {
  const y = new Yard(),
    enamel = subPaint(),
    pearl = metal('#e2d9c3', 0.25, 0.45);
  const boot = metal('#293a40', 0.48, 0.61),
    inox = metal('#aab3ac', 0.62, 0.29),
    bronze = metal('#ac7f4a', 0.55, 0.34);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#143e51',
    metalness: 0.34,
    roughness: 0.11,
    clearcoat: 1,
  });
  const led = light('#dcfff3', 1.7);
  y.put(
    hull(
      [
        [-7.15, 0.13, 0.16],
        [-6.93, 0.91, 0.73],
        [-6.3, 1.65, 1.4],
        [-5.22, 2.04, 1.78],
        [-3.5, 2.33, 1.96],
        [0.4, 2.38, 2.01],
        [2.85, 2.2, 1.86],
        [4.9, 1.73, 1.48],
        [6.27, 1.04, 0.93],
        [7.13, 0.4, 0.42],
      ],
      true,
    ),
    enamel,
  );
  y.put(
    hull(
      [
        [-6.93, 0.06, 0.04],
        [-5.32, 1.4, 0.55],
        [-3, 1.9, 0.72],
        [2.7, 1.77, 0.75],
        [5.9, 0.82, 0.36],
      ],
      true,
    ),
    boot,
    [0, -1.14, 0],
  );
  y.put(new THREE.SphereGeometry(1, 40, 24).scale(1.56, 1.27, 1.18), glass, [0, 0.14, -6.07]);
  for (const r of [1.35, 1.43])
    y.put(new THREE.TorusGeometry(r, 0.075, 9, 40).scale(1, 0.86, 1), inox, [0, 0.15, -6.5]);
  y.put(
    hull(
      [
        [-1.65, 0.35, 0.24],
        [-1.12, 0.7, 0.61],
        [0.89, 0.67, 0.67],
        [1.5, 0.38, 0.24],
      ],
      true,
    ),
    pearl,
    [0, 2.05, -0.05],
  );
  y.tube(boot, [0, 2.68, -0.47], 0.47, 0.55, 0.15, false);
  y.tube(inox, [0, 2.81, -0.47], 0.4, 0.46, 0.09, false);
  y.rod(inox, [0.15, 2.65, 0.54], [0.15, 3.56, 0.54], 0.065);
  y.box(boot, [0.15, 3.55, 0.41], 0.2, 0.17, 0.38);
  for (const side of [-1, 1]) {
    for (const z of [-2.9, -1.25, 0.4, 2.05]) {
      const x = side * (2.26 - 0.015 * z * z);
      y.put(new THREE.CylinderGeometry(0.4, 0.43, 0.16, 24), inox, [x, 0.43, z], [0, 0, Math.PI / 2]);
      y.put(
        new THREE.CylinderGeometry(0.32, 0.32, 0.18, 24),
        glass,
        [x + side * 0.06, 0.43, z],
        [0, 0, Math.PI / 2],
      );
    }
    y.rod(boot, [side * 1.65, -1.0, -3.64], [side * 1.82, -2.05, -3.3], 0.11);
    y.rod(boot, [side * 1.52, -1.12, 2.9], [side * 1.82, -2.05, 3.2], 0.11);
    y.rod(inox, [side * 1.82, -2.05, -4.36], [side * 1.82, -2.05, 4.03], 0.14);
    y.box(boot, [side * 2.19, -0.15, 3.91], 2.28, 0.2, 1.58, [0, side * 0.16, 0]);
    y.put(
      hull(
        [
          [-2.15, 0.12, 0.12],
          [-1.55, 0.53, 0.52],
          [0.65, 0.57, 0.56],
          [1.13, 0.4, 0.4],
        ],
        true,
      ),
      pearl,
      [side * 3.01, -0.25, 3.65],
    );
    y.put(new THREE.TorusGeometry(0.78, 0.115, 12, 38), boot, [side * 3.01, -0.25, 5.35]);
    y.tube(led, [side * 1.47, -0.42, -5.84], 0.25, 0.27, 0.15);
  }
  const root = y.finish();
  root.name = 'Neritic · crewed research submersible';
  const screws: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const screw = new THREE.Group();
    screw.position.set(side * 3.01, -0.25, 5.26);
    const blades = new Yard();
    for (let n = 0; n < 5; n++) {
      const profile = new THREE.Shape();
      profile.moveTo(0.06, -0.07);
      profile.quadraticCurveTo(0.35, -0.22, 0.7, 0.02);
      profile.quadraticCurveTo(0.77, 0.19, 0.58, 0.24);
      profile.quadraticCurveTo(0.29, 0.1, 0.06, 0.12);
      profile.closePath();
      const foil = new THREE.ExtrudeGeometry(profile, {
        depth: 0.045,
        bevelEnabled: false,
        curveSegments: 7,
      });
      foil.rotateX(0.29 * side);
      foil.rotateZ((tau * n) / 5);
      blades.put(foil, bronze);
    }
    blades.tube(bronze, [0, 0, 0.04], 0.15, 0.18, 0.21);
    screw.add(blades.finish());
    root.add(screw);
    screws.push(screw);
  }
  const lamp = new THREE.SpotLight('#e7ffeb', 180, 78, 0.49, 0.76, 1.05);
  lamp.position.set(0, -0.58, -6.52);
  lamp.target.position.set(0, -8, -38);
  root.add(lamp, lamp.target);
  return {
    root,
    update(_time, dt, speed, vertical) {
      screws.forEach(
        (s, i) => (s.rotation.z += (i ? 1 : -1) * dt * (speed * 1.9 + Math.abs(vertical) * 0.36)),
      );
    },
  };
}
