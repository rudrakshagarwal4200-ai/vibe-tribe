import * as THREE from 'three';
import { shuttleModels } from './shuttle-model.ts';
import { LIFT_ALIGHT_MS, LIFT_SEATS, legProgress, liftSeat, sampleLeg } from '../shared/shuttle-flight.ts';
import {
  SHUTTLE_STOPS,
  shuttleBoardRange,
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
  rig: ReturnType<ReturnType<typeof shuttleModels>['createCraft']>;
  view: ShuttleView;
  doors: number;
  spool: number;
  angle: number;
}

const textIfChanged = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) node.textContent = value;
};
function el<K extends keyof HTMLElementTagNameMap>(type: K, className: string, text?: string) {
  const node = document.createElement(type);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}
function cabinMark() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 32 20');
  svg.setAttribute('aria-hidden', 'true');
  const mark = document.createElementNS(ns, 'path');
  mark.setAttribute('d', 'm1 17 7-14h4L5 17zm8 0 7-14h4l-7 14zm8 0 7-14h4l-7 14z');
  mark.setAttribute('fill', 'currentColor');
  svg.append(mark);
  return svg;
}
const publicName = (height: number) => (height < 36 ? 'Union District' : 'Showcase Island');

export class Shuttle {
  private scenery = new THREE.Group();
  private pads = new Map<string, THREE.Group>();
  private visuals = new Map<string, ShuttleVisual>();
  private create = shuttleModels();
  private readonly mark = el('div', 'shuttle-identity');
  private readonly line = el('span', 'shuttle-code');
  private readonly heading = el('h2', 'shuttle-heading');
  private readonly route = el('div', 'shuttle-route');
  private readonly from = el('span', 'shuttle-from');
  private readonly to = el('span', 'shuttle-to');
  private readonly fill = el('span', 'shuttle-fill');
  private readonly telemetry = el('div', 'shuttle-telemetry');
  private readonly alt = el('b', 'shuttle-value');
  private readonly eta = el('b', 'shuttle-value');
  private readonly key = el('kbd', 'shuttle-key');
  private readonly actionName = el('span', 'shuttle-action-name');
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly riderAnchor = { x: 0, y: 0, z: 0 };
  private readonly flightAnchor = { x: 0, y: 0, z: 0 };
  private clock = 0;
  private clockSample = 0;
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
    this.key.setAttribute('aria-hidden', 'true');
    this.button.append(this.actionName, this.key);
    const brand = el('span', 'shuttle-brand', 'Vibe Transit');
    this.mark.append(cabinMark(), brand, this.line);
    const endpoints = el('div', 'shuttle-endpoints');
    endpoints.append(this.from, this.to);
    const track = el('div', 'shuttle-track');
    track.setAttribute('aria-hidden', 'true');
    track.append(this.fill);
    this.route.append(track, endpoints);
    const heightCell = el('span', 'shuttle-reading'),
      etaCell = el('span', 'shuttle-reading');
    heightCell.append(el('small', '', 'Altitude'), this.alt);
    etaCell.append(el('small', '', 'Arrival'), this.eta);
    this.telemetry.append(heightCell, etaCell);
    this.telemetry.setAttribute('aria-live', 'off');
    this.status.setAttribute('role', 'status');
    this.status.className = 'shuttle-status';
    this.dock.append(this.mark, this.heading, this.route, this.telemetry, this.status, this.button);

    this.panel.className = 'shuttle-panel';
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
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
    actions.className = 'shuttle-panel-actions';
    actions.append(exit, this.fly);
    const panelMark = el('div', 'shuttle-identity');
    panelMark.append(
      cabinMark(),
      el('span', 'shuttle-brand', 'Vibe Transit'),
      el('span', 'shuttle-code', 'Private charter'),
    );
    const description = el('p', 'shuttle-panel-hint', 'Select a landing. The shuttle will take you there.');
    const label = el('label', 'shuttle-select-label', 'Destination');
    label.htmlFor = this.stops.id = 'shuttle-route-select';
    this.panel.append(panelMark, title, description, label, this.stops, actions);
    this.panel.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const last = this.fly.disabled ? exit : this.fly;
      if (event.shiftKey && document.activeElement === this.stops) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        this.stops.focus();
      }
    });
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
        const rig = this.create.createCraft();
        rig.root.position.copy(view);
        rig.root.rotation.y = view.heading;
        const next = { rig, view, doors: 0, spool: 0, angle: 0 };
        this.visuals.set(view.owner, next);
        this.scenery.add(rig.root, rig.marker);
      }
    }
    for (const [id, visual] of this.visuals) if (!seen.has(id)) this.remove(id, visual);
    if (this.own?.phase === 'boarded' && previousPhase !== 'boarded') this.setSelector(true);
    else if (this.selectorOpen && this.own?.phase !== 'boarded') this.setSelector(false);
  }

  /** Rendering-only deck position. The caller applies the normal eye height once. */
  riderPosition(player: Pick<Player, 'id' | 'x' | 'y' | 'z'>, now: number): Vec3 | undefined {
    const publicSeat = this.showcase?.riders?.indexOf(player.id) ?? -1;
    const view = publicSeat >= 0 ? this.showcase : this.visuals.get(player.id)?.view;
    if (!view || (publicSeat < 0 && view.phase !== 'flying' && view.phase !== 'boarded')) return;
    const leg = view.leg;
    if (!leg) return player;
    now = this.presentationTime(now);
    const at = sampleLeg(leg, now, this.flightAnchor);
    if (publicSeat >= 0 && now >= leg.start + leg.duration && view.seats) {
      return liftSeat(
        at,
        view.seats[publicSeat],
        (now - leg.start - leg.duration) / LIFT_ALIGHT_MS,
        this.riderAnchor,
      );
    }
    this.riderAnchor.x = player.x + at.x - view.x;
    this.riderAnchor.y = player.y + at.y - view.y;
    this.riderAnchor.z = player.z + at.z - view.z;
    return this.riderAnchor;
  }

  updateHud(player?: Vec3, visible = true): void {
    this.position = player;
    const stop = player && showcaseStop(player);
    const pub = !!this.showcase && (this.onShowcase || stop !== undefined);
    const view = pub ? this.showcase : this.own;
    this.dock.hidden = !visible || !player || !view;
    if (this.dock.hidden || !view || !player) return;
    const now = this.clock || Date.now(),
      leg = view.leg;
    const height = leg ? sampleLeg(leg, now, this.flightAnchor).y : view.y;
    const altitude = Math.max(0, Math.round(height));
    const ready = view.phase === 'ready' || view.phase === 'boarded';
    const progress =
      leg && view.departedAt !== undefined && view.arrivesAt !== undefined
        ? pub
          ? legProgress(leg, now)
          : Math.max(0, Math.min(1, (now - view.departedAt) / Math.max(1, view.arrivesAt - view.departedAt)))
        : 0;
    const seconds =
      view.arrivesAt === undefined ? null : Math.max(0, Math.ceil((view.arrivesAt - now) / 1000));
    const booking = leg && now < leg.start;
    const alighting = !!leg && seconds === 0 && pub && this.onShowcase;
    let heading: string,
      detail: string,
      action = '',
      key = '';
    let origin: string, destination: string;
    if (pub) {
      const departing = leg?.from.y ?? view.y;
      origin = publicName(departing);
      destination = publicName(leg?.to.y ?? (departing < 36 ? 72 : 0));
      const here = stop !== undefined && Math.abs(SHOWCASE_STOPS[stop].y - view.y) < 0.2;
      const aboard = view.riders?.length ?? 0;
      if (this.onShowcase) {
        heading = alighting
          ? 'Arrived at ' + destination
          : booking
            ? 'Preparing to depart'
            : leg && now >= leg.start + leg.duration - leg.ramp
              ? 'Final approach'
              : leg && leg.to.y < leg.from.y
                ? 'Descending'
                : 'Ascending';
        detail = alighting
          ? 'Doors open · leaving the cabin'
          : booking
            ? 'Doors closing shortly'
            : 'Next stop: ' + destination;
      } else if (ready && here && aboard < LIFT_SEATS && (!leg || now < leg.start)) {
        heading = 'Showcase shuttle';
        detail = LIFT_SEATS - aboard + ' places available';
        action = 'Board showcase shuttle';
        key = 'E';
      } else if (view.phase === 'ready') {
        heading = 'Shuttle at ' + publicName(view.y);
        detail = 'Request pickup at this landing.';
        action = 'Call showcase shuttle';
        key = 'E';
      } else {
        heading = aboard >= LIFT_SEATS ? 'Cabin full' : 'Shuttle in transit';
        detail = aboard >= LIFT_SEATS ? 'Please wait for the next trip.' : 'Next stop: ' + destination;
      }
    } else {
      const target = SHUTTLE_STOPS.find((s) => s.id === view.destination);
      origin = view.phase === 'returning' ? 'Last landing' : view.phase === 'calling' ? 'Home pad' : 'Pickup';
      destination = view.phase === 'returning' ? 'Home pad' : (target?.name ?? 'Pickup point');
      const nearby = view.phase === 'ready' && shuttleBoardRange(player, view);
      switch (view.phase) {
        case 'parked':
          heading = 'Private shuttle';
          detail = 'On standby at your home pad.';
          action = 'Call shuttle';
          key = 'J';
          break;
        case 'calling':
          heading = 'Shuttle approaching';
          detail = 'Stay near the pickup point.';
          break;
        case 'ready':
          heading = 'Shuttle ready';
          detail = nearby
            ? 'Cabin ready for boarding.'
            : 'Walk to the shuttle · ' + Math.ceil(Math.hypot(view.x - player.x, view.z - player.z)) + ' m';
          if (nearby) {
            action = 'Board shuttle';
            key = 'E';
          }
          break;
        case 'boarded':
          heading = 'Choose a destination';
          detail = 'Your charter is ready.';
          action = 'Choose destination';
          key = 'J';
          break;
        case 'flying':
          heading = leg && leg.to.y < leg.from.y ? 'Landing approach' : 'In flight';
          detail = 'Next stop: ' + (target?.name ?? 'Selected landing');
          break;
        default:
          heading = 'Returning home';
          detail = 'The shuttle is returning to its pad.';
          action = 'Call shuttle';
          key = 'J';
      }
    }
    this.route.hidden = !pub && !leg;
    this.telemetry.hidden = !leg || (!pub && view.phase === 'parked');
    textIfChanged(this.line, pub ? 'Lift 01' : 'Charter');
    textIfChanged(this.heading, heading);
    textIfChanged(this.from, origin);
    textIfChanged(this.to, destination);
    const scale = 'scaleX(' + progress.toFixed(3) + ')';
    if (this.fill.style.transform !== scale) this.fill.style.transform = scale;
    textIfChanged(this.alt, altitude + ' m');
    textIfChanged(this.eta, seconds === null ? '—' : seconds === 0 ? 'Docked' : seconds + ' s');
    textIfChanged(this.status, detail);
    this.button.hidden = !action;
    this.button.disabled = !action;
    if (action) {
      textIfChanged(this.actionName, action);
      if (this.key.textContent !== key) {
        this.key.textContent = key;
        this.button.setAttribute('aria-keyshortcuts', key);
      }
    }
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
    if (!this.onShowcase && (this.showcase.phase === 'ready' || this.showcase.phase === 'boarded')) {
      this.options.send({ type: 'shuttle', action: 'showcase' });
    }
    return true;
  }

  dismiss(): void {
    this.setSelector(false);
  }

  /** Slew through packet jitter; resynchronize immediately on resume or a new server clock. */
  private presentationTime(serverTime: number) {
    const sample = performance.now(),
      elapsed = sample - this.clockSample;
    const expected = this.clock + elapsed,
      delta = serverTime - expected;
    this.clock =
      !this.clockSample || elapsed > 500 || Math.abs(delta) > 1200
        ? serverTime
        : expected + Math.max(-elapsed * 0.18, Math.min(elapsed * 0.18, delta));
    this.clockSample = sample;
    return this.clock;
  }

  updateVisuals(now: number, dt: number, eye?: Readonly<Vec3>): void {
    now = this.presentationTime(now);
    const reduced = this.reduced.matches;
    for (const visual of this.visuals.values()) {
      const { view, rig } = visual,
        leg = view.leg;
      const settled = view.phase === 'parked';
      const open =
        ((view.phase === 'ready' || view.phase === 'boarded') && (!leg || now < leg.start - 300)) ||
        (!!leg && now >= leg.start + leg.duration);
      if (leg) sampleLeg(leg, now, rig.root.position);
      else rig.root.position.copy(view);
      // Only unoccupied craft hover at rest.
      rig.root.position.y += settled && !reduced ? Math.sin(now * 0.00165) * 0.042 : 0;
      const turn = view.heading - rig.root.rotation.y;
      rig.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-12 * dt));
      const observer = eye ?? this.position;
      if (observer) {
        const distance = rig.root.position.distanceToSquared(observer);
        const cutoff = rig.distant.visible ? 95 : 112;
        rig.distant.visible = distance > cutoff * cutoff;
        rig.body.visible = !rig.distant.visible;
      }
      if (rig.distant.visible) {
        rig.marker.visible = false;
        continue;
      }
      let pitch = 0;
      if (!reduced && leg && (leg.from.x !== leg.to.x || leg.from.z !== leg.to.z)) {
        const elapsed = now - leg.start,
          remain = leg.duration - elapsed;
        if (elapsed > 0 && remain > 0)
          pitch =
            elapsed < leg.ramp
              ? 0.038 * Math.sin((Math.PI * elapsed) / leg.ramp)
              : remain < leg.ramp
                ? -0.038 * Math.sin((Math.PI * remain) / leg.ramp)
                : 0;
      }
      rig.body.rotation.x = pitch;
      const spool = settled ? 0.21 : leg && !open ? 1 : 0.35;
      visual.spool += (spool - visual.spool) * (1 - Math.exp(-3 * dt));
      visual.angle = (visual.angle + dt * (reduced ? 2 : 18) * visual.spool) % (Math.PI * 2);
      rig.driveFans(visual.angle);
      visual.doors += ((open ? 1 : 0) - visual.doors) * (reduced ? 1 : 1 - Math.exp(-8 * dt));
      rig.ramp.position.z = 0.88 * visual.doors;
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1,
          t = visual.doors;
        rig.doors[i].position.set(side * 0.7 * t, 0, -0.32 * t);
        rig.doors[i].rotation.y = side * 0.12 * t;
      }
      rig.marker.visible =
        (view.phase === 'ready' || view.phase === 'boarded') && view.house !== SHOWCASE_SHUTTLE;
      if (rig.marker.visible) rig.marker.position.set(view.x, view.y + 0.056, view.z);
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
    if (open) {
      this.stops.value = '';
      this.fly.disabled = true;
      this.stops.focus({ preventScroll: true });
    } else if (!this.dock.hidden && !this.button.hidden) this.button.focus({ preventScroll: true });
  }

  private remove(owner: string, visual: ShuttleVisual): void {
    this.scenery.remove(visual.rig.root, visual.rig.marker);
    visual.rig.dispose();
    this.visuals.delete(owner);
  }
}
