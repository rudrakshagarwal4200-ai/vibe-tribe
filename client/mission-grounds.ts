import * as THREE from 'three';
import { WORLD_DECKS } from '../shared/sky-district.ts';
import { THEATER_SITE } from '../shared/theater.ts';
import { EXPEDITION_CONSOLE_DESK, EXPEDITION_HATCH, EXPEDITION_PILOT } from '../shared/expedition.ts';

const dark = new THREE.MeshStandardMaterial({ color: '#253632', roughness: 0.75 });
const stone = new THREE.MeshStandardMaterial({ color: '#687572', roughness: 0.92 });
const brick = new THREE.MeshStandardMaterial({ color: '#a38368', roughness: 0.86 });
const wood = new THREE.MeshStandardMaterial({ color: '#735042', roughness: 0.91 });
const brass = new THREE.MeshStandardMaterial({ color: '#b99e69', roughness: 0.52, metalness: 0.3 });
const teal = new THREE.MeshStandardMaterial({ color: '#6cb8b4', emissive: '#468783', emissiveIntensity: 0.95 });
const amber = new THREE.MeshStandardMaterial({ color: '#efc589', emissive: '#cf954b', emissiveIntensity: 0.8 });

function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

function box(parent: THREE.Object3D, w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) {
  return mesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

function plaque(parent: THREE.Object3D, label: string, x: number, y: number, z: number, width: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 116;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#263530';
  ctx.fillRect(0, 0, 768, 116);
  ctx.strokeStyle = '#d4b975';
  ctx.lineWidth = 5;
  ctx.strokeRect(9, 9, 750, 98);
  ctx.fillStyle = '#fff1cf';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 55px Georgia';
  ctx.fillText(label, 384, 60, 720);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  mesh(parent, new THREE.PlaneGeometry(width, width * 116 / 768), new THREE.MeshBasicMaterial({ map }), x, y, z);
}

export function addTheater(scene: THREE.Scene): THREE.Mesh {
  const root = new THREE.Group();
  root.name = 'Union Cinema';
  const { x, z, width, depth } = THEATER_SITE;
  root.position.set(x, 0, z);
  scene.add(root);
  box(root, width, 0.12, depth, stone, 0, 0.04, 0);
  box(root, 4.7, 0.042, 12, stone, 0, 0.012, depth / 2 + 5.5);
  box(root, width, 5.4, 0.35, brick, 0, 2.7, -depth / 2);
  for (const sign of [-1, 1]) {
    box(root, 0.4, 5.4, depth, brick, sign * width / 2, 2.7, 0);
    box(root, width / 2 - 2.25, 5.4, 0.4, brick, sign * (width / 4 + 1.125), 2.7, depth / 2);
    box(root, 0.27, 3.5, 0.55, brass, sign * 2.27, 1.75, depth / 2 + 0.08);
  }
  box(root, width + 0.55, 0.28, depth + 0.65, dark, 0, 5.32, 0);
  box(root, width - 0.22, 0.8, depth, dark, 0, 5.73, 0);
  box(root, 5.45, 0.52, 1.8, dark, 0, 3.38, depth / 2 + 0.85);
  box(root, 5.2, 0.06, 1.7, amber, 0, 3.09, depth / 2 + 0.87);
  plaque(root, 'UNION CINEMA', 0, 4.42, depth / 2 + 0.24, 7.8);
  box(root, 15.2, 0.31, 4.2, wood, 0, 0.18, -6.95);
  box(root, 14.2, 4.45, 0.42, dark, 0, 2.48, -7.45);
  const screen = mesh(root, new THREE.PlaneGeometry(7.64, 4.3), new THREE.MeshBasicMaterial({ color: '#202b31' }), 0, 2.56, -7.18);
  screen.name = 'Cinema projection screen';
  for (const sign of [-1, 1]) {
    box(root, 0.095, 0.025, 10.2, amber, sign * 2.05, 0.11, 2.28);
    for (let n = 0; n < 3; n++) {
      box(root, 0.18, 0.21, 0.35, amber, sign * (width / 2 - 0.25), 2.2, -4 + n * 5.1);
    }
  }
  const rows = 5, columns = 12, seats = rows * columns;
  const cushion = new THREE.MeshStandardMaterial({ color: '#8a483d', roughness: 1 });
  const backrests = new THREE.InstancedMesh(new THREE.BoxGeometry(0.86, 0.64, 0.11), cushion, seats);
  const bases = new THREE.InstancedMesh(new THREE.BoxGeometry(0.87, 0.30, 0.66), cushion, seats);
  const template = new THREE.Matrix4();
  for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
    const side = col < columns / 2 ? -1 : 1;
    const seat = (col % (columns / 2)) * 1.18 + 2.7;
    const line = -1.78 + row * 1.61;
    const number = row * columns + col;
    backrests.setMatrixAt(number, template.makeTranslation(side * seat, 0.65, line + 0.29));
    bases.setMatrixAt(number, template.makeTranslation(side * seat, 0.35, line));
  }
  root.add(backrests, bases);
  return screen;
}

const shieldMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  uniforms: { closure: { value: 0 }, seconds: { value: 0 } },
  vertexShader: `
    varying vec3 domeNormal, world, globe;
    void main() {
      globe=normalize(position);
      domeNormal=normalize(mat3(modelMatrix)*normal);
      vec4 place=modelMatrix*vec4(position,1.0);
      world=place.xyz;
      gl_Position=projectionMatrix*viewMatrix*place;
    }
  `,
  fragmentShader: `
    uniform float closure, seconds;
    varying vec3 domeNormal, world, globe;
    void main() {
      vec3 n=normalize(globe);
      float height=asin(clamp(n.y,0.0,1.0))/1.5707963;
      if (height>closure+0.005) discard;
      float leading=smoothstep(0.955,1.005,1.0-abs(height-closure))*(1.0-smoothstep(0.95,1.0,closure));
      float grounds=exp(-height*43.0)*0.55;
      float facing=abs(dot(normalize(domeNormal),normalize(cameraPosition-world)));
      float rim=pow(1.0-facing,3.5);
      float meridian=cos(atan(n.z,n.x)*31.0);
      float latitude=cos(height*117.0);
      float grid=smoothstep(0.93,0.994,max(meridian,latitude))*0.14;
      float scan=0.91+0.085*cos(height*14.0-seconds*2.1);
      float alpha=(0.058+rim*0.35+grid*0.42+leading*0.71+grounds*0.39)*scan;
      vec3 color=mix(vec3(0.055,0.36,0.61),vec3(0.29,0.84,0.97),rim+leading*0.62);
      gl_FragColor=vec4(color,alpha*smoothstep(0.0,0.05,closure));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});

const exhaustMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  blending: THREE.AdditiveBlending,
  uniforms: { power: { value: 0 }, seconds: { value: 0 } },
  vertexShader: `
    uniform float seconds;
    varying vec2 flame;
    void main() {
      flame=uv;
      vec3 p=position;
      p.xz*=0.90+0.14*sin(seconds*19.0+uv.y*38.0)+0.09*cos(uv.y*60.0-seconds*12.0);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
    }
  `,
  fragmentShader: `
    uniform float power, seconds;
    varying vec2 flame;
    void main() {
      float diamonds=0.64+0.36*cos(flame.y*38.0-seconds*21.0);
      float glow=smoothstep(0.02,0.55,flame.y)*(0.51+diamonds*0.49);
      vec3 color=mix(vec3(0.075,0.37,0.92),vec3(1.0,0.92,0.59),pow(flame.y,3.3));
      gl_FragColor=vec4(color,glow*power*0.85);
      #include <colorspace_fragment>
    }
  `,
});

export class ExpeditionGrounds {
  private readonly hatch: THREE.Mesh[];
  private readonly engines = new THREE.Group();
  private readonly flotation = new THREE.Group();
  private readonly boosters = new THREE.Group();
  private readonly dome = new THREE.Group();
  private readonly plumes: THREE.Mesh[] = [];
  private readonly boosterPlumes: THREE.Mesh[] = [];
  private readonly shield = shieldMaterial();
  private readonly exhaust = exhaustMaterial();
  private readonly ignition = new THREE.MeshStandardMaterial({ color: '#355b62', emissive: '#69dbfb', metalness: 0.55, roughness: 0.45 });
  private readonly engineGlow = new THREE.MeshBasicMaterial({ color: '#60e8f1', transparent: true, opacity: 0.77, depthWrite: false, blending: THREE.AdditiveBlending });

  constructor(scene: THREE.Scene) {
    const hall = new THREE.Group();
    hall.name = 'Mission Control';
    scene.add(hall, this.engines, this.flotation, this.boosters, this.dome);
    box(hall, 17.6, 0.05, 12, stone, 0, 0.022, -0.2);
    for (const x of [-8.65, 8.65]) for (const z of [-5.7, 5.2]) {
      box(hall, 0.34, 4.0, 0.35, dark, x, 2.02, z);
      box(hall, 0.55, 0.18, 0.55, brass, x, 3.9, z);
    }
    box(hall, 18.0, 0.22, 11.65, dark, 0, 4.08, -0.12);
    box(hall, 16.7, 0.055, 10.73, brass, 0, 4.22, -0.12);
    box(hall, 8.8, 0.15, 0.31, teal, 0, 3.76, 5.65);
    plaque(hall, 'MISSION CONTROL', 0, 3.22, 5.70, 7.9);
    const pilot = EXPEDITION_PILOT;
    const desk = EXPEDITION_CONSOLE_DESK;
    box(hall, 3.35, 0.86, 0.82, dark, desk.x, 0.46, desk.z);
    box(hall, desk.w, 0.13, desk.d, stone, desk.x, desk.h - 0.065, desk.z);
    for (const x of [-1.13, 0, 1.13]) {
      const console = box(hall, 0.88, 0.39, 0.28, teal, x + pilot.x, 1.24, pilot.z - 1.22);
      console.rotation.x = -0.32;
      box(hall, 0.14, 0.055, 0.12, amber, x + pilot.x, 1.047, pilot.z - 0.77);
    }
    const hatch = EXPEDITION_HATCH;
    box(hall, 2.65, 0.053, 2.02, dark, hatch.x, 0.055, hatch.z);
    this.hatch = [-1, 1].map((side) => box(hall, 1.17, 0.071, 1.71, brass, hatch.x + side * 0.615, 0.099, hatch.z));
    plaque(hall, 'DIVE BAY', hatch.x, 0.89, hatch.z - 1.03, 1.65);

    for (const deck of WORLD_DECKS) {
      const main = deck.id === 'mainland';
      const count = main ? 8 : 3;
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count + 0.19;
        const radius = deck.radius * 0.66;
        const x = deck.x + Math.cos(angle) * radius;
        const z = deck.z + Math.sin(angle) * radius;
        const y = -deck.radius * 0.21;
        const size = main ? 8.1 : 4.2;
        mesh(this.engines, new THREE.CylinderGeometry(size, size * 0.8, size * 2, 12), dark, x, y, z);
        mesh(this.engines, new THREE.CylinderGeometry(size * 0.88, size * 0.79, size * 0.26, 12), brass, x, y - size, z);
        mesh(this.engines, new THREE.CylinderGeometry(size * 0.7, size * 0.68, 0.35, 12), teal, x, y - size * 1.13, z);
        const plume = mesh(this.engines, new THREE.ConeGeometry(size * 0.65, size * 3, 12, 1, true), this.engineGlow, x, y - size * 2.77, z);
        plume.rotation.z = Math.PI;
        this.plumes.push(plume);
        const float = mesh(this.flotation, new THREE.CapsuleGeometry(size * 0.6, size * 4.6, 4, 9), amber,
          deck.x + Math.cos(angle) * (deck.radius - 3), -8.4, deck.z + Math.sin(angle) * (deck.radius - 3));
        float.rotation.set(0, angle, Math.PI / 2, 'YXZ');
      }
      const shell = mesh(this.dome, new THREE.SphereGeometry(deck.radius * 0.995, main ? 64 : 32, 24, 0, 2 * Math.PI, 0, Math.PI / 2),
        this.shield, deck.x, 0.04, deck.z);
      shell.scale.y = 0.56;
      shell.renderOrder = 3;
    }
    for (const [x, z] of [[-44, -62], [44, -62], [0, 68]]) {
      mesh(this.boosters, new THREE.CylinderGeometry(10, 8.2, 20, 18), dark, x, -50, z);
      mesh(this.boosters, new THREE.CylinderGeometry(9.5, 10.1, 4.4, 18), brass, x, -61.4, z);
      mesh(this.boosters, new THREE.CylinderGeometry(7.8, 7.9, 0.64, 18), this.ignition, x, -63.5, z);
      const plume = mesh(this.boosters, new THREE.CylinderGeometry(1, 0.032, 1, 20, 16, true), this.exhaust, x, -64, z);
      this.boosterPlumes.push(plume);
    }
    this.dome.visible = this.flotation.visible = this.boosters.visible = false;
  }

  stage(time: number, throttle: number, afloat: number, shield: number, ignition: number, open: boolean): void {
    this.engineGlow.opacity = throttle * (0.48 + 0.15 * Math.sin(time * 12));
    this.plumes.forEach((plume, i) => {
      plume.visible = throttle > 0.04;
      plume.scale.y = 0.36 + throttle * (0.66 + 0.12 * Math.sin(time * 10 + i));
    });
    this.flotation.visible = afloat > 0.015;
    this.flotation.scale.setScalar(0.87 + 0.13 * afloat);
    this.dome.visible = shield > 0.001;
    this.shield.uniforms.closure.value = shield;
    this.shield.uniforms.seconds.value = time;
    this.boosters.visible = shield > 0.995;
    this.boosters.position.y = 11 * (1 - THREE.MathUtils.smoothstep(ignition, 0, 0.48));
    this.ignition.emissiveIntensity = 0.08 + ignition * 2.1;
    this.exhaust.uniforms.power.value = ignition;
    this.exhaust.uniforms.seconds.value = time;
    this.boosterPlumes.forEach((plume, index) => {
      const length = (13 + 133 * ignition) * (0.94 + 0.06 * Math.sin(time * 16 + index * 1.8));
      plume.visible = ignition > 0.015;
      plume.scale.set(7.9, length, 7.9);
      plume.position.y = -63.6 - length / 2;
    });
    const width = open ? 1.75 : 0.615;
    this.hatch.forEach((panel, index) => {
      const target = EXPEDITION_HATCH.x + (index ? 1 : -1) * width;
      panel.position.x = THREE.MathUtils.lerp(panel.position.x, target, 0.085);
    });
  }
}
