import * as THREE from 'three';
import { EXPEDITION_MOON, EXPEDITION_SPACE_BODIES } from '../shared/expedition.ts';
export { spaceLaunchProfile } from '../shared/expedition.ts';

const TAU = Math.PI * 2;
const ease = (value: number, from: number, to: number) => THREE.MathUtils.smoothstep(value, from, to);
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const seed = (n: number) => THREE.MathUtils.euclideanModulo(Math.sin(n * 78.233 + 7.13) * 43758.5453, 1);

// This is a tripod on the Earth–Moon baseline. Panning and optical zoom keep the ship readable
// at interplanetary distances without changing the observer's position or towing the scenery.
export const LUNAR_OBSERVER = point(EXPEDITION_MOON.x - 61, EXPEDITION_MOON.y + 55, EXPEDITION_MOON.z + 68);
const pan = new THREE.Vector3(), axis = new THREE.Vector3(), landmark = new THREE.Vector3(), framing = new THREE.Vector3();

export function lunarCamera(
  camera: THREE.PerspectiveCamera,
  ship: THREE.Vector3,
  heading: number,
  wide: number,
) {
  camera.position.copy(LUNAR_OBSERVER);
  const distance = camera.position.distanceTo(ship);
  axis.subVectors(ship,camera.position).normalize();
  pan.set(ship.x+Math.sin(heading)*2,ship.y-wide*28,ship.z+Math.cos(heading)*2);
  let frameHeight=25;
  // A long lens alone can crop the destination out of an approach. Compose the near
  // planet and the carrier together on the plane through the ship, from the same tripod.
  for(const body of EXPEDITION_SPACE_BODIES) {
    if(body.id==='earth'||body.id==='moon')continue;
    landmark.set(body.x,body.y,body.z);
    const dx=body.x-ship.x,dz=body.z-ship.z;
    const forward=(dx*Math.sin(heading)+dz*Math.cos(heading))/Math.max(.01,Math.hypot(dx,dz));
    const weight=(1-wide)*(1-ease(ship.distanceTo(landmark)-body.radius,55,150))*ease(forward,-.2,.55);
    if(weight<.001)continue;
    landmark.sub(camera.position);
    const depth=landmark.dot(axis);
    if(depth<1)continue;
    framing.copy(landmark).multiplyScalar(distance/depth).add(camera.position).sub(ship);
    const span=Math.min(63,framing.length());
    framing.clampLength(0,52);pan.addScaledVector(framing,.37*weight);
    frameHeight=Math.max(frameHeight,25+weight*(span*.90+Math.min(15,body.radius*distance/depth*.67)));
  }
  camera.lookAt(pan);
  const height = (frameHeight + wide * 147) / Math.min(1, camera.aspect);
  const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan2(height / 2, distance)), 1.8, 72);
  if (Math.abs(camera.fov - fov) > 0.008) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

// If a pilot flies behind a world, the lunar observer stays put. A transponder marks the ship
// until it is in direct sight again.
const sight = new THREE.Vector3(),
  near = new THREE.Vector3();
export function occulted(ship: THREE.Vector3) {
  sight.subVectors(ship, LUNAR_OBSERVER);
  const length = sight.length();
  sight.multiplyScalar(1 / Math.max(0.001, length));
  return EXPEDITION_SPACE_BODIES.some((body) => {
    near.set(body.x, body.y, body.z).sub(LUNAR_OBSERVER);
    const along = near.dot(sight);
    return along > 0 && along < length && near.addScaledVector(sight, -along).lengthSq() < body.radius ** 2;
  });
}

const noise = `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.17,0.11,0.13));
    p *= 17.0;
    return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
  }
  float noise(vec3 p) {
    vec3 i=floor(p), f=fract(p);
    f=f*f*(3.0-2.0*f);
    return mix(
      mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),
      f.z);
  }
`;

const skyMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: { blend: { value: 0 } },
    vertexShader: `
    varying vec3 skyRay;
    void main() {
      skyRay=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      gl_Position.z=gl_Position.w*0.999999;
    }
  `,
    fragmentShader: `
    uniform float blend;
    varying vec3 skyRay;
    ${noise}
    void main() {
      vec3 ray=normalize(skyRay);
      float air=exp(-abs(ray.y+0.12)*6.8);
      vec3 highAir=mix(vec3(0.009,0.042,0.095),vec3(0.17,0.34,0.52),air);
      vec3 galacticAxis=normalize(vec3(0.32,0.83,0.44));
      float belt=dot(ray,galacticAxis);
      float cloud=noise(ray*5.7)*0.61+noise(ray*17.5)*0.29+noise(ray*45.0)*0.10;
      float dust=exp(-abs(belt+(cloud-0.48)*0.31)*6.2)*smoothstep(0.20,0.82,cloud);
      float brightLane=smoothstep(0.43,0.79,cloud)*exp(-abs(belt+(cloud-0.52)*0.45)*13.0);
      vec3 nebula=mix(vec3(0.021,0.038,0.075),vec3(0.021,0.117,0.112),smoothstep(-0.9,0.55,ray.x));
      vec3 galaxy=vec3(0.0022,0.0041,0.0087)+dust*nebula+brightLane*vec3(0.033,0.125,0.104);
      vec3 color=mix(highAir,galaxy,smoothstep(0.19,1.0,blend));
      gl_FragColor=vec4(color,smoothstep(0.0,0.48,blend));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
  });

const bodyColors = [
  '#a69c8f',
  '#dfbd8a',
  '#356eae',
  '#c47851',
  '#cdab88',
  '#d0b893',
  '#98c6c6',
  '#5075ad',
  '#ffb554',
  '#080810',
  '#aba99e',
];
const sun = EXPEDITION_SPACE_BODIES.find((body) => body.id === 'sun')!;
function planetSurface(index: number) {
  const body = EXPEDITION_SPACE_BODIES[index];
  return new THREE.ShaderMaterial({
    uniforms: {
      base: { value: new THREE.Color(bodyColors[index]) },
      day: { value: null },
      hasMap: { value: 0 },
      night: { value: null },
      hasNight: { value: 0 },
      phase: { value: index * 17.9 },
      kind: {
        value: body.id === 'sun' ? 3 : body.id === 'earth' ? 2 : body.id === 'moon' || index < 4 ? 0 : 1,
      },
      sunDirection: { value: point(sun.x - body.x, sun.y - body.y, sun.z - body.z).normalize() },
    },
    vertexShader: [
      'varying vec2 st; varying vec3 localN,worldN,worldP;',
      'void main(){st=uv;localN=normal;worldN=normalize(mat3(modelMatrix)*normal);',
      'vec4 w=modelMatrix*vec4(position,1.0);worldP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D day,night;uniform float hasMap,hasNight,phase;uniform int kind;uniform vec3 sunDirection,base;',
      'varying vec2 st; varying vec3 localN,worldN,worldP;',
      noise,
      'void main(){vec3 p=normalize(localN), n=normalize(worldN), eye=normalize(cameraPosition-worldP);',
      'float v=noise(p*8.+phase)*.62+noise(p*24.+phase)*.28+noise(p*66.)*.1;',
      'float ndl=dot(n,sunDirection),rim=pow(1.-max(dot(n,eye),0.),3.4);',
      'vec3 albedo=base*(.58+.75*v);',
      'if(kind==1)albedo*=.92+.16*sin(42.*p.y+v*4.);',
      'if(kind==2)albedo=mix(vec3(.025,.09,.2),vec3(.14,.23,.11),smoothstep(.53,.58,v));',
      'if(hasMap>.5)albedo=texture2D(day,st).rgb;',
      'float sunlight=smoothstep(-.14,.66,ndl); vec3 c=albedo*(vec3(.14,.17,.24)+vec3(1.28,1.20,1.07)*sunlight);',
      'if(kind==2){c+=vec3(.08,.28,.62)*rim*(.20+.8*smoothstep(-.22,.58,ndl));',
      'if(hasNight>.5)c+=texture2D(night,st).rgb*(1.-smoothstep(-.28,.13,ndl))*.98;}',
      'if(kind==1)c+=albedo*.20*rim;',
      'if(kind==3)c=base*vec3(3.8,2.0,.9)*(.66+v);gl_FragColor=vec4(c,1.);',
      '#include <tonemapping_fragment>',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
}

function earthShell(radius: number, clouds: boolean) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 40),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: clouds ? THREE.FrontSide : THREE.BackSide,
      blending: clouds ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        map: { value: null },
        ready: { value: 0 },
        lightDir: { value: point(0.08, 0.02, -1).normalize() },
      },
      vertexShader: [
        'varying vec3 n,w; varying vec2 st; void main(){st=uv;n=normalize(mat3(modelMatrix)*normal);',
        'vec4 v=modelMatrix*vec4(position,1.);w=v.xyz;gl_Position=projectionMatrix*viewMatrix*v;}',
      ].join('\n'),
      fragmentShader: [
        'varying vec3 n,w;varying vec2 st;uniform sampler2D map;uniform float ready;uniform vec3 lightDir;',
        'void main(){vec3 norm=normalize(n);float day=smoothstep(-.25,.86,dot(norm,lightDir));',
        clouds
          ? 'float cover=ready>.5?texture2D(map,st).r:0.;gl_FragColor=vec4(mix(vec3(.16,.21,.29),vec3(.96,.99,1.),day),smoothstep(.03,.91,cover)*.82);'
          : 'float limb=pow(clamp(1.+dot(norm,normalize(cameraPosition-w)),0.,1.),15.);gl_FragColor=vec4(vec3(.09,.40,.98),limb*(.2+day*.45));',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>',
        '}',
      ].join('\n'),
    }),
  );
}

function rings(outer: number, inner: number, color: string, falloff: number) {
  const geometry = new THREE.RingGeometry(inner, outer, 128);
  const positions = geometry.attributes.position;
  const radii = new Float32Array(positions.count);
  for (let i = 0; i < positions.count; i++)
    radii[i] = (Math.hypot(positions.getX(i), positions.getY(i)) - inner) / (outer - inner);
  geometry.setAttribute('radii', new THREE.BufferAttribute(radii, 1));
  return new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      uniforms: { tint: { value: new THREE.Color(color) }, falloff: { value: falloff } },
      vertexShader: `
      attribute float radii;
      varying float radial;
      void main() {
        radial=radii;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }
    `,
      fragmentShader: `
      uniform vec3 tint;
      uniform float falloff;
      varying float radial;
      void main() {
        float stripes=0.59+0.19*sin(radial*142.0)+0.14*cos(radial*69.0)+0.09*sin(radial*31.0);
        float gap=smoothstep(0.015,0.030,abs(radial-0.67));
        float envelope=smoothstep(0.0,0.08,radial)*(1.0-smoothstep(0.78,1.0,radial));
        gl_FragColor=vec4(tint*(0.38+stripes)*falloff,stripes*envelope*gap*0.86);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    }),
  );
}

function starField() {
  const positions = new Float32Array(2200 * 3);
  const colors = new Float32Array(positions.length);
  for (let i = 0; i < positions.length / 3; i++) {
    const key = i * 13;
    const height = seed(key + 0.4) * 2 - 1;
    const angle = seed(key + 8) * TAU;
    const radius = 6100 + seed(key + 3) * 400;
    const width = Math.sqrt(1 - height ** 2) * radius;
    positions.set([Math.cos(angle) * width, height * radius, Math.sin(angle) * width], i * 3);
    const value = 0.29 + seed(key + 6) ** 3 * 0.71;
    colors.set([value * (0.8 + seed(key + 1) * 0.2), value * 0.93, value], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      vertexColors: true,
      size: 1.35,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
}

function asteroidBelt() {
  const stone = new THREE.IcosahedronGeometry(1, 3);
  const pos = stone.attributes.position;
  const color: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const rough =
      0.5 * Math.sin(8 * x + 5 * z) * Math.cos(7 * y) +
      0.26 * Math.cos(15 * z + 3 * x) +
      0.14 * Math.sin(29 * y - 7 * x);
    const radius = 0.93 + rough * 0.23;
    pos.setXYZ(i, x * radius, y * radius, z * radius);
    const c = 0.45 + 0.25 * rough;
    color.push(c, c * 0.89, c * 0.78);
  }
  stone.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  stone.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(
    stone,
    new THREE.MeshStandardMaterial({ color: '#6d625c', vertexColors: true, roughness: 0.97, fog: false }),
    161,
  );
  const pose = new THREE.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const angle = -2.82 + seed(i * 30 + 0.3) * 3.0;
    const radius = 1180 + seed(i * 39 + 2) * 160;
    const size = 0.55 + seed(i * 13 + 0.7) ** 3 * 6.7;
    pose.position.set(Math.cos(angle) * radius, (seed(i * 15) - 0.5) * 190 - 17, Math.sin(angle) * radius);
    pose.scale.set(size * 0.9, size * 0.63, size * (0.66 + seed(i) * 0.56));
    pose.rotation.set(i * 2, i * 0.93, i * 1.1);
    pose.updateMatrix();
    rocks.setMatrixAt(i, pose.matrix);
  }
  return rocks;
}

export class OrbitalEnvironment {
  private readonly backdrop = new THREE.Mesh(new THREE.SphereGeometry(180, 20, 12), skyMaterial());
  private readonly stars = starField();
  private readonly bodies = new THREE.Group();
  private readonly planets: THREE.Mesh[] = [];
  private loaded = false;
  private cloudLayer?: ReturnType<typeof earthShell>;

  constructor() {
    this.backdrop.renderOrder = -20;
    this.backdrop.frustumCulled = false;
    this.stars.renderOrder = -19;
    this.stars.frustumCulled = false;
    this.bodies.add(asteroidBelt());
    EXPEDITION_SPACE_BODIES.forEach(({ id, x, y, z, radius, name }, index) => {
      const surface =
        id === 'black-hole'
          ? new THREE.MeshBasicMaterial({ color: '#010105', fog: false })
          : planetSurface(index);
      const planet = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), surface);
      planet.name = name;
      planet.position.set(x, y, z);
      this.planets.push(planet);
      this.bodies.add(planet);
      if (id === 'earth') {
        this.cloudLayer = earthShell(radius * 1.009, true);
        const air = earthShell(radius * 1.043, false);
        this.cloudLayer.position.copy(planet.position);
        air.position.copy(planet.position);
        this.bodies.add(this.cloudLayer, air);
      }
      if (id === 'saturn' || id === 'black-hole') {
        const saturn = id === 'saturn';
        const ring = rings(
          radius * (saturn ? 2.27 : 2.44),
          radius * (saturn ? 1.27 : 1.02),
          saturn ? '#d4b297' : '#fca776',
          saturn ? 0.92 : 1.9,
        );
        ring.position.copy(planet.position);
        ring.rotation.set(saturn ? 1.16 : 1.02, saturn ? 0.13 : 0.28, 0.15);
        this.bodies.add(ring);
      }
    });
  }

  show(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    time: number,
    blend: number,
    district?: THREE.Vector3,
  ): void {
    if (!this.loaded) {
      this.loaded = true;
      const loader = new THREE.TextureLoader();
      const read = (
        name: string,
        material: THREE.ShaderMaterial,
        sampler: string,
        ready: string,
        color: boolean,
      ) => {
        loader.load(
          '/expedition/solar/' + name + '.webp',
          (texture) => {
            texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            texture.wrapS = THREE.RepeatWrapping;
            material.uniforms[sampler].value = texture;
            material.uniforms[ready].value = 1;
          },
          undefined,
          () => {
            /* The procedural surface remains visible if a map is unavailable. */
          },
        );
      };
      EXPEDITION_SPACE_BODIES.forEach((body, i) => {
        if (body.id === 'sun' || body.id === 'black-hole') return;
        const material = this.planets[i].material as THREE.ShaderMaterial;
        read(body.id, material, 'day', 'hasMap', true);
        if (body.id === 'earth') read('earth-night', material, 'night', 'hasNight', true);
      });
      if (this.cloudLayer) read('clouds', this.cloudLayer.material, 'map', 'ready', false);
    }
    if (this.backdrop.parent !== scene) scene.add(this.backdrop, this.stars, this.bodies);
    this.backdrop.visible = blend > 0;
    this.stars.visible = blend > 0.22;
    this.bodies.visible = blend === 1 || district !== undefined;
    this.backdrop.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.backdrop.material.uniforms.blend.value = blend;
    this.stars.material.opacity = ease(blend, 0.22, 1) * 0.92;
    const scale = district ? 5.8 : 1;
    this.bodies.scale.setScalar(scale);
    this.bodies.position.set(0, 0, 0);
    if (district) this.bodies.position.addScaledVector(district, -scale);
    this.planets.forEach((planet, index) => {
      planet.rotation.y = (0.85 + time * (0.0025 + index * 0.0006)) % TAU;
    });
    if (this.cloudLayer) this.cloudLayer.rotation.y = (0.9 + time * 0.0044) % TAU;
  }

  hide(): void {
    this.backdrop.visible = this.stars.visible = this.bodies.visible = false;
  }
}

export class AscentAir {
  private readonly clouds: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(town: THREE.Scene) {
    this.clouds = new THREE.Mesh(
      new THREE.PlaneGeometry(4200, 4200).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { seconds: { value: 0 }, density: { value: 0 } },
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        forceSinglePass: true,
        vertexShader: `
        varying vec2 location;
        void main() {
          location=position.xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }
      `,
        fragmentShader: `
        uniform float density, seconds;
        varying vec2 location;
        ${noise}
        void main(){
          vec3 p=vec3(location*0.006+vec2(seconds*0.055,seconds*0.022),2.0);
          float mass=noise(p)*0.64+noise(p*2.02)*0.24+noise(p*4.79)*0.12;
          float alpha=smoothstep(0.38,0.74,mass)*density*(1.0-smoothstep(850.0,2010.0,length(location)));
          gl_FragColor=vec4(mix(vec3(0.27,0.39,0.53),vec3(0.81,0.85,0.89),smoothstep(0.38,0.79,mass)),alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      }),
    );
    this.clouds.renderOrder = -15;

    const positions: number[] = [];
    const end: number[] = [];
    for (let i = 0; i < 310; i++) {
      const angle = seed(i * 83 + 0.3) * TAU;
      const r = 152 + seed(i * 61 + 0.9) * 475;
      const xyz = [Math.cos(angle) * r, seed(i * 16 + 0.2), Math.sin(angle) * r];
      positions.push(...xyz, ...xyz);
      end.push(0, 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('tip', new THREE.Float32BufferAttribute(end, 1));
    this.streaks = new THREE.LineSegments(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { motion: { value: 0 }, intensity: { value: 0 } },
        vertexShader: `
        uniform float motion, intensity;
        attribute float tip;
        varying float brightness;
        void main(){
          float falling=fract(position.y-motion);
          float height=falling*810.0-570.0;
          float lengthOfLine=mix(11.0,61.0,position.y)*(0.3+intensity);
          vec3 p=vec3(position.x+sin(height*0.009)*7.5,height+tip*lengthOfLine,position.z+tip*3.5);
          brightness=tip*intensity*smoothstep(0.0,0.16,falling)*(1.0-smoothstep(0.77,1.0,falling));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
        }
      `,
        fragmentShader: `
        varying float brightness;
        void main(){
          gl_FragColor=vec4(0.48,0.75,0.95,brightness*0.77);
          #include <colorspace_fragment>
        }
      `,
      }),
    );
    this.streaks.frustumCulled = false;
    town.add(this.clouds, this.streaks);
    this.hide();
  }

  stage(time: number, progress: number, height: number, wind: number, returning = false): void {
    this.clouds.visible = height > 0.001 && height < 0.98;
    this.clouds.position.y = -28 - height * 790;
    this.clouds.material.uniforms.seconds.value = time;
    this.clouds.material.uniforms.density.value =
      ease(height, 0, 0.11) * (1 - ease(height, 0.46, 0.98)) * 0.89;
    this.streaks.visible = wind > 0.001;
    this.streaks.material.uniforms.motion.value = progress * (returning ? -5.6 : 7.2);
    this.streaks.material.uniforms.intensity.value = wind;
  }

  hide(): void {
    this.clouds.visible = this.streaks.visible = false;
  }
}
