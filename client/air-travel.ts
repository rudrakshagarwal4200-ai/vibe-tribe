import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIRFIELDS } from '../shared/air-travel.ts';
import { WORLD_DECKS } from '../shared/sky-district.ts';
import './air-travel.css';

const at = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => geometry.translate(x, y, z);

function planeModel() {
  const body = mergeGeometries([
    at(new THREE.CapsuleGeometry(0.49, 4.05, 5, 10).rotateX(Math.PI / 2), 0, 0.95, 0),
    at(new THREE.CylinderGeometry(0.26, 0.29, 1.36, 8).rotateX(Math.PI / 2), -1.36, 0.8, 0.48),
    at(new THREE.CylinderGeometry(0.26, 0.29, 1.36, 8).rotateX(Math.PI / 2), 1.36, 0.8, 0.48),
  ]);
  const wings = mergeGeometries([
    at(new THREE.BoxGeometry(6.8, 0.13, 0.82).rotateY(-0.1), 0, 0.84, 0.12),
    at(new THREE.BoxGeometry(2.1, 0.12, 0.56), 0, 1.12, -1.83),
    at(new THREE.BoxGeometry(0.13, 0.93, 0.65), 0, 1.36, -1.78),
    at(new THREE.BoxGeometry(0.17, 0.66, 0.24), -0.81, 0.4, -0.04),
    at(new THREE.BoxGeometry(0.17, 0.66, 0.24), 0.81, 0.4, -0.04),
  ]);
  const glass = at(new THREE.SphereGeometry(0.39, 10, 5).scale(0.96, 0.46, 1.25), 0, 1.25, 1.32);
  const lamp = new THREE.SphereGeometry(0.15, 7, 5);
  const hull = new THREE.MeshStandardMaterial({ color: '#e9ded0', roughness: 0.49 });
  const trim = new THREE.MeshStandardMaterial({ color: '#23464a', roughness: 0.62 });
  const window = new THREE.MeshStandardMaterial({ color: '#13323d', roughness: 0.24 });
  const navigation = ['#ff4c50', '#65ffd2', '#fff1bd'].map((color) => new THREE.MeshBasicMaterial({ color }));
  return () => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(body, hull), new THREE.Mesh(wings, trim), new THREE.Mesh(glass, window));
    [
      [-3.35, 0.88, -0.19],
      [3.35, 0.88, 0.47],
      [0, 1.8, -1.82],
    ].forEach(([x, y, z], index) => {
      const light = new THREE.Mesh(lamp, navigation[index]);
      light.position.set(x, y, z);
      group.add(light);
    });
    return group;
  };
}

const initialAzimuth = THREE.MathUtils.degToRad(44);
const initialInclination = THREE.MathUtils.degToRad(60);
const framingCellSize = 40;
const arrowStep = 0.085;
const orbitKeys: Record<string, [number, number]> = {
  ArrowLeft: [arrowStep, 0],
  ArrowRight: [-arrowStep, 0],
  ArrowUp: [0, -arrowStep],
  ArrowDown: [0, arrowStep],
};

interface ElevatedIsland {
  name: string;
  x: number;
  y: number;
  z: number;
}

interface IslandLabel {
  location: THREE.Vector3;
  element: HTMLSpanElement;
  followNearEdge: boolean;
  width: number;
  height: number;
}

interface LabelBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export class AirTravel {
  private enabled = false;
  private readonly aerial = document.createElement('dialog');
  private readonly closeButton = document.createElement('button');
  private readonly overhead = new THREE.PerspectiveCamera(53, 1, 0.2, 1550);
  private readonly traffic: THREE.Group[];
  private readonly scenery = new THREE.Group();
  private readonly bounds = new THREE.Box3();
  private readonly target = new THREE.Vector3();
  private readonly corners: THREE.Vector3[] = [];
  private readonly orbit = new THREE.Spherical(1, initialInclination, initialAzimuth);
  private readonly point = new THREE.Vector3();
  private readonly labels: IslandLabel[];
  private drag?: { id: number; x: number; y: number };

  constructor(
    private readonly scene: THREE.Scene,
    private readonly onControls: (blocked: boolean) => void,
    elevatedIsland?: ElevatedIsland,
  ) {
    const createPlane = planeModel();
    for (const field of AIRFIELDS) {
      const plane = createPlane();
      plane.position.copy(field.aircraft);
      plane.rotation.y = field.heading;
      this.scenery.add(plane);
    }
    this.traffic = Array.from({ length: 3 }, () => {
      const plane = createPlane();
      this.scenery.add(plane);
      return plane;
    });
    scene.add(this.scenery);
    this.aerial.className = 'air-travel-aerial';
    this.aerial.setAttribute('aria-labelledby', 'drone-view-title');
    this.aerial.setAttribute('aria-describedby', 'drone-view-controls');

    const header = document.createElement('header');
    header.className = 'air-travel-aerial-header';
    const instructions = document.createElement('div');
    const title = document.createElement('h2');
    title.id = 'drone-view-title';
    title.textContent = 'Drone view';
    const hint = document.createElement('p');
    hint.id = 'drone-view-controls';
    hint.textContent = 'Drag or use arrow keys to rotate';
    instructions.append(title, hint);
    this.closeButton.type = 'button';
    this.closeButton.textContent = 'Return to district';
    this.closeButton.onclick = () => this.dismiss();
    header.append(instructions, this.closeButton);

    const labelLayer = document.createElement('div');
    labelLayer.className = 'air-travel-labels';
    labelLayer.setAttribute('aria-hidden', 'true');
    const landmarks = WORLD_DECKS.map<ElevatedIsland & { followNearEdge: boolean }>(({ id, name, x, z }) => ({
      name,
      x,
      y: 2,
      z,
      followNearEdge: id === 'mainland' && Boolean(elevatedIsland),
    }));
    if (elevatedIsland) landmarks.push({ ...elevatedIsland, y: elevatedIsland.y + 8, followNearEdge: false });
    this.labels = landmarks.map(({ name, x, y, z, followNearEdge }) => {
      const element = document.createElement('span');
      element.textContent = name;
      labelLayer.append(element);
      return { element, location: new THREE.Vector3(x, y, z), followNearEdge, width: 0, height: 0 };
    });

    this.aerial.append(header, labelLayer);
    document.body.append(this.aerial);
    this.aerial.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.dismiss();
    });
    this.aerial.addEventListener('keydown', (event) => {
      const step = orbitKeys[event.key];
      if (!step) return;
      event.preventDefault();
      this.rotate(...step);
    });
    this.aerial.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest('button')) return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.aerial.setPointerCapture(event.pointerId);
      this.aerial.classList.add('orbiting');
    });
    this.aerial.addEventListener('pointermove', (event) => {
      if (this.drag?.id !== event.pointerId) return;
      const speed = 5 / Math.max(480, Math.min(innerWidth, innerHeight));
      this.rotate((this.drag.x - event.clientX) * speed, (this.drag.y - event.clientY) * speed);
      this.drag.x = event.clientX;
      this.drag.y = event.clientY;
    });
    this.aerial.addEventListener('lostpointercapture', () => this.endDrag());
    this.resize(innerWidth, innerHeight);
  }

  get available(): boolean {
    return this.enabled;
  }

  get blocksControls(): boolean {
    return this.aerial.open;
  }

  enable(enabled: boolean): void {
    this.enabled = enabled;
    this.scenery.visible = enabled;
    if (!enabled) this.dismiss();
  }

  toggleAerial(): void {
    if (this.blocksControls) {
      this.dismiss();
      return;
    }
    if (!this.enabled) return;
    this.orbit.set(1, initialInclination, initialAzimuth);
    this.collectBounds();
    this.aerial.showModal();
    this.measureLabels();
    this.frameDistrict();
    this.onControls(true);
    this.closeButton.focus({ preventScroll: true });
  }

  resize(width: number, height: number): void {
    this.overhead.aspect = Math.max(width, 1) / Math.max(height, 1);
    if (this.blocksControls) {
      this.measureLabels();
      this.frameDistrict();
    }
  }

  private collectBounds(): void {
    if (this.corners.length) return;
    const cells = new Map<string, THREE.Box3>();
    // The city meshes are baked once. Fit small sections so empty space between the islands takes up less room.
    for (const object of this.scene.children) {
      if (!(object instanceof THREE.Mesh) || !object.userData.staticCity) continue;
      const positions = object.geometry.getAttribute('position');
      object.updateWorldMatrix(true, false);
      for (let i = 0; i < positions.count; i++) {
        this.point.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
        const key =
          Math.floor(this.point.x / framingCellSize) + ',' + Math.floor(this.point.z / framingCellSize);
        let cell = cells.get(key);
        if (!cell) {
          cell = new THREE.Box3();
          cells.set(key, cell);
        }
        cell.expandByPoint(this.point);
      }
    }
    if (cells.size === 0) {
      for (const { x, z, radius } of WORLD_DECKS) {
        cells.set(
          String(cells.size),
          new THREE.Box3(
            new THREE.Vector3(x - radius, -59, z - radius),
            new THREE.Vector3(x + radius, 36, z + radius),
          ),
        );
      }
    }
    for (const cell of cells.values()) this.bounds.union(cell);
    this.bounds.getCenter(this.target);
    for (const { min, max } of cells.values()) {
      for (const x of [min.x, max.x])
        for (const y of [min.y, max.y])
          for (const z of [min.z, max.z]) this.corners.push(new THREE.Vector3(x, y, z).sub(this.target));
    }
  }

  private rotate(azimuth: number, inclination: number): void {
    this.orbit.theta = (this.orbit.theta + azimuth) % (Math.PI * 2);
    this.orbit.phi = THREE.MathUtils.clamp(
      this.orbit.phi + inclination,
      THREE.MathUtils.degToRad(22),
      THREE.MathUtils.degToRad(70),
    );
    this.frameDistrict();
  }

  private frameDistrict(): void {
    const camera = this.overhead;
    const back = new THREE.Vector3().setFromSpherical(this.orbit);
    const right = new THREE.Vector3().crossVectors(camera.up, back).normalize();
    const up = new THREE.Vector3().crossVectors(back, right);
    const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.87;
    const horizontal = vertical * camera.aspect;
    let distance = 0;
    let closest = 0;
    let farthest = 0;
    for (const corner of this.corners) {
      const depth = corner.dot(back);
      // Moving along the camera axis changes depth but preserves each corner's view-plane coordinates.
      distance = Math.max(
        distance,
        depth + Math.max(Math.abs(corner.dot(right)) / horizontal, Math.abs(corner.dot(up)) / vertical),
      );
      closest = Math.max(closest, depth);
      farthest = Math.min(farthest, depth);
    }
    camera.position.copy(this.target).addScaledVector(back, distance);
    camera.lookAt(this.target);
    camera.near = THREE.MathUtils.clamp((distance - closest) / 5, 1, 100);
    camera.far = Math.max(1550, distance - farthest + 400);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.positionLabels(camera);
  }

  private measureLabels(): void {
    for (const label of this.labels) {
      label.width = label.element.offsetWidth;
      label.height = label.element.offsetHeight;
    }
  }

  private positionLabels(camera: THREE.Camera): void {
    const gutter = 6;
    const placed: LabelBounds[] = [];
    for (const { location, element, followNearEdge, width, height } of this.labels) {
      this.point.copy(location);
      if (followNearEdge) {
        // Keep the mainland label beneath the elevated island as the camera circles.
        this.point.x += Math.sin(this.orbit.theta) * WORLD_DECKS[0].radius * 0.55;
        this.point.z += Math.cos(this.orbit.theta) * WORLD_DECKS[0].radius * 0.55;
      }
      this.point.project(camera);
      const x = ((this.point.x + 1) * innerWidth) / 2;
      const y = ((1 - this.point.y) * innerHeight) / 2;
      const left = THREE.MathUtils.clamp(x - width / 2, gutter, innerWidth - width - gutter);
      const right = left + width;
      let top = THREE.MathUtils.clamp(y - height - gutter, gutter, innerHeight - height - gutter);
      // Scan from bottom to top so shifting a label up cannot hit a box already checked.
      for (const other of placed) {
        if (
          left < other.right + gutter &&
          right + gutter > other.left &&
          top < other.bottom + gutter &&
          top + height + gutter > other.top
        ) {
          top = other.top - height - gutter;
        }
      }
      top = Math.max(gutter, top);
      placed.push({ left, top, right, bottom: top + height });
      placed.sort((a, b) => b.top - a.top);
      element.style.left = `${(left / innerWidth) * 100}%`;
      element.style.top = `${(top / innerHeight) * 100}%`;
    }
  }

  update(now: number): THREE.PerspectiveCamera | undefined {
    this.traffic.forEach((plane, index) => {
      const cycle = 62_000 + index * 8000;
      const angle = ((now % cycle) * 2 * Math.PI) / cycle + index * 2.4;
      const radius = 154 + index * 39;
      plane.position.set(Math.cos(angle) * radius, 47 + index * 16, Math.sin(angle) * radius);
      plane.rotation.set(0, -angle, 0.12);
    });
    return this.blocksControls ? this.overhead : undefined;
  }

  private endDrag(): void {
    const drag = this.drag;
    this.drag = undefined;
    this.aerial.classList.remove('orbiting');
    if (drag && this.aerial.hasPointerCapture(drag.id)) this.aerial.releasePointerCapture(drag.id);
  }

  dismiss(): void {
    if (!this.blocksControls) return;
    this.endDrag();
    this.aerial.close();
    this.onControls(false);
  }

  reset(): void {
    this.enabled = false;
    this.scenery.visible = true;
    this.endDrag();
    if (this.blocksControls) this.aerial.close();
  }
}
