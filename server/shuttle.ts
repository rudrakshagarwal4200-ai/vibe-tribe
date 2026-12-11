import {
  findLanding,
  landingClear,
  SHUTTLE_ALTITUDE,
  SHUTTLE_CLIMB_SPEED,
  SHUTTLE_SPEED,
  SHUTTLE_STOPS,
  shuttleBoardRange,
  shuttleHome,
  type ShuttleClientMessage,
  type ShuttlePermit,
  type ShuttleView,
} from '../shared/shuttle.ts';
import { insideBuilding } from '../shared/map.ts';
import type { Box, Player, Vec3 } from '../shared/types.ts';
import { ShowcaseShuttle } from './showcase-shuttle.ts';
import { privateLeg, sampleLeg } from '../shared/shuttle-flight.ts';

interface Craft {
  view: ShuttleView;
  home: NonNullable<ReturnType<typeof shuttleHome>>;
  path: Vec3[];
  readyUntil: number;
  rider?: Player;
  safePosition?: Vec3;
  retiring?: boolean;
  bearing?: number;
}

const READY_MS = 90_000;
const cruiseSpeed = (from: Vec3, to: Vec3) =>
  Math.abs(to.y - from.y) > 0.05 ? SHUTTLE_CLIMB_SPEED : SHUTTLE_SPEED;

export class ShuttleFleet {
  private craft = new Map<string, Craft>();
  private showcase = new ShowcaseShuttle();

  sync(permits: readonly ShuttlePermit[]): void {
    const active = new Map(permits.map((permit) => [permit.owner, permit.house]));
    for (const [owner, craft] of this.craft) {
      if (active.get(owner) === craft.view.house) {
        craft.retiring = false;
        continue;
      }
      if (craft.view.phase === 'flying' && craft.rider) craft.retiring = true;
      else this.craft.delete(owner);
    }
    for (const permit of permits) {
      if (this.craft.has(permit.owner)) continue;
      const home = shuttleHome(permit.house);
      if (home)
        this.craft.set(permit.owner, {
          view: { ...permit, ...home.hover, phase: 'parked', heading: home.heading, destination: null },
          home,
          path: [],
          readyUntil: 0,
        });
    }
  }

  views(): ShuttleView[] {
    return [...[...this.craft.values()].map(({ view }) => ({ ...view })), this.showcase.state()];
  }

  aboard(id: string): boolean {
    return this.showcase.riders.has(id) || !!this.craft.get(id)?.rider;
  }

  safePosition(id: string): Vec3 | undefined {
    return this.showcase.riders.has(id) ? this.showcase.safePosition() : this.craft.get(id)?.safePosition;
  }

  disconnect(id: string): void {
    this.showcase.riders.delete(id);
    const craft = this.craft.get(id);
    if (!craft) return;
    if (craft.retiring) this.craft.delete(id);
    else this.returnHome(craft);
  }

  handle(
    player: Player,
    message: ShuttleClientMessage,
    boxes: readonly Box[],
    now = Date.now(),
  ): string | undefined {
    const craft = this.craft.get(player.id);
    if (message.action === 'showcase') {
      if (craft?.rider) return 'Step out of your private shuttle first.';
      return this.showcase.use(player, now);
    }
    if (this.showcase.riders.has(player.id)) return;
    if (!craft || craft.retiring) return 'Buy a launch pad for a house you own first.';
    if (player.deadUntil || player.arrestedUntil || player.vehicle)
      return 'Exit your vehicle and stand outdoors to use the shuttle.';
    const { view } = craft;
    if (message.action === 'call') {
      if (view.phase !== 'parked' && view.phase !== 'returning') return;
      if (!player.grounded || Math.abs(player.y) > 0.55 || insideBuilding(player))
        return 'Step outside at ground level to call the shuttle.';
      const pickup = findLanding(player, boxes, 12);
      if (!pickup) return 'Move to an open area to call your shuttle.';
      this.route(craft, pickup, 'calling');
    } else if (message.action === 'board') {
      if (view.phase !== 'ready' || !player.grounded || !shuttleBoardRange(player, view)) {
        return 'Walk onto the shuttle to board.';
      }
      if (!landingClear(view.x, view.z, boxes)) return 'The pickup area is blocked.';
      craft.rider = player;
      craft.safePosition = { x: player.x, y: player.y, z: player.z };
      player.vx = player.vy = player.vz = 0;
      player.crouch = false;
      player.emote = null;
      view.phase = 'boarded';
    } else if (message.action === 'choose') {
      if (view.phase !== 'boarded' || craft.rider !== player)
        return 'Board your shuttle before choosing a destination.';
      const stop = SHUTTLE_STOPS.find(({ id }) => id === message.destination);
      if (!stop) return 'Choose a listed destination.';
      const landing = findLanding(stop.anchor, boxes, 36);
      if (!landing) return 'No clear outdoor landing is available there.';
      view.destination = stop.id;
      this.route(craft, landing, 'flying');
    } else if (message.action === 'cancel' && view.phase !== 'flying' && view.phase !== 'parked') {
      this.returnHome(craft);
    }
  }

  step(dt: number, now: number, boxes: readonly Box[]): Set<string> {
    const carried = new Set<string>();
    this.showcase.step(now, carried);
    for (const [owner, craft] of this.craft) {
      const { view, rider } = craft;
      if (rider) carried.add(rider.id);
      if (view.phase === 'ready' && craft.readyUntil <= now) this.returnHome(craft);
      if (craft.path.length === 0) continue;
      const landing = craft.path.at(-1);
      if (landing?.y === 0 && craft.path.length === 1 && !landingClear(landing.x, landing.z, boxes)) {
        const alternate =
          findLanding(landing, boxes, 24) ??
          (craft.safePosition && findLanding(craft.safePosition, boxes, 12));
        if (!alternate) {
          if (!rider) this.returnHome(craft);
          else {
            view.leg = undefined;
            view.departedAt = view.arrivesAt = undefined;
          }
          continue;
        }
        this.route(craft, alternate, view.phase);
      }
      const previous = { x: view.x, y: view.y, z: view.z };
      this.move(craft, dt, now);
      if (rider) {
        rider.x += view.x - previous.x;
        rider.y += view.y - previous.y;
        rider.z += view.z - previous.z;
        rider.vx = rider.vy = rider.vz = 0;
        rider.grounded = view.y <= 0.02;
      }
      if (craft.path.length) continue;
      view.leg = undefined;
      view.departedAt = view.arrivesAt = undefined;
      if (view.phase === 'returning') {
        view.phase = 'parked';
        view.heading = craft.home.heading;
      } else if (view.phase === 'calling' || view.phase === 'flying') {
        craft.rider = undefined;
        craft.safePosition = undefined;
        view.destination = null;
        view.phase = 'ready';
        craft.readyUntil = now + (rider ? 18_000 : READY_MS);
        if (craft.retiring) this.craft.delete(owner);
      }
    }
    return carried;
  }

  private returnHome(craft: Craft): void {
    craft.rider = undefined;
    craft.safePosition = undefined;
    craft.view.destination = null;
    this.route(craft, craft.home.hover, 'returning');
  }

  private route(craft: Craft, destination: Vec3, phase: ShuttleView['phase']): void {
    const { view } = craft;
    craft.view.phase = phase;
    view.leg = undefined;
    view.departedAt = view.arrivesAt = undefined;
    const horizontal = Math.hypot(destination.x - view.x, destination.z - view.z);
    craft.bearing =
      horizontal < 0.05 ? undefined : Math.atan2(destination.x - view.x, destination.z - view.z);
    craft.path =
      horizontal < 0.05
        ? [destination]
        : [
            { x: view.x, y: SHUTTLE_ALTITUDE, z: view.z },
            { ...destination, y: SHUTTLE_ALTITUDE },
            destination,
          ];
  }

  private move(craft: Craft, dt: number, now: number): void {
    const { view } = craft;
    let start = now - dt * 1000;
    if (view.departedAt === undefined) {
      view.departedAt = start;
      let eta = start;
      let from: Vec3 = view;
      for (const waypoint of craft.path) {
        eta += privateLeg(from, waypoint, eta, cruiseSpeed(from, waypoint)).duration;
        from = waypoint;
      }
      view.arrivesAt = eta;
    }
    while (craft.path.length) {
      const target = craft.path[0];
      const leg = (view.leg ??= privateLeg(view, target, start, cruiseSpeed(view, target)));
      sampleLeg(leg, now, view);
      const bearing =
        view.phase === 'returning' && craft.path.length === 1 ? craft.home.heading : craft.bearing;
      if (bearing !== undefined) {
        const turn = bearing - view.heading;
        view.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-2.2 * dt));
      }
      if (now < leg.start + leg.duration) break;
      start = leg.start + leg.duration;
      craft.path.shift();
      view.leg = undefined;
    }
  }
}
