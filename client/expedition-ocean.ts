import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { expeditionSeafloor } from '../shared/expedition.ts';
import { WORLD_DECKS } from '../shared/sky-district.ts';
import { OceanWildlife } from './expedition-wildlife.ts';
import { immerse, PropWash } from './expedition-water-light.ts';
import { driftingJellies } from './expedition-jellies.ts';

const seed = (id: number) => THREE.MathUtils.euclideanModulo(Math.sin(id * 43.77 + 2.3) * 43758.5453, 1);
const TAU = Math.PI * 2;
const shallow = new THREE.Color('#368e9e');
const deep = new THREE.Color('#092638');
const bedSize = 1160,
  bedCells = 224;
function reefBed(x: number, z: number) {
  const step = bedSize / bedCells,
    ix = (x + bedSize / 2) / step,
    iz = (z + bedSize / 2) / step;
  const fx = ix - Math.floor(ix),
    fz = iz - Math.floor(iz),
    ax = x - fx * step,
    az = z - fz * step;
  const b = expeditionSeafloor(ax, az + step),
    d = expeditionSeafloor(ax + step, az);
  return fx + fz < 1
    ? (1 - fx - fz) * expeditionSeafloor(ax, az) + fz * b + fx * d
    : (fx + fz - 1) * expeditionSeafloor(ax + step, az + step) + (1 - fx) * b + (1 - fz) * d;
}
function stoneFinish(material: THREE.MeshStandardMaterial, name: string, repeat: number, bump: number) {
  const loader = new THREE.TextureLoader();
  for (const kind of ['color', 'normal'] as const)
    loader.load(
      '/expedition/reef/' + name + '-' + kind + '.webp',
      (texture) => {
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.setScalar(repeat);
        texture.anisotropy = 4;
        if (kind === 'color') {
          texture.colorSpace = THREE.SRGBColorSpace;
          material.map = texture;
        } else {
          material.normalMap = texture;
          material.normalScale.setScalar(bump);
        }
        material.needsUpdate = true;
      },
      undefined,
      () => {
        /* Keep the procedural substrate if the local image is unavailable. */
      },
    );
}
let sheet: THREE.PlaneGeometry | undefined;
export function oceanSheet() {
  if (sheet) return sheet;
  sheet = new THREE.PlaneGeometry(2, 2, 160, 160).rotateX(-Math.PI / 2);
  const pos = sheet.attributes.position;
  const span = (v: number) =>
    Math.sign(v) * (Math.abs(v) * 685 + Math.max(0, (Math.abs(v) - 0.8) / 0.2) ** 2 * 3800);
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, span(pos.getX(i)), 0, span(pos.getZ(i)));
  sheet.computeBoundingSphere();
  return sheet;
}

export function oceanSurface(clock: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      seaTime: clock,
      haze: { value: shallow.clone() },
      overReef: { value: 0 },
      landing: { value: 0 },
      pulse: { value: 0 },
    },
    vertexShader: `
      uniform float seaTime;
      varying vec3 waterPosition;
      void main() {
        vec4 world=modelMatrix*vec4(position,1.0);
        world.y+=.26*sin(dot(world.xz,vec2(.043,.068))-seaTime*.71)+.16*sin(dot(world.xz,vec2(-.081,.029))+seaTime*.64);
        waterPosition=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader: `
      uniform float seaTime,overReef,landing,pulse;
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
        slope+=vec2(.011,.018)*cos(dot(p,vec2(.043,.068))-t*.71)+vec2(-.013,.005)*cos(dot(p,vec2(-.081,.029))+t*.64);
        float capillary=dot(p,vec2(2.2,-1.4))+sin(d)*.85-t*2.75;
        slope+=vec2(.026,-.017)*cos(capillary)*(1.-smoothstep(.25,1.8,fwidth(capillary)));
        vec3 n=normalize(vec3(-slope.x,1.0,-slope.y));
        vec3 view=normalize(cameraPosition-waterPosition);
        vec3 sun=normalize(vec3(-0.36,0.86,0.31));
        float distanceToEye=length(cameraPosition-waterPosition);
        float glint=pow(max(0.0,dot(reflect(-sun,n),view)),85.0);
        float crest=sin(a)+sin(b)+0.38*sin(c);
        vec3 color; float alpha=1.;
        if (view.y>=0.0) {
          float fresnel=pow(1.0-max(0.0,dot(n,view)),5.0);
          vec3 reflection=mix(vec3(0.085,0.24,0.34),vec3(0.42,0.59,0.69),fresnel);
          color=mix(vec3(0.019,0.135,0.169)*(0.86+0.19*crest),reflection,0.23+0.66*fresnel);
          color+=vec3(1.05,0.94,0.72)*glint;
          alpha=mix(1.,clamp(.14+.78*fresnel+.57*glint,.14,1.),overReef);
          float foam=smoothstep(1.91,2.33,crest)*smoothstep(0.27,0.79,sin(c*3.0+d));
          color=mix(color,vec3(0.41,0.62,0.67),foam*0.52*(1.0-smoothstep(70.0,270.0,distanceToEye)));
          if(landing>.001){
            float gap=1.e5;
            ${WORLD_DECKS.map((deck) => 'gap=min(gap,abs(length(p-vec2(' + deck.x.toFixed(1) + ',' + deck.z.toFixed(1) + '))-' + deck.radius.toFixed(1) + '));').join('\n')}
            float wave=gap-pulse*28.+sin(dot(p,vec2(.41,.37)))*.41;
            float trail=exp(-abs(wave)*.14)*(.48+.52*cos(wave*2.3));
            color=mix(color,vec3(.62,.80,.83),landing*trail*.86);
          }
        } else {
          // The sky is visible through Snell's window; grazing rays reflect the water column.
          float aperture=smoothstep(0.645,0.705,dot(n,-view));
          float sunlight=pow(max(0.0,dot(normalize(-view+vec3(slope.x,0.0,slope.y)*0.7),sun)),23.0);
          vec3 transmission=vec3(0.33,0.64,0.76)+vec3(0.84,0.77,0.56)*sunlight;
          color=mix(haze*(.90+.17*crest),transmission,aperture);
        }
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (view.y<0.0) {
          float hazeFactor=1.-exp(-max(0.,distanceToEye-10.)*.009);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(haze,1.0)).rgb,hazeFactor);
        }
      }
    `,
  });
}

function seafloor(clock: { value: number }) {
  const geometry = new THREE.PlaneGeometry(bedSize, bedSize, bedCells, bedCells).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++)
    positions.setY(i, expeditionSeafloor(positions.getX(i), positions.getZ(i)));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  stoneFinish(material, 'shelf', bedSize / 7.2, 0.76);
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
      #ifdef USE_MAP
        diffuseColor.rgb*=mix(vec3(.6,.69,.68),vec3(1.18,1.12,.94),shallowShelf*(1.-exposed))*(.97+.04*ripple+.07*sediment);
      #else
        diffuseColor.rgb=mix(rock,sand,shallowShelf*(1.-exposed))*(.90+ripple*.075+strata*.035+grains*.07);
      #endif`,
      );
  };
  const floor = new THREE.Mesh(geometry, material);
  floor.receiveShadow = true;
  return floor;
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
  function ribbon(
    y: number,
    height: number,
    spread: number,
    width: number,
    angle: number,
    phase: number,
    leaf = false,
  ) {
    const origin = vertices.length / 3;
    const steps = grass ? 7 : 13;
    const sx = Math.cos(angle),
      sz = Math.sin(angle);
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const w =
        width * Math.max(0.014, Math.sin(Math.PI * t) ** 0.65) * (1 + 0.14 * Math.sin(t * 31 + phase));
      const drift = spread * (t * t * 0.42 + t * 0.58);
      const fold = (leaf ? 0.026 : 0.055) * Math.sin(t * 12.0 + phase) * Math.sin(t * Math.PI);
      for (const edge of [-1, 0, 1]) {
        vertices.push(
          (leaf ? 0.14 * y * y : 0) + sx * drift - sz * w * edge,
          y +
            (leaf ? height * (0.53 * Math.sin(t * Math.PI) + 0.38 * t) : t * height) +
            fold * edge +
            (edge === 0 ? 0.003 : 0),
          (leaf ? 0.06 * y : 0) + sz * drift + sx * w * edge,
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
    // A continuous stipe keeps the laminae attached even in a strong current.
    const origin = vertices.length / 3;
    for (let i = 0; i <= 14; i++)
      for (let j = 0; j < 6; j++) {
        const t = i / 14,
          a = (j * TAU) / 6,
          r = 0.024 * (1 - t * 0.68);
        vertices.push(0.14 * t * t + r * Math.cos(a), t, 0.06 * t + r * Math.sin(a));
        colors.push(0.18, 0.22, 0.065);
        if (i) {
          const a0 = origin + (i - 1) * 6 + j,
            b0 = origin + (i - 1) * 6 + ((j + 1) % 6);
          faces.push(a0, a0 + 6, b0, b0, a0 + 6, b0 + 6);
        }
      }
    for (let i = 0; i < 13; i++)
      ribbon(
        0.1 + i * 0.064,
        0.13 + seed(i) * 0.12,
        0.43 + seed(i + 1) * 0.71,
        0.072 + seed(i + 3) * 0.032,
        i * 2.39,
        i * 0.7,
        true,
      );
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
    const z = near ? 1 + seed(key + 9) * 135 : (seed(key + 10) - 0.5) * 407;
    const bank = 14 + 4 * Math.sin(z * 0.14) + seed(Math.floor(z / 12) + 2) * 9;
    const x = near
      ? side * (bank + seed(key + 12) ** 1.72 * (grass ? 47 : 31))
      : (seed(key + 11) * 2 - 1) * 179;
    const bed = reefBed(x, z);
    const sunlit = 1 - THREE.MathUtils.smoothstep(-bed, 48, 138);
    const height =
      (grass ? 0.53 + seed(key + 7) * 1.6 : 3.1 + seed(key + 7) ** 1.15 * 20) * (0.13 + 0.87 * sunlit);
    place.position.set(x, bed - 0.09, z);
    const width = grass ? 0.82 + seed(key + 11) * 1.0 : 1.15 + height * 0.237;
    place.scale.set(width, Math.min(height, (-bed - 2.2) * 0.9), width);
    place.rotation.y = seed(key + 4) * TAU;
    place.updateMatrix();
    patch.setMatrixAt(i, place.matrix);
    tint.setRGB(0.76 + seed(key + 5) * 0.24, 0.79 + seed(key + 3) * 0.19, 0.62 + seed(key + 6) * 0.22);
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
  // Continuous spherical UVs for the scan; the seam is split before normal mapping.
  const texturedStone = stoneGeometry.toNonIndexed();
  stoneGeometry.dispose();
  const sp = texturedStone.attributes.position,
    uv = new Float32Array(sp.count * 2);
  for (let i = 0; i < sp.count; i += 3) {
    for (let j = i; j < i + 3; j++) {
      const x = sp.getX(j),
        y = sp.getY(j),
        z = sp.getZ(j);
      uv[j * 2] = 0.5 + Math.atan2(z, x) / TAU;
      uv[j * 2 + 1] = 0.5 + Math.asin(y / Math.hypot(x, y, z)) / Math.PI;
    }
    const u = [uv[i * 2], uv[i * 2 + 2], uv[i * 2 + 4]];
    if (Math.max(...u) - Math.min(...u) > 0.5)
      for (let j = i; j < i + 3; j++) if (uv[j * 2] < 0.5) uv[j * 2] += 1;
  }
  texturedStone.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const stonePaint = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  stoneFinish(stonePaint, 'limestone', 2.4, 0.83);
  const rocks = new THREE.InstancedMesh(texturedStone, stonePaint, 168);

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
    const z = near ? -21 + seed(key + 6) * 172 : (seed(key + 7) * 2 - 1) * 433;
    const x = (i % 2 ? -1 : 1) * (7 + seed(key + 8) ** 1.8 * (near ? 68 : 366));
    const y = reefBed(x, z);
    const size = 1.3 + seed(key + 9) ** 2 * (near ? 9.1 : 15.0);
    pose.position.set(x, y - 0.65, z);
    pose.rotation.set(0, seed(key + 4) * TAU, 0);
    pose.scale.set(size, Math.min(3.8, size * 0.53), size * (0.5 + seed(key + 1) * 0.59));
    pose.updateMatrix();
    rocks.setMatrixAt(i, pose.matrix);
    color.setRGB(0.69 + seed(key + 12) * 0.29, 0.73 + seed(key + 13) * 0.25, 0.68 + seed(key + 14) * 0.22);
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
      pose.position.set(x + 2, reefBed(x + 2, z - 3) - 0.13, z - 3);
      pose.scale.setScalar(size);
      pose.updateMatrix();
      fans.setMatrixAt(i, pose.matrix);
      fans.setColorAt(i, color.set(i % 2 ? '#b87b45' : '#bc6451'));
    }
  }
  rocks.castShadow = rocks.receiveShadow = corals.castShadow = true;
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
  private readonly sun = new THREE.DirectionalLight('#fff0ce', 2.7);
  private readonly ambient = new THREE.HemisphereLight('#b4dae2', '#364c54', 1.1);
  private readonly wildlife: OceanWildlife;
  private readonly wake: PropWash;
  private readonly sky = new THREE.Color('#a7dbe1');
  private readonly background = shallow.clone();

  constructor(
    private readonly surfaceMaterial: THREE.ShaderMaterial,
    clock: { value: number },
    submarine: THREE.Group,
  ) {
    this.scene.background = this.background;
    this.scene.fog = this.fog;
    const surface = new THREE.Mesh(oceanSheet(), surfaceMaterial);
    surface.position.y = -0.5;
    surface.renderOrder = 0;
    this.sun.position.set(-35, 90, 30);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -68, right: 68, top: 68, bottom: -68, near: 1, far: 205 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.13;
    this.sun.shadow.bias = -0.00035;
    this.scene.add(this.sun.target);
    submarine.traverse((part) => {
      if (part instanceof THREE.Mesh) part.castShadow = part.receiveShadow = true;
    });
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
      driftingJellies(clock),
    );
    this.wildlife = new OceanWildlife(this.scene, clock);
    this.wake = new PropWash(clock);
    this.scene.add(this.wake.points);
    immerse(this.scene, clock, this.tint);
  }

  update(
    time: number,
    cameraDepth: number,
    submarine: THREE.Group,
    speed: number,
    dt: number,
    ballast: number,
  ): void {
    const depth = THREE.MathUtils.smoothstep(-cameraDepth, 28, 220);
    this.tint.copy(shallow).lerp(deep, depth);
    this.background.copy(this.tint).lerp(this.sky, THREE.MathUtils.smoothstep(cameraDepth, -0.9, 0.1));
    this.fog.color.copy(this.tint);
    this.surfaceMaterial.uniforms.haze.value.copy(this.tint);
    this.surfaceMaterial.uniforms.overReef.value = 1;
    this.fog.density = 0.003 + depth * 0.0024;
    this.sun.target.position.copy(submarine.position);
    this.sun.position.copy(submarine.position);
    this.sun.position.x -= 43;
    this.sun.position.y += 86;
    this.sun.position.z += 34;
    this.sun.intensity = 2.7 - depth * 2.04;
    this.ambient.intensity = 1.1 - depth * 0.53;
    this.wildlife.update(time, submarine.position, dt);
    this.wake.update(time, dt, submarine, speed, ballast);
  }
}
