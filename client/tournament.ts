import { ARENA_STYLES, type TournamentCommand, type TournamentView } from '../shared/tournament.ts';

const bindings = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'Space', 'KeyO', 'Escape'];

export class TournamentControls {
  playing = false;
  queued = false;
  private readonly held = new Set<string>();
  private readonly root = document.createElement('section');
  private readonly bout = document.createElement('div');

  constructor(
    private send: (msg: TournamentCommand) => void,
    private onPlay: (active: boolean) => void,
  ) {
    this.root.className = 'tournament-hud';
    this.root.hidden = true;
    this.bout.className = 'tournament-score';
    const controls = document.createElement('small');
    controls.textContent = 'A / D Move · W Jump · S Crouch · J / K Attack · Space Super · O Pickup';
    const leave = document.createElement('button');
    leave.textContent = 'Leave ring';
    leave.onclick = () => this.send({ type: 'tournament', action: 'leave' });
    this.root.append(this.bout, controls, leave);
    document.body.append(this.root);
    window.addEventListener('blur', () => {
      if (!this.playing || !this.held.size) return;
      this.held.clear();
      this.input();
    });
  }

  render(): string {
    return `<section class="studio-box"><h2>Tournament Ring</h2><p>Queue for a two-player arcade match with your current Vibe Tribe avatar. Choose a fighting style before joining.</p>
      ${
        this.queued
          ? '<p role="status">Waiting for another player at the ring.</p><button data-action="tournament-leave">Leave queue</button>'
          : `<div class="studio-actions">${ARENA_STYLES.map(({ id, name }) => `<button data-action="tournament-queue" data-target="${id}">${name}</button>`).join('')}</div>`
      }</section>`;
  }

  receive(view: TournamentView) {
    const playing = view.type === 'tournament-match';
    this.queued = !playing && view.phase === 'queued';
    if (this.playing !== playing) {
      this.playing = playing;
      this.held.clear();
      this.root.hidden = !playing;
      this.onPlay(playing);
    }
    if (!playing) return;
    const center =
      view.phase === 'ready'
        ? 'Get ready'
        : view.phase === 'fight'
          ? String(view.time)
          : view.winner === null
            ? 'Draw'
            : view.names[view.winner] + ' wins';
    this.bout.textContent = `${view.names[0]}  ${view.hp[0]} HP / ${view.meter[0]}%   ·   ${center}   ·   ${view.hp[1]} HP / ${view.meter[1]}%  ${view.names[1]}`;
  }

  key(event: KeyboardEvent, pressed: boolean): boolean {
    if (!this.playing || !bindings.includes(event.code)) return false;
    event.preventDefault();
    if (event.repeat) return true;
    if (event.code === 'Escape') {
      if (pressed) this.send({ type: 'tournament', action: 'leave' });
      return true;
    }
    if (pressed) this.held.add(event.code);
    else this.held.delete(event.code);
    this.input();
    return true;
  }

  private input() {
    const held = this.held;
    this.send({
      type: 'tournament',
      action: 'input',
      keys: {
        move: Number(held.has('KeyD')) - Number(held.has('KeyA')),
        up: held.has('KeyW'),
        down: held.has('KeyS'),
        punch: held.has('KeyJ'),
        kick: held.has('KeyK'),
        super: held.has('Space'),
        power: held.has('KeyO'),
      },
    });
  }
}
