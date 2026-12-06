import * as THREE from 'three';
import { HOUSES, HOUSE_RING_RADIUS } from '../shared/map.ts';
import type { Door } from '../shared/types.ts';

export class HouseBeacons {
  private readonly rings: THREE.InstancedMesh;
  private readonly aura: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private readonly owners = new Map<string, string | null>();
  private readonly free = new THREE.Color('#84ffe0');
  private readonly occupied = new THREE.Color('#ffc383');

  constructor(scene: THREE.Scene) {
    this.rings = new THREE.InstancedMesh(
      new THREE.RingGeometry(HOUSE_RING_RADIUS - 0.09, HOUSE_RING_RADIUS, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false }),
      HOUSES.length,
    );
    this.aura = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(HOUSE_RING_RADIUS, HOUSE_RING_RADIUS, 1.6, 28, 1, true).translate(0, 0.8, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { time: { value: 0 } },
        vertexShader:
          'varying float vHeight; varying vec3 vTint; void main(){ vHeight=position.y/1.6; vTint=instanceColor; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }',
        fragmentShader:
          'uniform float time; varying float vHeight; varying vec3 vTint; void main(){ float pulse=.45+.55*pow(max(0.,sin((vHeight-time*.27)*18.0)),2.0); gl_FragColor=vec4(vTint, .24 * pulse * pow(1.0-vHeight, 1.7)); }',
      }),
      HOUSES.length,
    );
    const transform = new THREE.Matrix4();
    HOUSES.forEach(({ entrance }, i) => {
      transform.makeTranslation(entrance.x, entrance.y + 0.028, entrance.z);
      this.rings.setMatrixAt(i, transform);
      this.aura.setMatrixAt(i, transform);
      this.rings.setColorAt(i, this.free);
      this.aura.setColorAt(i, this.free);
    });
    scene.add(this.rings, this.aura);
  }

  updateDoors(doors: Door[]): void {
    HOUSES.forEach(({ id }, i) => {
      const owner = doors.find((door) => door.id === id)?.owner ?? null;
      if (this.owners.get(id) === owner) return;
      this.owners.set(id, owner);
      const color = owner ? this.occupied : this.free;
      this.rings.setColorAt(i, color);
      this.aura.setColorAt(i, color);
      this.rings.instanceColor!.needsUpdate = true;
      this.aura.instanceColor!.needsUpdate = true;
    });
  }

  animate(time: number): void {
    this.aura.material.uniforms.time.value = time;
  }
}
