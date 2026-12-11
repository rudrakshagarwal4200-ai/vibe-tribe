import {
  EXPEDITION_BOARDING,
  EXPEDITION_BOARD_RADIUS,
  EXPEDITION_CAPACITY,
  EXPEDITION_DEPARTURE_MS,
  EXPEDITION_DIVE_MS,
  EXPEDITION_HATCH,
  EXPEDITION_PILOT,
  EXPEDITION_PILOT_RADIUS,
  EXPEDITION_PORTS,
  EXPEDITION_RETURN_MS,
  EXPEDITION_SURFACE_MS,
  EXPEDITION_TRAVEL,
  expeditionDiveMinimum,
  expeditionNear,
  expeditionSpaceDeparture,
  expeditionSpacePathClear,
  type ExpeditionClientMessage,
  type ExpeditionPhase,
  type ExpeditionVessel,
  type ExpeditionView,
} from '../shared/expedition.ts';
import { PLAYER_HEIGHT, PLAYER_RADIUS } from '../shared/catalog.ts';
import { overlaps } from '../shared/movement.ts';
import { worldDeckContains } from '../shared/sky-district.ts';
import type { Box, Player, Vec3 } from '../shared/types.ts';

type Rider = { player: Player; position: Vec3 };
type CrewMember = Rider & { seat: number };
type PilotInput = { forward: number; turn: number; vertical: number; at: number };
type Location = 'hall' | 'hatch';

const dockedPose = (): ExpeditionVessel => ({ x: 0, y: 0, z: 0, heading: 0, speed: 0, verticalSpeed: 0 });
const capture = (player: Player): Rider => ({ player, position: { x: player.x, y: player.y, z: player.z } });
const stopped = (player: Player) =>
  Object.assign(player, { vx: 0, vy: 0, vz: 0, crouch: false, grounded: true, emote: null });
const cap = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const axis = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1;
const exits: Record<Location, Vec3> = {
  hall: { x: 5.45, y: 0.08, z: 3.55 },
  hatch: { x: -7.75, y: 0.08, z: 3.15 },
};

export class Expedition {
  private readonly crew = new Map<string, CrewMember>();
  private controller?: Rider;
  private input?: PilotInput;
  private origin = dockedPose();
  private returnRail: Vec3[] = [];
  private state: Omit<ExpeditionView, 'crew' | 'controller'>;

  constructor(now: number) {
    this.state = {
      phase: 'docked',
      mode: 'home',
      destination: null,
      phaseStartedAt: now,
      phaseEndsAt: null,
      vessel: dockedPose(),
    };
  }

  view(): ExpeditionView {
    return {
      ...this.state,
      controller: this.controller?.player.id ?? null,
      crew: [...this.crew.values()]
        .map(({ player, seat }) => ({ id: player.id, seat }))
        .sort((a, b) => a.seat - b.seat),
      vessel: { ...this.state.vessel },
    };
  }

  aboard(id: string): boolean {
    return this.controller?.player.id === id || this.crew.has(id);
  }

  safePosition(id: string): Vec3 | undefined {
    return this.controller?.player.id === id ? this.controller.position : this.crew.get(id)?.position;
  }

  pin(player: Player): void {
    const safe = this.safePosition(player.id);
    if (safe) Object.assign(stopped(player), safe);
  }

  disconnect(id: string, now: number): void {
    if (this.controller?.player.id === id) {
      this.controller = undefined;
      if (this.state.phase === 'departing') this.transition('returning', now, EXPEDITION_RETURN_MS);
    }
    const rider = this.crew.get(id);
    this.crew.delete(id);
    if (rider?.seat === 0) this.returnVessel(now);
  }

  private transition(phase: ExpeditionPhase, now: number, duration?: number): void {
    this.origin = { ...this.state.vessel };
    if (phase === 'returning' && this.state.destination === 'space') {
      const berth = expeditionSpaceDeparture(0);
      const high = { x: berth.x, y: 215, z: berth.z };
      // Find a clear climb even if a pilot returns from the underside of a planet.
      const candidates: Vec3[] = [{ ...this.origin, y: 215 }];
      for (const radius of [100, 240])
        for (let i = 0; i < 12; i++) {
          const angle = (i * Math.PI) / 6;
          candidates.push({
            x: this.origin.x + Math.cos(angle) * radius,
            z: this.origin.z + Math.sin(angle) * radius,
            y: this.origin.y,
          });
        }
      this.returnRail = [this.origin];
      for (const out of candidates) {
        const up = { ...out, y: 215 };
        if (
          expeditionSpacePathClear(this.origin, out) &&
          expeditionSpacePathClear(out, up) &&
          expeditionSpacePathClear(up, high)
        ) {
          this.returnRail.push(out, up, high, berth);
          break;
        }
      }
      if (expeditionSpacePathClear(this.origin, berth)) this.returnRail = [this.origin, berth];
    }
    this.state.phase = phase;
    this.state.phaseStartedAt = now;
    this.state.phaseEndsAt = duration ? now + duration : null;
    this.input = undefined;
  }

  private changeSeat(player: Player, seat: number): void {
    this.crew.set(player.id, { ...capture(player), seat });
    stopped(player);
  }

  private returnVessel(now: number): void {
    const { phase, mode } = this.state;
    if (mode === 'sea' && (phase === 'exploring' || phase === 'submerging'))
      this.transition('surfacing', now, EXPEDITION_SURFACE_MS);
    else if (phase === 'departing' || phase === 'exploring')
      this.transition('returning', now, EXPEDITION_RETURN_MS);
  }

  handle(
    player: Player,
    message: ExpeditionClientMessage,
    admin: boolean,
    now: number,
    boxes: readonly Box[],
    residents: ReadonlyMap<string, Player>,
  ): string | undefined {
    const { id } = player;
    const { phase, mode } = this.state;
    const docked = phase === 'docked' || phase === 'sea-docked';
    const controller = this.controller?.player.id === id;
    const rider = this.crew.get(id);
    const atControls = player.grounded && expeditionNear(player, EXPEDITION_PILOT, EXPEDITION_PILOT_RADIUS);
    if (message.action === 'steer') {
      if (
        admin &&
        rider?.seat === 0 &&
        phase === 'exploring' &&
        !player.deadUntil &&
        !player.arrestedUntil &&
        axis(message.forward) &&
        axis(message.turn) &&
        axis(message.vertical)
      ) {
        this.input = { forward: message.forward, turn: message.turn, vertical: message.vertical, at: now };
      }
      return;
    }
    if (player.vehicle || player.deadUntil || player.arrestedUntil > now)
      return 'Stand on the deck before using Mission Control.';

    if (message.action === 'open-console' || message.action === 'sit-pilot') {
      if (!admin) return 'The pilot station is reserved for the district administrator.';
      if (!docked || this.aboard(id)) return 'Close your controls or disembark before changing stations.';
      if (
        message.action === 'sit-pilot' &&
        phase === 'sea-docked' &&
        player.grounded &&
        expeditionNear(player, EXPEDITION_HATCH, EXPEDITION_BOARD_RADIUS)
      ) {
        this.changeSeat(player, 0);
        return;
      }
      if (!atControls || this.controller) return 'Walk up to the Mission Control console to use it.';
      this.controller = capture(player);
      stopped(player);
      return;
    }

    if (message.action === 'board') {
      const marker = phase === 'sea-docked' ? EXPEDITION_HATCH : EXPEDITION_BOARDING;
      if (!docked || !player.grounded || !expeditionNear(player, marker, EXPEDITION_BOARD_RADIUS))
        return 'Walk to the boarding marker while the vessel is docked.';
      if (this.aboard(id)) return;
      const occupied = new Set([...this.crew.values()].map(({ seat }) => seat));
      for (let seat = 1; seat < EXPEDITION_CAPACITY; seat++) {
        if (occupied.has(seat)) continue;
        this.changeSeat(player, seat);
        return;
      }
      return 'All passenger seats are occupied.';
    }

    if (message.action === 'leave') {
      if (!this.aboard(id)) return;
      if (!docked) return 'Wait until the vessel has docked safely.';
      if (controller) {
        this.controller = undefined;
        return;
      }
      if (!this.exit(player, mode === 'home' ? 'hall' : 'hatch', boxes, residents))
        return 'The exit is blocked. Try again once the deck clears.';
      this.crew.delete(id);
      return;
    }

    if (!admin) return 'Only the district administrator can control an expedition.';
    if (message.action === 'launch') {
      if (phase !== 'docked' || !controller || !atControls)
        return 'Open the Mission Control console to choose a destination.';
      const { destination } = message;
      if (destination !== 'sea' && destination !== 'space') return 'Choose the sea or space expedition.';
      if (destination === 'space') {
        this.crew.set(id, { ...this.controller!, seat: 0 });
        this.controller = undefined;
      } else if (!this.releaseCrew('hall', boxes, residents))
        return 'Clear the boarding area before launching.';
      this.state.destination = destination;
      this.state.course =
        destination === 'space' ? EXPEDITION_PORTS.find((body) => body.id === message.course)?.id : undefined;
      if (destination === 'space') this.state.vessel = expeditionSpaceDeparture(0, this.state.course);
      this.transition('departing', now, EXPEDITION_DEPARTURE_MS[destination]);
      return;
    }
    if (message.action === 'dive') {
      if (phase !== 'sea-docked' || rider?.seat !== 0)
        return 'Board the submarine pilot seat at the hatch before diving.';
      this.transition('submerging', now, EXPEDITION_DIVE_MS);
      return;
    }
    if (message.action === 'return') {
      const canAbortLaunch = controller && phase === 'departing';
      if (
        !canAbortLaunch &&
        (rider?.seat !== 0 || (phase !== 'departing' && phase !== 'submerging' && phase !== 'exploring'))
      )
        return 'The seated pilot can return an active vessel.';
      this.returnVessel(now);
      return;
    }
    if (message.action === 'home') {
      if (phase !== 'sea-docked' || !controller || !atControls)
        return 'Surface and return to Mission Control to lift the district home.';
      if (!this.releaseCrew('hatch', boxes, residents))
        return 'Clear the hatch exit before lifting the district home.';
      this.transition('returning', now, EXPEDITION_RETURN_MS);
    }
  }

  private exit(
    player: Player,
    location: Location,
    boxes: readonly Box[],
    residents: ReadonlyMap<string, Player>,
  ): boolean {
    const point = exits[location];
    for (let radius = 0; radius <= 13; radius += 1) {
      const samples = radius === 0 ? 1 : Math.ceil(radius * Math.PI * 2);
      for (let index = 0; index < samples; index++) {
        const turn = (index * Math.PI * 2) / samples;
        const candidate = {
          ...point,
          x: point.x + radius * Math.cos(turn),
          z: point.z + radius * Math.sin(turn),
        };
        if (
          !worldDeckContains(candidate.x, candidate.z, PLAYER_RADIUS) ||
          boxes.some((box) => overlaps(candidate, box, PLAYER_HEIGHT, PLAYER_RADIUS))
        )
          continue;
        let occupied = false;
        for (const other of residents.values()) {
          if (other.id === player.id || this.aboard(other.id) || Math.abs(other.y - candidate.y) > 1.4)
            continue;
          if (Math.hypot(other.x - candidate.x, other.z - candidate.z) >= 0.85) continue;
          occupied = true;
          break;
        }
        if (occupied) continue;
        Object.assign(stopped(player), candidate);
        return true;
      }
    }
    return false;
  }

  private releaseCrew(
    location: Location,
    boxes: readonly Box[],
    residents: ReadonlyMap<string, Player>,
    released?: Set<string>,
  ): boolean {
    let clear = true;
    for (const [id, { player }] of this.crew) {
      if (!this.exit(player, location, boxes, residents)) {
        clear = false;
        continue;
      }
      this.crew.delete(id);
      released?.add(id);
    }
    return clear;
  }

  step(
    dt: number,
    now: number,
    boxes: readonly Box[],
    residents: ReadonlyMap<string, Player>,
  ): Set<string> | undefined {
    if (this.controller?.player.deadUntil || (this.controller?.player.arrestedUntil ?? 0) > now)
      this.disconnect(this.controller!.player.id, now);
    for (const { player } of this.crew.values()) {
      if (player.deadUntil || player.arrestedUntil > now) this.disconnect(player.id, now);
    }
    const { phase, phaseStartedAt, phaseEndsAt, destination } = this.state;
    if (phaseEndsAt !== null) {
      if (now >= phaseEndsAt) return this.finish(now, boxes, residents);
      else {
        const progress = cap((now - phaseStartedAt) / (phaseEndsAt - phaseStartedAt), 0, 1);
        this.animateTransition(phase, destination, progress);
      }
    } else if (phase === 'exploring' && destination) {
      this.move(destination, cap(dt, 0, 0.1), now);
    }
  }

  private animateTransition(
    phase: ExpeditionPhase,
    destination: ExpeditionView['destination'],
    progress: number,
  ): void {
    const ease = progress * progress * (3 - 2 * progress);
    if (destination === 'space' && phase === 'departing') {
      const next = expeditionSpaceDeparture(progress, this.state.course);
      if (expeditionSpacePathClear(this.state.vessel, next)) this.state.vessel = next;
      return;
    }
    if (destination === 'space' && phase === 'returning') {
      const rail = this.returnRail;
      const span = (a: Vec3, b: Vec3) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      let remaining = ease * rail.reduce((sum, b, i) => sum + (i ? span(rail[i - 1], b) : 0), 0);
      for (let i = 1; i < rail.length; i++) {
        const a = rail[i - 1],
          b = rail[i],
          length = span(a, b);
        if (length > 0 && (remaining <= length || i === rail.length - 1)) {
          const t = cap(remaining / length, 0, 1);
          const heading =
            Math.hypot(b.x - a.x, b.z - a.z) > 0.001
              ? Math.atan2(b.x - a.x, b.z - a.z)
              : this.state.vessel.heading;
          this.state.vessel = {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            z: a.z + (b.z - a.z) * t,
            heading,
            speed: 18 * (1 - ease),
            verticalSpeed: 0,
          };
          break;
        }
        remaining -= length;
      }
      return;
    }
    const travel = phase === 'submerging' && destination === 'sea';
    const goal = travel && destination ? EXPEDITION_TRAVEL[destination].y : 0;
    const pose = {
      x: this.origin.x * (1 - ease),
      y: this.origin.y + (goal - this.origin.y) * ease,
      z: this.origin.z * (1 - ease),
      heading: this.origin.heading * (1 - ease),
      speed: this.origin.speed * (1 - ease),
      verticalSpeed: this.origin.verticalSpeed * (1 - ease),
    };
    if (destination === 'space' && !expeditionSpacePathClear(this.state.vessel, pose)) {
      this.state.vessel.speed = this.state.vessel.verticalSpeed = 0;
      return;
    }
    this.state.vessel = pose;
  }

  private finish(
    now: number,
    boxes: readonly Box[],
    residents: ReadonlyMap<string, Player>,
  ): Set<string> | undefined {
    const { phase, destination } = this.state;
    this.state.vessel = dockedPose();
    if (phase === 'departing' && destination === 'sea') {
      this.state.mode = 'sea';
      this.transition('sea-docked', now);
    } else if ((phase === 'departing' || phase === 'submerging') && destination) {
      this.state.mode = destination;
      if (destination === 'space') this.state.vessel = expeditionSpaceDeparture(1, this.state.course);
      else this.state.vessel.y = EXPEDITION_TRAVEL[destination].y;
      this.transition('exploring', now);
    } else if (phase === 'surfacing') {
      this.transition('sea-docked', now);
      const released = new Set<string>();
      this.releaseCrew('hatch', boxes, residents, released);
      return released;
    } else if (phase === 'returning') {
      this.state.mode = 'home';
      this.state.destination = null;
      this.state.course = undefined;
      this.transition('docked', now);
      const released = new Set<string>();
      this.releaseCrew('hall', boxes, residents, released);
      return released;
    }
  }

  private move(destination: NonNullable<ExpeditionView['destination']>, dt: number, now: number): void {
    const limits = EXPEDITION_TRAVEL[destination];
    const vessel = this.state.vessel;
    const input = this.input && now - this.input.at < 500 ? this.input : undefined;
    const update = (value: number, target: number, rate: number) =>
      value + cap(target - value, -rate * dt, rate * dt);
    vessel.speed = update(vessel.speed, (input?.forward ?? 0) * limits.speed, limits.speed * 1.35);
    vessel.verticalSpeed = update(
      vessel.verticalSpeed,
      (input?.vertical ?? 0) * limits.verticalSpeed,
      limits.verticalSpeed * 1.6,
    );
    vessel.heading += (input?.turn ?? 0) * (destination === 'space' ? 1.3 : 0.88) * dt;
    vessel.heading = Math.atan2(Math.sin(vessel.heading), Math.cos(vessel.heading));
    const x = vessel.x + Math.sin(vessel.heading) * vessel.speed * dt;
    const z = vessel.z + Math.cos(vessel.heading) * vessel.speed * dt;
    const y = vessel.y + vessel.verticalSpeed * dt;
    const insideRange = Math.hypot(x, z) <= limits.range;
    const minimumY =
      destination === 'sea'
        ? expeditionDiveMinimum(insideRange ? x : vessel.x, insideRange ? z : vessel.z)
        : limits.minimumY;
    const next = {
      x: insideRange ? x : vessel.x,
      y: cap(y, minimumY, limits.maximumY),
      z: insideRange ? z : vessel.z,
    };
    if (destination === 'space' && !expeditionSpacePathClear(vessel, next)) {
      vessel.speed = vessel.verticalSpeed = 0;
      return;
    }
    Object.assign(vessel, next);
    if (!insideRange) vessel.speed = 0;
    if (next.y !== y) vessel.verticalSpeed = 0;
  }
}
