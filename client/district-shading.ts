import * as THREE from 'three';

// Calculate the sky's noise lattice once. The GPU interpolates three samples
// for a detailed pixel instead of repeatedly evaluating trig at 24 corners.
export function cloudLattice(): THREE.Data3DTexture {
  const width = 64;
  const values = new Uint8Array(width ** 3);
  let seed = 0x4a58cb;
  for (let i = 0; i < values.length; i++) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    values[i] = seed >>> 24;
  }
  const t = new THREE.Data3DTexture(values, width, width, width);
  t.format = THREE.RedFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapR = t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Adaptive material for matte static geometry. Lighting is evaluated at its
 * vertices; glass, moving actors, vehicle paint, signs and emitters keep their
 * regular materials. All finishes share the live district daylight uniforms. */
export class DistrictDiffuse {
  private readonly sky = { value: new THREE.Color() };
  private readonly ground = { value: new THREE.Color() };
  private readonly sun = { value: new THREE.Color() };
  private readonly direction = { value: new THREE.Vector3() };
  private readonly cache = new Map<THREE.Material, THREE.MeshBasicMaterial>();
  readonly surfaces: { mesh: THREE.Mesh; original: THREE.Material; adaptive: THREE.Material }[] = [];

  update(ambient: THREE.HemisphereLight, sun: THREE.DirectionalLight, direction: THREE.Vector3): void {
    this.sky.value.copy(ambient.color).multiplyScalar(ambient.intensity / Math.PI).addScalar(0.12);
    this.ground.value.copy(ambient.groundColor).multiplyScalar(ambient.intensity / Math.PI).addScalar(0.12);
    this.sun.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
    this.direction.value.copy(direction).normalize();
  }

  register(mesh: THREE.Mesh, m: THREE.Material): void {
    if (!(m instanceof THREE.MeshStandardMaterial) || m.roughness < 0.72 || m.metalness > 0.22 ||
        m.transparent || m.emissive.getHex() !== 0 || m.emissiveMap || !mesh.geometry.hasAttribute('normal')) return;
    let adaptive = this.cache.get(m);
    if (!adaptive) {
      adaptive = new THREE.MeshBasicMaterial({
        color: m.color, map: m.map, alphaTest: m.alphaTest, alphaMap: m.alphaMap, vertexColors: m.vertexColors,
        side: m.side, depthWrite: m.depthWrite, polygonOffset: m.polygonOffset,
        polygonOffsetUnits: m.polygonOffsetUnits, polygonOffsetFactor: m.polygonOffsetFactor,
      });
      adaptive.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { districtSky: this.sky, districtGround: this.ground, districtSun: this.sun, districtDir: this.direction });
        shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
          uniform vec3 districtSky, districtGround, districtSun, districtDir;
          varying vec3 vDistrictLight;`).replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 districtN = normalize(mat3(modelMatrix) * normal);
          vDistrictLight = mix(districtGround, districtSky, districtN.y * .5 + .5) +
            districtSun * max(dot(districtN, districtDir), 0.);`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
          '#include <common>\nvarying vec3 vDistrictLight;').replace('#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb *= vDistrictLight;');
      };
      adaptive.customProgramCacheKey = () => 'vibe-static-diffuse-v1';
      this.cache.set(m,adaptive);
    }
    this.surfaces.push({ mesh, original: m, adaptive });
  }
  setDetailed(detailed: boolean): void {
    for (const s of this.surfaces) s.mesh.material = detailed ? s.original : s.adaptive;
  }
}
