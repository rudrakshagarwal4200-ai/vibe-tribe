import * as THREE from 'three';
import { BUILDINGS, houseFor, toWorld } from '../shared/map.ts';
import { showcaseRoom } from '../shared/showcase.ts';
import { studioPlacement, type StudioProposal } from '../shared/vibe-studio.ts';
import type { Vec3 } from '../shared/types.ts';
import './room-tour.css';

interface Stop { name: string; eye: Vec3; target: Vec3 }

/** Coordinates are in the rendered world, including elevated and rotated rooms. */
export function roomTourStops(house: string, proposal: StudioProposal): Stop[] {
  const exhibit = showcaseRoom(house);
  const home = houseFor(house) && BUILDINGS.find((building) => building.id === house);
  if (!home && !exhibit) return [];
  const depth = exhibit?.depth ?? home!.d;
  const world = (x: number, y: number, z: number) => exhibit
    ? { x: exhibit.x + x * exhibit.front, y: exhibit.y + y, z: exhibit.z + z * exhibit.front }
    : toWorld(home!, x, y, z);
  const entrance = world(0, 1.64, depth / 2 - 1.45);
  const middle = world(0, 1.55, 0);
  const stops: Stop[] = [];
  for (const item of proposal.decor) {
    const at = studioPlacement(house, item.slot);
    if (!at) continue;
    // Stand on the room side so the object, rather than the wall behind it, fills the view.
    const length = Math.hypot(middle.x - at.x, middle.z - at.z) || 1;
    const distance = Math.min(length, 3.5);
    const label = item.label?.trim() || item.kind.replaceAll('-', ' ');
    stops.push({ name: label.charAt(0).toUpperCase() + label.slice(1),
      eye: { x: at.x + (middle.x - at.x) * distance / length, y: at.y + 1.56,
        z: at.z + (middle.z - at.z) * distance / length },
      target: { x: at.x, y: at.y + 0.72, z: at.z } });
  }
  stops.push({ name: 'Room overview', eye: entrance, target: world(0, 1.04, -depth * 0.29) });
  return stops;
}

export class RoomTour {
  private readonly camera = new THREE.PerspectiveCamera(67, 1, 0.06, 360);
  private readonly dialog = document.createElement('dialog');
  private readonly toolbar = document.createElement('div');
  private readonly location = document.createElement('strong');
  private readonly count = document.createElement('span');
  private readonly next = document.createElement('button');
  private readonly angles = new THREE.Euler(0, 0, 0, 'YXZ');
  private stops: Stop[] = [];
  private index = 0;
  private drag?: { id: number; x: number; y: number };

  constructor(private readonly backToStudio: () => void) {
    this.dialog.className = 'room-tour';
    this.dialog.setAttribute('aria-label', 'Private room preview');
    this.toolbar.className = 'room-tour-bar';
    const info = document.createElement('div');
    info.className = 'room-tour-info';
    this.count.setAttribute('aria-live', 'polite');
    info.append(this.location, this.count);
    const hint = document.createElement('small');
    hint.textContent = 'Drag or use arrow keys to look around';
    const back = document.createElement('button');
    back.type = this.next.type = 'button';
    back.textContent = 'Back to Room Studio';
    back.addEventListener('click', () => this.leave());
    this.next.textContent = 'Next view';
    this.next.addEventListener('click', () => this.showStop(this.index + 1));
    this.toolbar.append(info, hint, this.next, back);
    this.dialog.append(this.toolbar);
    document.body.append(this.dialog);
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.leave(); });
    this.dialog.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const pan = { ArrowLeft: [0.11, 0], ArrowRight: [-0.11, 0], ArrowUp: [0, 0.09], ArrowDown: [0, -0.09] }[event.key];
      if (pan) { event.preventDefault(); this.turn(pan[0], pan[1]); }
    });
    this.dialog.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target !== this.dialog) return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.dialog.setPointerCapture(event.pointerId);
    });
    this.dialog.addEventListener('pointermove', (event) => {
      if (this.drag?.id !== event.pointerId) return;
      this.turn((this.drag.x - event.clientX) * 0.005, (this.drag.y - event.clientY) * 0.005);
      this.drag.x = event.clientX; this.drag.y = event.clientY;
    });
    this.dialog.addEventListener('lostpointercapture', () => { this.drag = undefined; });
  }

  get active() { return this.dialog.open; }

  open(name: string, house: string, proposal: StudioProposal): boolean {
    this.stops = roomTourStops(house, proposal);
    if (!this.stops.length) return false;
    this.location.textContent = name + ' · Private preview';
    this.next.hidden = this.stops.length < 2;
    this.showStop(0);
    this.dialog.showModal();
    document.body.classList.add('room-tour-open');
    return true;
  }

  view(aspect: number) {
    if (!this.active) return;
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    return this.camera;
  }

  reset() {
    if (this.active) this.dialog.close();
    this.stops = [];
    this.drag = undefined;
    document.body.classList.remove('room-tour-open');
  }

  private leave() { this.reset(); this.backToStudio(); }
  private turn(horizontal: number, vertical: number) {
    this.angles.y += horizontal;
    this.angles.x = THREE.MathUtils.clamp(this.angles.x + vertical, -1.36, 1.36);
    this.camera.quaternion.setFromEuler(this.angles);
  }
  private showStop(index: number) {
    this.index = index % this.stops.length;
    const { eye, target, name } = this.stops[this.index];
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.lookAt(target.x, target.y, target.z);
    this.angles.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.count.textContent = name + ' · ' + (this.index + 1) + ' / ' + this.stops.length;
  }
}
