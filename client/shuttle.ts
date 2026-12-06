import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  SHUTTLE_STOPS,
  shuttleBoardRange,
  shuttleHome,
  type ShuttleClientMessage,
  type ShuttlePermit,
  type ShuttleView,
} from '../shared/shuttle.ts';
import type { Player, Vec3 } from '../shared/types.ts';
import { SHOWCASE_SHUTTLE, SHOWCASE_STOPS, showcaseStop } from '../shared/showcase.ts';
import './shuttle.css';

interface ShuttleOptions {
  send: (message: ShuttleClientMessage) => void;
  onSelector: (open: boolean) => void;
}

interface ShuttleVisual {
  craft: THREE.Group;
  rotors: THREE.Mesh[];
  marker: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  view: ShuttleView;
}

function models() {
  const dark = new THREE.MeshStandardMaterial({ color: '#263039', roughness: 0.61, metalness: 0.33 });
  const deckPaint = new THREE.MeshStandardMaterial({ color: '#566165', roughness: 0.69, metalness: 0.35 });
  const canopyPaint = new THREE.MeshStandardMaterial({
    color: '#bd9259',
    roughness: 0.75,
    emissive: '#c57231',
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
  });
  const bladesPaint = new THREE.MeshStandardMaterial({ color: '#414953', roughness: 0.45, metalness: 0.64 });
  const edge = new THREE.MeshBasicMaterial({ color: '#ffc876' });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const deck = mergeGeometries([
    box(3.5, 0.16, 3.46, 0, -0.06, 0),
    ...[-1, 1].map((side) => box(0.2, 0.2, 3.5, side * 1.65, -0.11, 0)),
  ]);
  const canopy = new THREE.BoxGeometry(2.65, 0.075, 2.7);
  const framing: THREE.BufferGeometry[] = [];
  const skids: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.5, 1.5]) {
      framing.push(
        box(0.076, 2.05, 0.076, side * 1.48, 1.01, z),
        box(0.94, 0.085, 0.11, side * 1.45, 2.03, z),
        new THREE.CylinderGeometry(0.18, 0.21, 0.13, 9).translate(side * 1.93, 2.11, z),
      );
    }
    for (const y of [0.41, 0.82, 1.08]) {
      framing.push(box(0.046, 0.046, 3.02, side * 1.48, y, 0));
      framing.push(box(1.0, 0.046, 0.046, side * 0.98, y, -1.5));
    }
    skids.push(box(0.06, 0.052, 1.9, side * 1.69, 0.07, 0));
  }
  framing.push(...[0.41, 0.82, 1.08].map((y) => box(3.02, 0.046, 0.046, 0, y, 1.5)));
  const frame = mergeGeometries(framing);
  const strips = mergeGeometries(skids);
  const blade = mergeGeometries([box(0.99, 0.028, 0.086, 0, 0, 0), box(0.086, 0.028, 0.99, 0, 0, 0)]);
  const platform = new THREE.CylinderGeometry(2.3, 2.26, 0.11, 32);
  const padRing = new THREE.RingGeometry(1.73, 1.79, 40).rotateX(-Math.PI / 2);
  const groundRing = new THREE.RingGeometry(1.88, 1.94, 46).rotateX(-Math.PI / 2);
  const padStripe = new THREE.BoxGeometry(0.08, 0.021, 0.86);
  const mesh = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    return part;
  };
  const createPad = (house: string): THREE.Group | undefined => {
    const home = shuttleHome(house);
    if (!home) return;
    const pad = new THREE.Group();
    pad.position.copy(home.pad);
    pad.rotation.y = home.heading;
    pad.add(mesh(platform, dark, 0, 0, 0), mesh(padRing, edge, 0, 0.064, 0));
    for (const side of [-1, 1]) pad.add(mesh(padStripe, edge, side * 0.25, 0.068, 0));
    const cross = mesh(padStripe, edge, 0, 0.068, 0);
    cross.rotation.y = Math.PI / 2;
    cross.scale.z = 0.63;
    pad.add(cross);
    return pad;
  };
  const createCraft = (view: ShuttleView): ShuttleVisual => {
    const craft = new THREE.Group();
    craft.position.copy(view);
    craft.rotation.y = view.heading;
    craft.add(
      mesh(deck, deckPaint, 0, 0, 0),
      mesh(frame, dark, 0, 0, 0),
      mesh(canopy, canopyPaint, 0, 2.08, 0),
      mesh(strips, edge, 0, 0, 0),
    );
    const rotors: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      for (const z of [-1.5, 1.5]) {
        const rotor = mesh(blade, bladesPaint, side * 1.93, 2.19, z);
        craft.add(rotor);
        rotors.push(rotor);
      }
    }
    const marker = new THREE.Mesh(groundRing, edge);
    return { craft, rotors, marker, view };
  };
  return { createPad, createCraft };
}

export class Shuttle {
  private scenery = new THREE.Group();
  private pads = new Map<string, THREE.Group>();
  private visuals = new Map<string, ShuttleVisual>();
  private create = models();
  private dock = document.createElement('aside');
  private button = document.createElement('button');
  private status = document.createElement('p');
  private panel = document.createElement('section');
  private stops = document.createElement('select');
  private fly = document.createElement('button');
  private own?: ShuttleView;
  private showcase?: ShuttleView;
  private onShowcase = false;
  private position?: Vec3;

  constructor(
    scene: THREE.Scene,
    private options: ShuttleOptions,
  ) {
    scene.add(this.scenery);
    this.dock.className = 'shuttle-dock';
    this.dock.hidden = true;
    this.dock.setAttribute('aria-label', 'Shuttle controls');
    this.button.type = 'button';
    this.button.onclick = () => this.activate();
    this.status.setAttribute('role', 'status');
    this.dock.append(this.button, this.status);

    this.panel.className = 'shuttle-panel';
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-labelledby', 'shuttle-destination');
    const title = document.createElement('h2');
    title.id = 'shuttle-destination';
    title.textContent = 'Shuttle destination';
    this.stops.setAttribute('aria-label', 'Choose a destination');
    const placeholder = document.createElement('option');
    placeholder.textContent = 'Choose a destination';
    placeholder.value = '';
    placeholder.disabled = true;
    placeholder.selected = true;
    this.stops.add(placeholder);
    for (const group of ['Houses', 'Civic landmarks', 'Islands'] as const) {
      const options = document.createElement('optgroup');
      options.label = group;
      for (const stop of SHUTTLE_STOPS) {
        if (stop.group !== group) continue;
        const option = document.createElement('option');
        option.value = stop.id;
        option.textContent = stop.name;
        options.append(option);
      }
      this.stops.append(options);
    }
    this.fly.type = 'button';
    this.fly.textContent = 'Fly';
    this.fly.disabled = true;
    this.stops.onchange = () => {
      this.fly.disabled = !this.stops.value;
    };
    this.fly.onclick = () => {
      if (!this.stops.value) return;
      this.options.send({ type: 'shuttle', action: 'choose', destination: this.stops.value });
      this.setSelector(false);
    };
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.textContent = 'Step out';
    exit.onclick = () => {
      this.options.send({ type: 'shuttle', action: 'cancel' });
      this.setSelector(false);
    };
    const actions = document.createElement('div');
    actions.append(exit, this.fly);
    this.panel.append(title, this.stops, actions);
    document.body.append(this.dock, this.panel);
  }

  get selectorOpen(): boolean {
    return !this.panel.hidden;
  }
  get riding(): boolean {
    return this.onShowcase || this.own?.phase === 'boarded' || this.own?.phase === 'flying';
  }

  receive(pads: readonly ShuttlePermit[], views: readonly ShuttleView[], player: Player): void {
    const activePads = new Set(pads.map(({ house }) => house));
    for (const [house, pad] of this.pads)
      if (!activePads.has(house)) {
        this.scenery.remove(pad);
        this.pads.delete(house);
      }
    for (const house of activePads)
      if (!this.pads.has(house)) {
        const pad = this.create.createPad(house);
        if (pad) {
          this.pads.set(house, pad);
          this.scenery.add(pad);
        }
      }
    const seen = new Set<string>();
    const previousPhase = this.own?.phase;
    this.own = undefined;
    this.showcase = undefined;
    this.onShowcase = false;
    for (const view of views) {
      seen.add(view.owner);
      if (view.owner === player.id) this.own = view;
      if (view.house === SHOWCASE_SHUTTLE) {
        this.showcase = view;
        this.onShowcase = view.riders?.includes(player.id) ?? false;
      }
      const visual = this.visuals.get(view.owner);
      if (visual?.view.house === view.house) visual.view = view;
      else {
        if (visual) this.remove(view.owner, visual);
        const next = this.create.createCraft(view);
        this.visuals.set(view.owner, next);
        this.scenery.add(next.craft, next.marker);
      }
    }
    for (const [id, visual] of this.visuals) if (!seen.has(id)) this.remove(id, visual);
    if (this.own?.phase === 'boarded' && previousPhase !== 'boarded') this.setSelector(true);
    else if (this.selectorOpen && this.own?.phase !== 'boarded') this.setSelector(false);
  }

  updateHud(player?: Vec3, visible = true): void {
    this.position = player;
    const stop = player && showcaseStop(player);
    if (this.showcase && (this.onShowcase || stop !== undefined)) {
      this.dock.hidden = !visible;
      const ready = this.showcase.phase === 'ready' || this.showcase.phase === 'boarded';
      const here = stop !== undefined && Math.abs(SHOWCASE_STOPS[stop].y - this.showcase.y) < 0.2;
      const title = this.onShowcase ? 'Showcase shuttle' :
        ready && here ? 'Board showcase shuttle' : 'Call showcase shuttle';
      const detail = this.onShowcase ? 'Travel between the island and mainland' :
        ready && here ? `E · To ${SHOWCASE_STOPS[stop === 0 ? 1 : 0].name}` :
        ready ? 'E · Bring the shuttle here' : 'Shuttle in transit';
      if (this.button.textContent !== title) this.button.textContent = title;
      if (this.status.textContent !== detail) this.status.textContent = detail;
      this.button.disabled = this.onShowcase || !ready || (!here && this.showcase.phase === 'boarded');
      return;
    }
    this.dock.hidden = !this.own || !player || !visible;
    if (!this.own || !player) return;
    const { phase, destination } = this.own;
    const nearby = phase === 'ready' && shuttleBoardRange(player, this.own);
    const target = destination && SHUTTLE_STOPS.find((stop) => stop.id === destination);
    const messages = {
      parked: ['Call shuttle', 'J to call'],
      calling: ['Shuttle approaching', 'Stay near the pickup point'],
      ready: [
        nearby ? 'Board shuttle' : 'Shuttle ready',
        nearby
          ? 'E to board'
          : `Walk to the shuttle · ${Math.ceil(Math.hypot(this.own.x - player.x, this.own.z - player.z))} m`,
      ],
      boarded: ['Choose destination', ''],
      flying: ['In flight', target ? target.name : ''],
      returning: ['Call shuttle', 'Shuttle returning to its pad'],
    };
    const [title, detail] = messages[phase];
    if (this.button.textContent !== title) this.button.textContent = title;
    if (this.status.textContent !== detail) this.status.textContent = detail;
    this.button.disabled = phase === 'calling' || phase === 'flying' || (phase === 'ready' && !nearby);
  }

  activate(): boolean {
    if (!this.dock.hidden && this.useShowcase()) return true;
    if (!this.own || this.dock.hidden) return false;
    const { phase } = this.own;
    if (phase === 'parked' || phase === 'returning') this.options.send({ type: 'shuttle', action: 'call' });
    else if (phase === 'boarded') this.setSelector(true);
    else if (phase === 'ready') return this.board();
    else return false;
    return true;
  }

  board(): boolean {
    if (this.useShowcase()) return true;
    if (this.own?.phase !== 'ready' || !this.position || !shuttleBoardRange(this.position, this.own))
      return false;
    this.options.send({ type: 'shuttle', action: 'board' });
    return true;
  }

  private useShowcase(): boolean {
    if (!this.showcase || !this.position || showcaseStop(this.position) === undefined) return false;
    if (!this.onShowcase) this.options.send({ type: 'shuttle', action: 'showcase' });
    return true;
  }

  dismiss(): void {
    this.setSelector(false);
  }

  updateVisuals(now: number, dt: number): void {
    const weight = 1 - Math.exp(-25 * dt);
    for (const { view, craft, rotors, marker } of this.visuals.values()) {
      const hover = view.phase === 'parked' ? Math.sin(now / 820) * 0.14 : 0;
      craft.position.x = THREE.MathUtils.lerp(craft.position.x, view.x, weight);
      craft.position.y = THREE.MathUtils.lerp(craft.position.y, view.y + hover, weight);
      craft.position.z = THREE.MathUtils.lerp(craft.position.z, view.z, weight);
      const turn = view.heading - craft.rotation.y;
      craft.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * weight;
      rotors.forEach((rotor, index) => {
        rotor.rotation.y = (now / 41) * (index % 2 ? -1 : 1) + index * 0.56;
      });
      marker.visible = view.phase === 'ready' || view.phase === 'boarded';
      if (marker.visible) marker.position.set(view.x, view.y + 0.054, view.z);
    }
  }

  reset(): void {
    this.own = this.showcase = this.position = undefined;
    this.onShowcase = false;
    this.dock.hidden = this.panel.hidden = true;
    for (const pad of this.pads.values()) this.scenery.remove(pad);
    this.pads.clear();
    for (const [owner, visual] of this.visuals) this.remove(owner, visual);
  }

  private setSelector(open: boolean): void {
    if (open === this.selectorOpen) return;
    this.panel.hidden = !open;
    this.options.onSelector(open);
    if (open) this.stops.focus({ preventScroll: true });
  }

  private remove(owner: string, visual: ShuttleVisual): void {
    this.scenery.remove(visual.craft, visual.marker);
    this.visuals.delete(owner);
  }
}
