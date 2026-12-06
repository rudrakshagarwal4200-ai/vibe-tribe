import {
  EXPEDITION_BOARDING, EXPEDITION_BOARD_RADIUS, EXPEDITION_CAPACITY, EXPEDITION_HATCH,
  EXPEDITION_PILOT, EXPEDITION_PILOT_RADIUS, expeditionNear,
  type ExpeditionClientMessage, type ExpeditionView,
} from '../shared/expedition.ts';
import type { Player } from '../shared/types.ts';
import './mission-control.css';

const steeringKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ControlLeft', 'ControlRight']);
const sequence = (view?: ExpeditionView) => view?.phase === 'departing' || view?.phase === 'returning';

export class MissionControl {
  private view?: ExpeditionView;
  private resident?: Player;
  private readonly keys = new Set<string>();
  private readonly dock = document.createElement('dialog');
  private renderKey = '';
  private lastSend = 0;
  private released = false;

  constructor(private readonly send: (message: ExpeditionClientMessage) => void, private readonly controls: (running: boolean) => void) {
    this.dock.className = 'mission-dock';
    this.dock.setAttribute('aria-labelledby', 'mission-heading');
    document.body.append(this.dock);
    this.dock.addEventListener('cancel', (event) => event.preventDefault());
    this.dock.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-mission]');
      const name = button?.dataset.mission;
      if (name === 'sea' || name === 'space') this.send({ type: 'expedition', action: 'launch', destination: name });
      else if (name === 'home' || name === 'dive' || name === 'return' || name === 'leave') this.send({ type: 'expedition', action: name });
    });
    window.addEventListener('blur', () => this.clearInput());
  }

  private get seat(): number | undefined { return this.view?.crew.find(({ id }) => id === this.resident?.id)?.seat; }
  private get atConsole(): boolean { return !!this.resident && this.view?.controller === this.resident.id; }
  get overridesMovement(): boolean { return !!sequence(this.view) || this.atConsole || this.seat !== undefined; }
  get aboard(): boolean { return this.seat !== undefined; }

  receive(view: ExpeditionView | undefined, resident: Player): void {
    this.view = view;
    this.resident = resident;
    if (this.released !== this.overridesMovement) {
      this.released = this.overridesMovement;
      this.clearInput();
      this.controls(this.released);
    }
    this.render();
  }

  reset(): void {
    this.view = undefined;
    this.resident = undefined;
    this.released = false;
    this.clearInput();
    this.render();
  }

  interaction(): { title: string; detail: string } | undefined {
    const p = this.resident, state = this.view;
    if (!p || !state || p.vehicle || p.deadUntil || !p.grounded || this.overridesMovement) return undefined;
    if (p.admin && (state.phase === 'docked' || state.phase === 'sea-docked') && expeditionNear(p, EXPEDITION_PILOT, EXPEDITION_PILOT_RADIUS))
      return { title: 'Mission Control', detail: 'Open expedition controls' };
    if (state.phase === 'sea-docked' && expeditionNear(p, EXPEDITION_HATCH, EXPEDITION_BOARD_RADIUS))
      return { title: 'Dive bay', detail: `${state.crew.length} / ${EXPEDITION_CAPACITY} seated` };
    if (state.phase === 'docked' && expeditionNear(p, EXPEDITION_BOARDING, EXPEDITION_BOARD_RADIUS))
      return { title: 'Spacecraft boarding', detail: `${state.crew.length} / ${EXPEDITION_CAPACITY} seated` };
    return undefined;
  }

  interact(): boolean {
    const option = this.interaction();
    if (!option || !this.view) return false;
    const adminDive = option.title === 'Dive bay' && this.resident?.admin && !this.view.crew.some(({ seat }) => seat === 0);
    this.send({ type: 'expedition', action: option.title === 'Mission Control' ? 'open-console' : adminDive ? 'sit-pilot' : 'board' });
    return true;
  }

  keydown(event: KeyboardEvent): boolean {
    if (!this.overridesMovement) return false;
    const isPilot = this.seat === 0 && this.resident?.admin;
    if (event.code === 'KeyH' && !event.repeat) {
      if (this.view?.phase === 'exploring' && isPilot) this.send({ type: 'expedition', action: 'return' });
      else if (this.view?.phase === 'sea-docked' && this.atConsole) this.send({ type: 'expedition', action: 'home' });
      event.preventDefault();
      return true;
    }
    const docked = this.view?.phase === 'docked' || this.view?.phase === 'sea-docked';
    if (docked && (event.code === 'Escape' || (this.atConsole && event.code === 'KeyE'))) {
      if (!event.repeat) this.send({ type: 'expedition', action: 'leave' });
      event.preventDefault();
      return true;
    }
    const activatingButton = event.code === 'Space' && event.target instanceof HTMLButtonElement;
    if (isPilot && this.view?.phase === 'exploring' && steeringKeys.has(event.code) && !activatingButton) {
      this.keys.add(event.code);
      event.preventDefault();
    }
    // Let native dialog focus and button keys work without dispatching gameplay shortcuts.
    return true;
  }

  keyup(event: KeyboardEvent): void { this.keys.delete(event.code); }
  clearInput(): void { this.keys.clear(); }

  update(time: number): void {
    const progress = this.dock.querySelector<HTMLElement>('[data-expedition-progress]');
    if (progress && this.view?.phaseEndsAt) {
      const elapsed = time - this.view.phaseStartedAt;
      const duration = this.view.phaseEndsAt - this.view.phaseStartedAt;
      const ratio = Math.max(0, Math.min(1, elapsed / Math.max(1, duration)));
      progress.style.setProperty('--mission-progress', `${ratio * 100}%`);
      progress.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    }
    if (this.view?.phase !== 'exploring' || this.seat !== 0 || !this.resident?.admin || time - this.lastSend < 85) return;
    this.lastSend = time;
    const active = (key: string) => Number(this.keys.has(key));
    this.send({ type: 'expedition', action: 'steer', forward: active('KeyW') - active('KeyS'), turn: active('KeyD') - active('KeyA'), vertical: active('Space') - Number(this.keys.has('ControlLeft') || this.keys.has('ControlRight')) });
    const readout = this.dock.querySelector('[data-expedition-velocity]');
    if (readout) readout.textContent = `${Math.abs(this.view.vessel.speed).toFixed(1)} m/s · ${Math.round(Math.abs(this.view.vessel.y))} m`;
  }

  private render(): void {
    const view = this.view;
    const phase = view?.phase;
    const seat = this.seat;
    const admin = Boolean(this.resident?.admin);
    const pilot = admin && seat === 0;
    const label = view?.destination === 'space' ? 'Orbital ascent' : view?.destination === 'sea' ? 'Sea descent' : 'Expedition';
    let heading = '';
    let content = '';
    if (view && (sequence(view) || (seat !== undefined && (phase === 'submerging' || phase === 'surfacing')))) {
      heading = phase === 'departing' ? label : phase === 'returning' ? 'Returning home' : phase === 'submerging' ? 'Diving from the hatch' : 'Surfacing at the hatch';
      content = '<div class="mission-progress" data-expedition-progress role="progressbar" aria-label="Transition progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>';
    } else if (view && this.atConsole) {
      heading = phase === 'sea-docked' ? 'Floating at sea' : 'Mission Control';
      const close = '<button data-mission="leave">Close controls</button>';
      content = phase === 'sea-docked'
        ? `<p>The dive bay is open on the left.</p><div><button data-mission="home">Return home</button>${close}</div>`
        : `<div><button data-mission="sea">Sea exploration</button><button data-mission="space">Space exploration</button>${close}</div>`;
    } else if (view && seat !== undefined) {
      content = '<p data-expedition-seats></p>';
      if (phase === 'exploring') {
        heading = view.mode === 'sea' ? 'Deep sea' : 'Orbital flight';
        if (pilot) content += `<p><kbd>WASD</kbd> Helm · <kbd>Space</kbd> Rise · <kbd>Ctrl</kbd> Descend</p><p data-expedition-velocity></p><button data-mission="return"><kbd>H</kbd> ${view.mode === 'sea' ? 'Surface' : 'Go home'}</button>`;
      } else {
        heading = phase === 'sea-docked' ? 'Submarine' : 'Spacecraft';
        content += `<div>${pilot && phase === 'sea-docked' ? '<button data-mission="dive">Begin dive</button>' : ''}<button data-mission="leave">Disembark</button></div>`;
      }
    }
    const markup = heading ? `<h2 id="mission-heading" tabindex="-1">${heading}</h2>${content}` : '';
    if (markup !== this.renderKey) {
      this.renderKey = markup;
      if (markup) {
        this.dock.innerHTML = markup;
        if (!this.dock.open) this.dock.showModal();
        const selector = phase === 'exploring' ? 'h2' : 'button';
        this.dock.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      } else if (this.dock.open) {
        this.dock.close();
        this.dock.replaceChildren();
      }
    }
    const occupancy = this.dock.querySelector('[data-expedition-seats]');
    if (view && seat !== undefined && occupancy) {
      const text = `${view.crew.length} / ${EXPEDITION_CAPACITY} aboard · seat ${seat + 1}`;
      if (occupancy.textContent !== text) occupancy.textContent = text;
    }
  }
}
