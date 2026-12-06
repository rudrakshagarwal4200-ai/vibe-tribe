import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { expeditionSeafloor } from '../shared/expedition.ts';
import { OceanWildlife } from './expedition-wildlife.ts';

const seed = (id: number) => THREE.MathUtils.euclideanModulo(Math.sin(id * 43.77 + 2.3) * 43758.5453, 1);
const TAU = Math.PI * 2;
const shallow = new THREE.Color('#3691a3');
const deep = new THREE.Color('#102938');

export function oceanSurface(clock: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: { seaTime: clock, haze: { value: shallow.clone() } },
    vertexShader: `
      varying vec3 waterPosition;
      void main() {
        vec4 world=modelMatrix*vec4(position,1.0);
        waterPosition=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader: `
      uniform float seaTime;
      uniform vec3 haze;
      varying vec3 waterPosition;
      void main() {
        vec2 p=waterPosition.xz;
        float t=seaTime;
        float a=dot(p,vec2(0.12,0.052))-t*0.88;
        float b=dot(p,vec2(-0.056,0.18))+t*0.64;
        float c=dot(p,vec2(0.31,-0.19))-t*1.57;
        float d=dot(p,vec2(0.48,0.54))+t*2.03;
        a+=sin(d*0.67)*0.31;
        b+=sin(c*0.52)*0.34;
        vec2 slope=vec2(0.086,0.039)*cos(a)+vec2(-0.039,0.112)*cos(b)
          +vec2(0.068,-0.050)*cos(c)+vec2(0.036,0.043)*cos(d);
        vec3 n=normalize(vec3(-slope.x,1.0,-slope.y));
        vec3 view=normalize(cameraPosition-waterPosition);
        vec3 sun=normalize(vec3(-0.36,0.86,0.31));
        float distanceToEye=length(cameraPosition-waterPosition);
        float glint=pow(max(0.0,dot(reflect(-sun,n),view)),85.0);
        float crest=sin(a)+sin(b)+0.38*sin(c);
        vec3 color;
        if (view.y>=0.0) {
          float fresnel=pow(1.0-max(0.0,dot(n,view)),5.0);
          vec3 reflection=mix(vec3(0.085,0.24,0.34),vec3(0.42,0.59,0.69),fresnel);
          color=mix(vec3(0.019,0.135,0.169)*(0.86+0.19*crest),reflection,0.23+0.66*fresnel);
          color+=vec3(1.05,0.94,0.72)*glint;
          float foam=smoothstep(1.91,2.33,crest)*smoothstep(0.27,0.79,sin(c*3.0+d));
          color=mix(color,vec3(0.41,0.62,0.67),foam*0.52*(1.0-smoothstep(70.0,270.0,distanceToEye)));
        } else {
          float aperture=smoothstep(0.52,0.90,dot(n,-view));
          float sunlight=pow(max(0.0,dot(normalize(-view+vec3(slope.x,0.0,slope.y)*0.7),sun)),23.0);
          vec3 transmission=vec3(0.16,0.49,0.57)+vec3(0.45,0.53,0.47)*sunlight;
          color=mix(vec3(0.023,0.20,0.25)*(0.87+0.22*crest),transmission,aperture);
        }
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (view.y<0.0) {
          float hazeFactor=smoothstep(47.0,340.0,distanceToEye);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(haze,1.0)).rgb,hazeFactor);
        }
      }
    `,
  });
}

function seafloor(clock: { value: number }) {
  const geometry = new THREE.PlaneGeometry(1160, 1160, 160, 160).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++)
    positions.setY(i, expeditionSeafloor(positions.getX(i), positions.getZ(i)));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seaTime = clock;
    shader.vertexShader =
      'varying vec3 seabed;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nseabed=(modelMatrix*vec4(position,1.0)).xyz;',
      );
    shader.fragmentShader =
      'uniform float seaTime; varying vec3 seabed;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p=seabed.xz;
      float sediment=sin(p.x*0.067+p.y*0.12)*cos(p.y*0.087-p.x*0.094);
      float strata=sin(p.x*0.27+p.y*0.43+sin(p.x*0.13)*2.6);
      float ripple=sin(p.x*0.34+p.y*1.28+sediment*3.0+0.33*strata);
      float grains=fract(sin(dot(floor(p*18.0),vec2(12.9898,78.233)))*43758.5453);
      vec3 sand=mix(vec3(0.31,0.31,0.21),vec3(0.57,0.53,0.34),sediment*0.5+0.5);
      vec3 rock=vec3(0.14,0.20,0.17)*(0.86+0.21*strata);
      float shallowShelf=smoothstep(-150.0,-45.0,seabed.y);
      float slope=abs(normalize(cross(dFdx(seabed),dFdy(seabed))).y);
      float exposed=1.0-smoothstep(0.73,0.96,slope+sediment*0.07);
      diffuseColor.rgb=mix(rock,sand,shallowShelf*(1.0-exposed))*((0.85+ripple*0.092+strata*0.045)+grains*0.085);
      float a=sin(p.x*0.72+p.y*0.22+seaTime*1.92+sin(p.y*0.41-seaTime)*1.6);
      float b=sin(p.y*0.82-p.x*0.27-seaTime*1.64+sin(p.x*0.59+seaTime)*1.48);
      float network=pow(1.0-min(1.0,min(abs(a+b*0.62),abs(b-a*0.75))),7.0);
      diffuseColor.rgb+=vec3(0.34,0.44,0.29)*network*shallowShelf*(0.27+0.16*strata);`,
      );
  };
  return new THREE.Mesh(geometry, material);
}

function kelpGeometry(grass: boolean) {
  const geometry = new THREE.BufferGeometry();
  const vertices: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  const baseColor = new THREE.Color(grass ? '#3e592f' : '#333f24');
  const tipColor = new THREE.Color(grass ? '#91a953' : '#a09644');
  const tint = new THREE.Color();

  // Each ribbon has a raised midrib and a curled, tapered edge.
  function ribbon(y: number, height: number, spread: number, width: number, angle: number, phase: number) {
    const origin = vertices.length / 3;
    const steps = grass ? 7 : 13;
    const sx = Math.cos(angle),
      sz = Math.sin(angle);
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const w = width * Math.max(0.015, Math.sin(Math.PI * t) ** 0.75);
      const drift = spread * (t * t * 0.64 + t * 0.36);
      const fold = 0.1 * Math.sin(t * 13.0 + phase) * Math.sin(t * Math.PI);
      for (const edge of [-1, 0, 1]) {
        vertices.push(
          sx * drift - sz * w * edge,
          y + t * height + fold * edge + (edge === 0 ? 0.023 : 0),
          sz * drift + sx * w * edge,
        );
        tint.copy(baseColor).lerp(tipColor, 0.15 + t * 0.68 + (edge === 0 ? 0.13 : 0));
        colors.push(tint.r, tint.g, tint.b);
      }
      if (step > 0)
        for (const side of [0, 1]) {
          const i = origin + (step - 1) * 3 + side;
          faces.push(i, i + 1, i + 3, i + 1, i + 4, i + 3);
        }
    }
  }

  if (!grass) {
    ribbon(0, 1.03, 0.12, 0.037, 0.5, 2);
    for (let i = 0; i < 7; i++)
      ribbon(0.14 + i * 0.105, 0.24 + seed(i) * 0.2, 0.23 + seed(i + 1) * 0.31, 0.085, i * 2.39, i * 0.7);
  } else {
    for (let i = 0; i < 7; i++)
      ribbon(0, 0.56 + seed(i + 8) * 0.44, 0.22 + seed(i + 2) * 0.57, 0.07, i * 2.39, i);
  }
  geometry.setIndex(faces);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function plants(clock: { value: number }, grass: boolean) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.75,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seaTime = clock;
    shader.vertexShader =
      'uniform float seaTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float tip=transformed.y*transformed.y;
      vec3 root=instanceMatrix[3].xyz;
      float cycle=seaTime*1.29+root.x*0.20+root.z*0.13;
      transformed.x+=sin(cycle)*tip*0.24;
      transformed.z+=cos(cycle*0.77+transformed.y*2.0)*tip*0.18;
    `,
      );
  };

  const patch = new THREE.InstancedMesh(kelpGeometry(grass), material, grass ? 530 : 360);
  const place = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < patch.count; i++) {
    const key = i * 19 + (grass ? 13 : 11);
    const near = i < patch.count * 0.62;
    const side = i % 2 === 0 ? -1 : 1;
    const z = near ? 1 + seed(key + 9) * 135 : (seed(key + 10) - 0.36) * 320;
    const bank = 14 + 4 * Math.sin(z * 0.14) + seed(Math.floor(z / 12) + 2) * 9;
    const x = near
      ? side * (bank + seed(key + 12) ** 1.72 * (grass ? 47 : 31))
      : (seed(key + 11) * 2 - 1) * 179;
    const height = grass ? 0.43 + seed(key + 7) * 1.25 : 2.1 + seed(key + 7) ** 1.2 * 18;
    const bed = expeditionSeafloor(x, z);
    place.position.set(x, bed - 0.35, z);
    const width = grass ? 0.82 + seed(key + 11) * 1.0 : 1.15 + height * 0.237;
    place.scale.set(width, height, width);
    place.rotation.y = seed(key + 4) * TAU;
    place.updateMatrix();
    patch.setMatrixAt(i, place.matrix);
    tint.setHSL(0.21 + seed(key + 5) * 0.09, 0.23 + seed(key + 3) * 0.25, 0.5 + seed(key + 6) * 0.32);
    patch.setColorAt(i, tint);
  }
  return patch;
}

function fanCoral() {
  const branches: THREE.BufferGeometry[] = [];
  const vertical = new THREE.Vector3(0, 1, 0);
  function stem(from: THREE.Vector3, to: THREE.Vector3, width: number) {
    const direction = to.clone().sub(from);
    const geometry = new THREE.CylinderGeometry(width * 0.42, width, direction.length(), 5);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vertical, direction.normalize()));
    const center = from.clone().lerp(to, 0.5);
    geometry.translate(center.x, center.y, center.z);
    branches.push(geometry);
  }
  const base = new THREE.Vector3();
  const trunk = new THREE.Vector3(0.035, 0.64, -0.03);
  stem(base, trunk, 0.067);
  for (let i = 0; i < 9; i++) {
    const angle = 0.34 + (i * Math.PI * 0.83) / 8;
    const spread = 0.77 + seed(i + 3) * 0.22;
    const branch = new THREE.Vector3(
      Math.cos(angle) * spread,
      0.58 + Math.sin(angle) * 0.84,
      Math.sin(i * 3.2) * 0.09,
    );
    const joint = trunk.clone().lerp(branch, 0.48);
    stem(trunk, joint, 0.035);
    stem(joint, branch, 0.022);
    for (const side of [-1, 1]) {
      const leaf = joint
        .clone()
        .lerp(branch, 0.73)
        .add(new THREE.Vector3(side * 0.16, 0.13, side * 0.13));
      stem(joint, leaf, 0.014);
    }
  }
  const geometry = mergeGeometries(branches);
  branches.forEach((branch) => branch.dispose());
  const fans = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.82 }), 58);
  return fans;
}

function reef() {
  const group = new THREE.Group();
  const roughRock = new THREE.IcosahedronGeometry(1, 3);
  roughRock.deleteAttribute('normal');
  roughRock.deleteAttribute('uv');
  const stoneGeometry = mergeVertices(roughRock);
  roughRock.dispose();
  const rockVertices = stoneGeometry.attributes.position;
  for (let i = 0; i < rockVertices.count; i++) {
    const x = rockVertices.getX(i),
      y = rockVertices.getY(i),
      z = rockVertices.getZ(i);
    const shape = 1 + Math.sin(x * 13.4 + z * 8.4) * 0.12 + Math.cos(y * 14.1 - z * 11.2) * 0.09;
    rockVertices.setXYZ(i, x * shape, y * shape, z * shape);
  }
  stoneGeometry.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(
    stoneGeometry,
    new THREE.MeshStandardMaterial({ roughness: 0.91 }),
    168,
  );

  // Layered ridges give the coral colonies a rounded, ribbed silhouette.
  const coralGeometry = new THREE.SphereGeometry(1, 19, 12);
  const coralVertices = coralGeometry.attributes.position;
  for (let i = 0; i < coralVertices.count; i++) {
    const x = coralVertices.getX(i),
      y = coralVertices.getY(i),
      z = coralVertices.getZ(i);
    const angle = Math.atan2(z, x);
    const ridge = 0.08 * Math.cos(angle * 17 + y * 5) + 0.046 * Math.sin(angle * 9 - y * 15);
    coralVertices.setXYZ(i, x * (1 + ridge), y * (1 + ridge), z * (1 + ridge));
  }
  coralGeometry.computeVertexNormals();
  const corals = new THREE.InstancedMesh(
    coralGeometry,
    new THREE.MeshStandardMaterial({ roughness: 0.83 }),
    144,
  );
  const fans = fanCoral();
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  const coralPalette = ['#b56052', '#bf8552', '#7c6b6b', '#b99768', '#607a66'];

  for (let i = 0; i < rocks.count; i++) {
    const key = i * 25;
    const near = i < 116;
    const z = near ? -6 + seed(key + 6) * 155 : (seed(key + 7) * 2 - 1) * 404;
    const x = (i % 2 ? -1 : 1) * (7 + seed(key + 8) ** 1.8 * (near ? 68 : 366));
    const y = expeditionSeafloor(x, z);
    const size = 1.3 + seed(key + 9) ** 2 * (near ? 9.1 : 15.0);
    pose.position.set(x, y - 0.65, z);
    pose.rotation.set(0, seed(key + 4) * TAU, 0);
    pose.scale.set(size, Math.min(3.8, size * 0.53), size * (0.5 + seed(key + 1) * 0.59));
    pose.updateMatrix();
    rocks.setMatrixAt(i, pose.matrix);
    color.setHSL(0.19 + seed(key + 12) * 0.13, 0.07 + seed(key + 13) * 0.24, 0.22 + seed(key + 14) * 0.2);
    rocks.setColorAt(i, color);
    if (i < corals.count) {
      const scale = 0.24 + seed(key + 15) ** 2 * 1.55;
      pose.position.set(x + size * 0.53, y + pose.scale.y * 0.51, z + size * 0.036);
      pose.scale.set(scale * 1.24, scale * 0.74, scale);
      pose.updateMatrix();
      corals.setMatrixAt(i, pose.matrix);
      corals.setColorAt(i, color.set(coralPalette[i % coralPalette.length]));
    }
    if (i < fans.count) {
      const size = 0.65 + seed(key + 16) * 1.05;
      pose.position.set(x + 2, expeditionSeafloor(x + 2, z - 3) - 0.25, z - 3);
      pose.scale.setScalar(size);
      pose.updateMatrix();
      fans.setMatrixAt(i, pose.matrix);
      fans.setColorAt(i, color.set(i % 2 ? '#b87b45' : '#bc6451'));
    }
  }
  group.add(rocks, corals, fans);
  return group;
}

function sunShafts(clock: { value: number }) {
  const material = new THREE.ShaderMaterial({
    uniforms: { seaTime: clock },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 shaftNormal, shaftWorld;
      varying float height, shaftSeed;
      void main() {
        height=position.y+0.5;
        shaftSeed=instanceMatrix[3].z;
        shaftNormal=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
        vec4 world=modelMatrix*instanceMatrix*vec4(position,1.0);
        shaftWorld=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader: `
      uniform float seaTime;
      varying vec3 shaftNormal, shaftWorld;
      varying float height, shaftSeed;
      void main() {
        vec3 eye=normalize(cameraPosition-shaftWorld);
        float edge=abs(dot(normalize(shaftNormal),eye));
        float taper=smoothstep(0.0,0.63,height)*(1.0-smoothstep(0.84,1.0,height));
        float shimmer=0.36+0.25*sin(shaftSeed*0.34+seaTime*0.93)+0.22*sin(seaTime*0.58-shaftSeed);
        gl_FragColor=vec4(0.38,0.70,0.64,edge*taper*shimmer*0.086);
        #include <colorspace_fragment>
      }
    `,
  });
  const beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 1, 1, 13, 1, true), material, 22);
  const pose = new THREE.Object3D();
  for (let i = 0; i < beams.count; i++) {
    const key = i * 13;
    pose.scale.set(1.4 + seed(key + 6) * 5.8, 28 + seed(key + 7) * 22, 1.8 + seed(key + 8) * 6.3);
    pose.position.set((seed(key + 3) - 0.5) * 121, -pose.scale.y / 2, (seed(key + 4) - 0.27) * 135);
    pose.rotation.set(0.15, 0, 0.3);
    pose.updateMatrix();
    beams.setMatrixAt(i, pose.matrix);
  }
  return beams;
}

function marineSnow(clock: { value: number }) {
  const particles = new THREE.BufferGeometry();
  const positions = new Float32Array(820 * 3);
  for (let i = 0; i < positions.length / 3; i++) {
    const key = i * 21;
    positions.set([(seed(key + 1) - 0.5) * 170, -5 - seed(key + 2) * 89, seed(key + 3) * 216 - 42], i * 3);
  }
  particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(
    particles,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { seaTime: clock },
      vertexShader: `
      uniform float seaTime;
      varying float opacity;
      void main() {
        vec3 drift=position+vec3(sin(seaTime*0.39+position.y)*1.8,cos(seaTime*0.28+position.x)*0.8,sin(seaTime*0.27)*2.6);
        vec4 view=modelViewMatrix*vec4(drift,1.0);
        float d=-view.z;
        opacity=smoothstep(2.0,7.0,d)*(1.0-smoothstep(22.0,81.0,d))*0.43;
        gl_PointSize=clamp(41.0/max(d,1.0),0.4,2.4);
        gl_Position=projectionMatrix*view;
      }
    `,
      fragmentShader: `
      varying float opacity;
      void main() {
        gl_FragColor=vec4(0.45,0.67,0.61,opacity*(1.0-smoothstep(0.12,0.5,length(gl_PointCoord-0.5))));
        #include <colorspace_fragment>
      }
    `,
    }),
  );
}

export class ExpeditionOcean {
  readonly scene = new THREE.Scene();
  private readonly tint = shallow.clone();
  private readonly fog = new THREE.FogExp2(shallow, 0.004);
  private readonly sun = new THREE.DirectionalLight('#d1f2e4', 2.1);
  private readonly ambient = new THREE.HemisphereLight('#95dbd7', '#355150', 1.55);
  private readonly wildlife: OceanWildlife;

  constructor(
    private readonly surfaceMaterial: THREE.ShaderMaterial,
    clock: { value: number },
    submarine: THREE.Group,
  ) {
    this.scene.background = this.tint;
    this.scene.fog = this.fog;
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
      surfaceMaterial,
    );
    surface.position.y = -0.5;
    this.sun.position.set(-35, 90, 30);
    this.scene.add(
      surface,
      submarine,
      this.sun,
      this.ambient,
      seafloor(clock),
      plants(clock, true),
      plants(clock, false),
      reef(),
      sunShafts(clock),
      marineSnow(clock),
    );
    this.wildlife = new OceanWildlife(this.scene, clock);
  }

  update(time: number, cameraDepth: number): void {
    const depth = THREE.MathUtils.smoothstep(-cameraDepth, 28, 220);
    this.tint.copy(shallow).lerp(deep, depth);
    this.fog.color.copy(this.tint);
    this.surfaceMaterial.uniforms.haze.value.copy(this.tint);
    this.fog.density = 0.004 + depth * 0.0041;
    this.sun.intensity = 2.1 - depth * 1.53;
    this.ambient.intensity = 1.55 - depth * 0.74;
    this.wildlife.update(time);
  }
}
