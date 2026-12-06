import * as THREE from 'three';
import { EXPEDITION_SPACE_BODIES } from '../shared/expedition.ts';

const TAU = Math.PI * 2;
const ease = (value: number, from: number, to: number) => THREE.MathUtils.smoothstep(value, from, to);
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const seed = (n: number) => THREE.MathUtils.euclideanModulo(Math.sin(n * 78.233 + 7.13) * 43758.5453, 1);

export function spaceLaunchProfile(progress: number) {
  const ascent = ease(progress, 0.36, 0.64);
  return {
    shield: ease(progress, 0.055, 0.22),
    boosters: ease(progress, 0.23, 0.36) * (1 - 0.55 * ease(progress, 0.61, 0.76)),
    ascent,
    wind: ease(progress, 0.36, 0.48) * (1 - ease(progress, 0.61, 0.665)),
    orbit: ease(progress, 0.51, 0.66),
    flyby: THREE.MathUtils.clamp((progress - 0.64) / 0.31, 0, 1),
    handoff: ease(progress, 0.95, 1),
  };
}

const districtPath = new THREE.CatmullRomCurve3([
  point(72, 119, 320),
  point(88, 58, 196),
  point(72, 69, 32),
  point(-103, 70, -133),
  point(-155, 65, -257),
  point(-252, 50, -409),
  point(-266, 46, -552),
  point(-147, 83, -599),
  point(81, 113, -464),
  point(275, 94, -394),
  point(378, 90, -345),
  point(333, 88, -181),
  point(181, 78, -40),
  point(0, 72, 0),
]);

export function orbitCamera(
  progress: number,
  location: THREE.Vector3,
  eye: THREE.Vector3,
  focus: THREE.Vector3,
): void {
  districtPath.getPointAt(progress, location);
  const direction = districtPath.getTangentAt(progress);
  direction.y = 0;
  direction.normalize();
  eye.set(-direction.x * 505 - direction.z * 218, 124, -direction.z * 505 + direction.x * 218);
  focus.set(direction.x * 54, -7, direction.z * 54);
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
  '#9a8c83',
  '#ddae78',
  '#2960ac',
  '#bd6237',
  '#ca9f7e',
  '#e9c897',
  '#7fbbc0',
  '#456db0',
  '#ffa94c',
];
const sun = EXPEDITION_SPACE_BODIES.find(({ id }) => id === 'sun')!;

function planetSurface(index: number): THREE.ShaderMaterial {
  const body = EXPEDITION_SPACE_BODIES[index];
  return new THREE.ShaderMaterial({
    uniforms: {
      base: { value: new THREE.Color(bodyColors[index]) },
      sunDirection: { value: point(sun.x - body.x, sun.y - body.y, sun.z - body.z).normalize() },
      kind: { value: index === 8 ? 3 : index === 2 ? 2 : index >= 4 ? 1 : 0 },
      phase: { value: index * 17.9 },
    },
    vertexShader: `
      varying vec3 sphere, worldNormal, worldPosition;
      void main() {
        sphere=normalize(position);
        worldNormal=normalize(mat3(modelMatrix)*normal);
        vec4 world=modelMatrix*vec4(position,1.0);
        worldPosition=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader: `
      uniform vec3 base, sunDirection;
      uniform int kind;
      uniform float phase;
      varying vec3 sphere, worldNormal, worldPosition;
      ${noise}
      void main() {
        vec3 n=normalize(sphere), worldN=normalize(worldNormal);
        vec3 p=n*5.0+phase;
        float land=noise(p)*0.60+noise(p*2.07)*0.26+noise(p*4.15)*0.14;
        float detail=noise(p*22.7);
        vec3 surface=base*(0.57+land*0.57+detail*0.18);
        if (kind==2) {
          float continents=smoothstep(0.54,0.59,land+noise(n*2.4)*0.14);
          float coast=smoothstep(0.50,0.55,land);
          vec3 ocean=mix(base*0.40,base*1.8,coast);
          vec3 ground=mix(vec3(0.085,0.17,0.08),vec3(0.47,0.31,0.13),smoothstep(0.58,0.84,land));
          surface=mix(ocean,ground,continents);
          float clouds=smoothstep(0.53,0.80,noise(p*vec3(2.3,4.9,2.3))+detail*0.18);
          float ice=smoothstep(0.89,0.99,abs(n.y)+land*0.061);
          surface=mix(surface,vec3(0.65,0.78,0.87),max(ice,clouds*0.68));
        } else if (kind==1) {
          float bands=sin(n.y*46.0+land*4.7+sin(n.y*11.0)*1.3);
          float streaks=noise(vec3(n.x*4.0,n.y*65.0,n.z*4.0)+phase);
          surface=base*(0.51+0.26*bands+0.43*streaks+land*0.22);
          if (phase<80.0) {
            float storm=1.0-smoothstep(0.08,0.18,length((n-vec3(0.59,-0.27,0.76))*vec3(1.0,1.8,1.0)));
            surface=mix(surface,base*vec3(1.13,0.48,0.32),storm*0.75);
          }
        } else if (kind==3) {
          surface=base*vec3(2.8,1.5,0.68)*(0.62+land*0.95+detail*0.16);
        }
        float light=dot(worldN,sunDirection);
        float darkSide=smoothstep(-0.33,0.83,light);
        float rim=pow(1.0-max(0.0,dot(worldN,normalize(cameraPosition-worldPosition))),4.1);
        vec3 atmosphere=kind==2 ? vec3(0.065,0.29,0.80) : base*0.56;
        vec3 color=surface*(0.12+darkSide*1.55)+rim*atmosphere*smoothstep(-0.33,0.62,light);
        if (kind==3) color=surface+base*0.32*rim;
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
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
  const rocks = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: '#696377', flatShading: true, roughness: 0.9, fog: false }),
    161,
  );
  const pose = new THREE.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const angle = -2.82 + seed(i * 30 + 0.3) * 3.0;
    const radius = 1180 + seed(i * 39 + 2) * 160;
    const size = 0.85 + seed(i * 13 + 0.7) ** 3 * 24;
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
      planet.rotation.y = (time * (0.012 + index * 0.002)) % TAU;
    });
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
