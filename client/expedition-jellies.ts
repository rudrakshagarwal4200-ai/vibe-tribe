import * as THREE from 'three';
import { expeditionSeafloor } from '../shared/expedition.ts';

const tau = Math.PI * 2;
export function driftingJellies(clock: { value: number }) {
  const v: number[] = [],
    indices: number[] = [],
    tissue: number[] = [];
  // One continuous bell, radial canals and hanging oral arms. The same pulse drives the
  // contraction of the margin and the upward impulse of the drifting body.
  const rings = 13,
    sectors = 36;
  for (let r = 0; r <= rings; r++)
    for (let j = 0; j <= sectors; j++) {
      const a = (j * tau) / sectors,
        t = r / rings,
        h = t * Math.PI * 0.55;
      const radius = Math.sin(h) * (0.98 + 0.026 * Math.sin(12 * a) * t * t);
      v.push(
        radius * Math.cos(a),
        0.48 * Math.cos(h) - 0.048 * Math.cos(12 * a) * t ** 4,
        radius * Math.sin(a),
      );
      tissue.push(0);
      if (r && j) {
        const i = r * (sectors + 1) + j;
        indices.push(i - 1, i, i - sectors - 1, i - 1, i - sectors - 1, i - sectors - 2);
      }
    }
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18,
      r = j % 3 === 0 ? 0.29 : 0.91,
      length = j % 3 === 0 ? 1.73 : 0.95 + 0.45 * Math.sin(j * 3.31),
      first = v.length / 3;
    for (let n = 0; n <= 10; n++)
      for (const s of [-1, 1]) {
        const t = n / 10,
          w = (j % 3 === 0 ? 0.084 : 0.014) * (1 - 0.83 * t);
        v.push(
          r * Math.cos(a) - s * w * Math.sin(a) + 0.11 * t * Math.sin(t * 7 + a),
          -0.035 - t * length,
          r * Math.sin(a) + s * w * Math.cos(a) + 0.08 * t * Math.cos(t * 9 + a),
        );
        tissue.push(j % 3 === 0 ? 0.65 : 1);
      }
    for (let n = 0; n < 10; n++) {
      const i = first + n * 2;
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('tissue', new THREE.Float32BufferAttribute(tissue, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    uniforms: { t: clock },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: [
      'attribute float tissue;uniform float t;varying vec3 local,norm,world;varying float strand;',
      'void main(){local=position;strand=tissue;float k=instanceMatrix[3].x*.57;float beat=t*(1.04+.28*fract(k))+k;',
      'float pulse=pow(.5+.5*sin(beat),3.);vec3 p=position;p.xz*=1.-.18*pulse;p.y+=.12*pulse;',
      'if(tissue>.1)p.xz+=max(0.,-p.y)*vec2(.14*sin(t*1.3+p.y*2.1+k),.13*cos(t*.96+p.y*2.8+k));',
      'vec4 w=instanceMatrix*vec4(p,1.);w.xyz+=vec3(.88*sin(t*.13+k),.4*sin(beat-.8)+.50*sin(t*.25+k),.6*cos(t*.16+k));',
      'world=w.xyz;norm=normalize(mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
    ].join('\n'),
    fragmentShader: [
      'varying vec3 local,norm,world;varying float strand;void main(){',
      'float d=distance(cameraPosition,world);float rim=pow(1.-abs(dot(normalize(norm),normalize(cameraPosition-world))),2.2);',
      'float r=length(local.xz),a=atan(local.z,local.x);float canal=pow(max(0.,cos(a*16.+r*2.)),17.)*smoothstep(.29,.86,r);',
      'float clover=pow(1.-smoothstep(.018,.080,abs(r-(.29+.11*cos(a*4.)))),2.);',
      'vec3 c=mix(vec3(.42,.65,.72),vec3(.89,.72,.67),clover*.75+strand*.2);',
      'float opacity=strand>.1?.23:.09+rim*.50+canal*.15+clover*.37;',
      'gl_FragColor=vec4(c,opacity*(1.-smoothstep(48.,135.,d)));',
      '#include <tonemapping_fragment>',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
  const group = new THREE.InstancedMesh(g, m, 32),
    pose = new THREE.Object3D();
  for (let i = 0; i < group.count; i++) {
    const a = i * 2.39996,
      dist = i < 4 ? 15 + i * 5 : 70 + ((i * 79) % 338);
    const x = Math.cos(a) * dist,
      z = (i < 4 ? 28 : 0) + Math.sin(a) * dist;
    const bed = expeditionSeafloor(x, z);
    pose.position.set(x, i < 4 ? -12 - i * 1.4 : Math.max(bed + 6, bed * (0.39 + (i % 4) * 0.12)), z);
    pose.rotation.set(0.1 * Math.cos(a), a, 0.19 * Math.sin(a));
    pose.scale.setScalar(0.39 + ((i * 0.71) % 1) * 0.64);
    pose.updateMatrix();
    group.setMatrixAt(i, pose.matrix);
  }
  group.name = 'Moon jelly drift';
  return group;
}
