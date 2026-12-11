import { SHOWCASE_SHUTTLE, SHOWCASE_STOPS, showcaseStop } from '../shared/showcase.ts';
import type { ShuttleView } from '../shared/shuttle.ts';
import {
  LIFT_ALIGHT_MS,
  LIFT_BOARD_MS,
  LIFT_SEATS,
  LIFT_TRAVEL_MS,
  liftSeat,
  makeLeg,
  sampleLeg,
  smoothStep,
} from '../shared/shuttle-flight.ts';
import type { Player } from '../shared/types.ts';

export class ShowcaseShuttle {
  private stop: 0 | 1 = 0;
  private trip?: { depart: number; from: 0 | 1; to: 0 | 1 };
  readonly riders = new Map<string, Player>();
  private boarding = new WeakMap<Player, { seat: number; at: number; x: number; z: number }>();
  private readonly view: ShuttleView = {
    ...SHOWCASE_STOPS[0],
    house: SHOWCASE_SHUTTLE,
    owner: SHOWCASE_SHUTTLE,
    phase: 'ready',
    heading: Math.PI,
    destination: null,
  };

  state(): ShuttleView {
    return {
      ...this.view,
      riders: [...this.riders.keys()],
      seats: [...this.riders.values()].map((p) => this.boarding.get(p)!.seat),
    };
  }

  safePosition() {
    const stop = SHOWCASE_STOPS[this.stop];
    return { x: stop.x, y: stop.y, z: stop.z - 3.4 };
  }

  private depart(now: number, to: 0 | 1) {
    this.trip = { depart: now, from: this.stop, to };
    this.view.leg = makeLeg(SHOWCASE_STOPS[this.stop], SHOWCASE_STOPS[to], now, LIFT_TRAVEL_MS, 2100);
    this.view.departedAt = now;
    this.view.arrivesAt = now + LIFT_TRAVEL_MS;
  }

  use(player: Player, now: number): string | undefined {
    if (this.riders.has(player.id)) return;
    const stop = showcaseStop(player);
    if (stop === undefined || !player.grounded || player.vehicle || player.deadUntil || player.arrestedUntil)
      return 'Stand at either showcase shuttle landing to travel.';
    if (this.trip && (now >= this.trip.depart || this.stop !== stop || this.view.phase !== 'boarded'))
      return 'The showcase shuttle is in transit.';
    if (this.riders.size >= LIFT_SEATS) return 'This shuttle is full. Catch the next trip.';
    const to = this.stop === 0 ? 1 : 0;
    if (stop !== this.stop) {
      this.depart(now, to);
      this.view.phase = 'calling';
      return;
    }
    const occupied = new Set([...this.riders.values()].map((rider) => this.boarding.get(rider)!.seat));
    let seat = 0;
    while (occupied.has(seat)) seat++;
    this.boarding.set(player, { seat, at: now, x: player.x, z: player.z });
    this.riders.set(player.id, player);
    player.vx = player.vy = player.vz = 0;
    player.crouch = false;
    player.emote = null;
    this.view.phase = 'boarded';
    if (!this.trip) this.depart(now + LIFT_BOARD_MS, to);
  }

  step(now: number, carried: Set<string>): void {
    const trip = this.trip;
    if (!trip) return;
    const leg = this.view.leg!;
    sampleLeg(leg, now, this.view);
    const alight = (now - (leg.start + leg.duration)) / LIFT_ALIGHT_MS;
    if (now >= leg.start && this.riders.size) this.view.phase = 'flying';
    for (const [id, player] of this.riders) {
      const entry = this.boarding.get(player)!;
      liftSeat(this.view, entry.seat, alight, player);
      const settling = 1 - smoothStep((now - entry.at) / 550);
      player.x += (entry.x - player.x) * settling;
      player.z += (entry.z - player.z) * settling;
      player.vx = player.vy = player.vz = 0;
      player.grounded = now <= leg.start || alight >= 0;
      carried.add(id);
    }
    if (alight >= (this.riders.size ? 1 : 0)) {
      this.stop = trip.to;
      this.riders.clear();
      this.trip = undefined;
      this.view.phase = 'ready';
      this.view.leg = undefined;
      this.view.departedAt = this.view.arrivesAt = undefined;
    }
  }
}
