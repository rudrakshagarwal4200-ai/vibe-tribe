import { SHOWCASE_SHUTTLE, SHOWCASE_STOPS, showcaseStop } from '../shared/showcase.ts';
import type { ShuttleView } from '../shared/shuttle.ts';
import type { Player } from '../shared/types.ts';

const BOARDING_MS = 1700;
const TRAVEL_MS = 7600;
const SEATS = 8;

export class ShowcaseShuttle {
  private stop: 0 | 1 = 0;
  private trip?: { depart: number; from: 0 | 1; to: 0 | 1 };
  readonly riders = new Map<string, Player>();
  private readonly view: ShuttleView = {
    ...SHOWCASE_STOPS[0],
    house: SHOWCASE_SHUTTLE,
    owner: SHOWCASE_SHUTTLE,
    phase: 'ready',
    heading: Math.PI,
    destination: null,
  };

  state(): ShuttleView {
    return { ...this.view, riders: [...this.riders.keys()] };
  }

  safePosition() {
    return SHOWCASE_STOPS[this.stop];
  }

  use(player: Player, now: number): string | undefined {
    if (this.riders.has(player.id)) return;
    const stop = showcaseStop(player);
    if (stop === undefined || !player.grounded || player.vehicle || player.deadUntil || player.arrestedUntil)
      return 'Stand at either showcase shuttle landing to travel.';
    if (this.trip && (now >= this.trip.depart || this.stop !== stop || this.view.phase !== 'boarded'))
      return 'The showcase shuttle is in transit.';
    if (this.riders.size >= SEATS) return 'This shuttle is full. Catch the next trip.';
    const to = this.stop === 0 ? 1 : 0;
    if (stop !== this.stop) {
      this.trip = { depart: now, from: this.stop, to };
      this.view.phase = 'calling';
      return;
    }
    this.riders.set(player.id, player);
    player.vx = player.vy = player.vz = 0;
    player.crouch = false;
    player.emote = null;
    this.view.phase = 'boarded';
    this.trip ??= { depart: now + BOARDING_MS, from: this.stop, to };
  }

  step(now: number, carried: Set<string>): void {
    const trip = this.trip;
    if (!trip) return;
    const from = SHOWCASE_STOPS[trip.from];
    const to = SHOWCASE_STOPS[trip.to];
    const t = Math.max(0, Math.min(1, (now - trip.depart) / TRAVEL_MS));
    this.view.y = from.y + (to.y - from.y) * t * t * (3 - 2 * t);
    if (t > 0 && this.riders.size) this.view.phase = 'flying';
    let index = 0;
    for (const [id, player] of this.riders) {
      const angle = (index++ * Math.PI) / 4;
      const radius = t === 1 ? 2.4 : 0.86;
      player.x = from.x + Math.sin(angle) * radius;
      player.z = from.z - Math.cos(angle) * radius;
      player.y = this.view.y;
      player.vx = player.vy = player.vz = 0;
      player.grounded = t === 0 || t === 1;
      carried.add(id);
    }
    if (t === 1) {
      this.stop = trip.to;
      this.riders.clear();
      this.trip = undefined;
      this.view.phase = 'ready';
    }
  }
}
