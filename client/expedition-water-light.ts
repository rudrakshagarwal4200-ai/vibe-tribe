import * as THREE from 'three';

type Clock = { value: number };
// Apply water to the lit radiance, before tone mapping. Red is absorbed first; the close
// foreground retains contrast while distant silhouettes tend toward the local water colour.
export function immerse(scene: THREE.Scene, clock: Clock, scatter: THREE.Color) {
  const seen = new Set<THREE.Material>();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) || seen.has(m))
        continue;
      seen.add(m);
      const key = m.customProgramCacheKey(),
        compile = m.onBeforeCompile.bind(m);
      m.customProgramCacheKey = () => key + '/clear-water-2';
      m.onBeforeCompile = (shader, renderer) => {
        compile(shader, renderer);
        shader.uniforms.uTide = clock;
        shader.uniforms.uScatter = { value: scatter };
        shader.vertexShader =
          'varying vec3 waterPoint;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            [
              '#include <project_vertex>',
              'vec4 wp=vec4(transformed,1.);',
              '#ifdef USE_BATCHING',
              'wp=batchingMatrix*wp;',
              '#endif',
              '#ifdef USE_INSTANCING',
              'wp=instanceMatrix*wp;',
              '#endif',
              'waterPoint=(modelMatrix*wp).xyz;',
            ].join('\n'),
          );
        shader.fragmentShader =
          'uniform float uTide; uniform vec3 uScatter; varying vec3 waterPoint;\n' +
          shader.fragmentShader
            .replace('#include <fog_fragment>', '')
            .replace(
              '#include <tonemapping_fragment>',
              [
                'float path=distance(cameraPosition,waterPoint);float depth=max(0.,-waterPoint.y);',
                'vec2 tile=waterPoint.xz+vec2(.26,-.18)*waterPoint.y;',
                'tile+=vec2(sin(tile.y*.18+uTide*.54),cos(tile.x*.23-uTide*.42))*.92;',
                'vec3 waves=sin(vec3(dot(tile,vec2(.91,.30)),dot(tile,vec2(-.39,.83)),dot(tile,vec2(.62,-.73)))+uTide*vec3(.67,-.56,.46));',
                'float line=min(abs(waves.x+waves.y*.68),abs(waves.y+waves.z*.70));',
                'float aa=max(.03,fwidth(line));float net=1.-smoothstep(.021,.11+aa,line);',
                'float fill=exp(-depth*.026)*(1.-smoothstep(40.,120.,path));',
                'gl_FragColor.rgb*=1.+vec3(.44,.55,.39)*net*fill;',
                'float submerged=smoothstep(-1.,2.,-cameraPosition.y);',
                'vec3 transmit=exp(-path*mix(.25,1.,submerged)*vec3(.017,.0072,.0054));',
                'gl_FragColor.rgb=gl_FragColor.rgb*transmit+uScatter*(1.-transmit);',
                '#include <tonemapping_fragment>',
              ].join('\n'),
            );
      };
    }
  });
}

export class PropWash {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly count = 192;
  private readonly born = new Float32Array(this.count).fill(-10000);
  private readonly positions = new Float32Array(this.count * 3);
  private readonly motion = new Float32Array(this.count * 3);
  private readonly rand = new Float32Array(this.count);
  private readonly nozzle = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private cursor = 0;
  private emitted = 0;
  constructor(clock: Clock) {
    const g = new THREE.BufferGeometry();
    for (let i = 0; i < this.count; i++) this.rand[i] = (i * 0.61803398875 + 0.3) % 1;
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute(
      'launchVelocity',
      new THREE.BufferAttribute(this.motion, 3).setUsage(THREE.DynamicDrawUsage),
    );
    g.setAttribute('birth', new THREE.BufferAttribute(this.born, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('variety', new THREE.BufferAttribute(this.rand, 1));
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: clock },
        vertexShader: [
          'uniform float t;attribute float birth,variety;attribute vec3 launchVelocity;varying float alpha;',
          'void main(){float age=t-birth;float life=2.3+variety*1.25;vec3 p=position+launchVelocity*(1.-exp(-max(0.,age)*1.4));',
          'p.y+=max(0.,age)*(.43+variety*.83);p.x+=.11*sin(age*5.+variety*41.)*min(age,1.);',
          'vec4 v=modelViewMatrix*vec4(p,1.);alpha=(1.-smoothstep(.55,1.,age/life))*.55*step(0.,age)*smoothstep(.15,1.1,-p.y);',
          'gl_PointSize=clamp((38.+58.*variety)/max(1.,-v.z),1.,13.);gl_Position=alpha>.001?projectionMatrix*v:vec4(2.,2.,2.,1.);}',
        ].join('\n'),
        fragmentShader: [
          'varying float alpha;void main(){vec2 p=gl_PointCoord-.5;float r=length(p);if(r>.49)discard;',
          'float rim=smoothstep(.28,.44,r)*(1.-smoothstep(.43,.49,r));float lamp=1.-smoothstep(.0,.12,length(p-vec2(-.16,-.19)));',
          'gl_FragColor=vec4(.57,.89,.94,alpha*(rim*.72+lamp));',
          '#include <colorspace_fragment>',
          '}',
        ].join('\n'),
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }
  update(time: number, dt: number, sub: THREE.Group, speed: number, ballast: number) {
    const rpm = Math.min(1, Math.abs(speed) / 16);
    this.emitted += dt * (rpm * 56 + ballast * 32);
    if (this.emitted < 1) return;
    sub.updateWorldMatrix(true, false);
    this.direction.set(0, 0, Math.sign(speed)).applyQuaternion(sub.quaternion);
    while (this.emitted >= 1) {
      this.emitted--;
      const i = this.cursor,
        side = i % 2 === 0 ? -1 : 1,
        k = this.rand[i],
        angle = i * 2.39996;
      if (ballast > 0.01 && rpm < 0.05)
        this.nozzle.set(side * 1.3 + Math.cos(angle) * 0.19, 1.52, 0.42 + Math.sin(angle) * 0.5);
      else this.nozzle.set(side * 3.01 + Math.cos(angle) * 0.42, -0.25 + Math.sin(angle) * 0.42, 5.44);
      this.nozzle.applyMatrix4(sub.matrixWorld);
      this.nozzle.toArray(this.positions, i * 3);
      this.motion[i * 3] = this.direction.x * (1.5 + rpm * 4.6) + Math.cos(angle) * (0.35 + k);
      this.motion[i * 3 + 1] = this.direction.y * 2 + 0.15 + k * 0.5;
      this.motion[i * 3 + 2] = this.direction.z * (1.5 + rpm * 4.6) + Math.sin(angle) * (0.35 + k);
      this.born[i] = time;
      this.cursor = (i + 1) % this.count;
    }
    for (const key of ['position', 'birth', 'launchVelocity'])
      this.points.geometry.attributes[key].needsUpdate = true;
  }
}
