import { atVenue } from '../shared/island-venues.ts';
import { rayBox } from '../shared/movement.ts';
import { showcaseRoom, type BRAND_ROOMS } from '../shared/showcase.ts';
import type { Box, Vec3 } from '../shared/types.ts';
import {
  studioPlacement,
  type StudioApp,
  type StudioClientMessage,
  type StudioRoom,
  type StudioServerMessage,
  type StudioSlot,
} from '../shared/vibe-studio.ts';
import type { AimTarget } from './ui.ts';

type Room = (typeof BRAND_ROOMS)[number];
type Result = Extract<StudioServerMessage, { type: 'studio-result' }>;
interface Station {
  id: string;
  room: Room;
  revision: string;
  slot: StudioSlot;
  app: StudioApp;
  label: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
}
type Pending = { key: string; revision: string; at: number };

/** World-space controls for the actual published terminal at a Studio slot. Reading the HUD
 * or walking past a counter never sends a vote or registers a visit. */
export class ShowcaseTerminals {
  private readonly stations = new Map<string, Station>();
  private readonly readings = new Map<string, string>();
  private readonly pending = new Map<number, Pending>();
  private preview?: string;
  private next = 0;
  private lastSent = -Infinity;

  constructor(
    private readonly send: (msg: StudioClientMessage) => void,
    private readonly notice: (text: string) => void,
  ) {}

  setRooms(rooms: readonly StudioRoom[]): void {
    const current = new Map<string, Station>();
    for (const published of rooms) {
      const room = showcaseRoom(published.house);
      if (!room) continue;
      for (const { slot, app, kind, label } of published.proposal.decor) {
        if (kind !== 'terminal' || !app) continue;
        const p = studioPlacement(room.id, slot)!;
        const nx = Math.sin(p.rotation),
          nz = Math.cos(p.rotation);
        const id = room.id + ':' + slot;
        current.set(id, {
          id,
          room,
          slot,
          app,
          label,
          revision: published.revision,
          nx,
          nz,
          x: p.x + nx * 0.245,
          y: p.y + 1.17,
          z: p.z + nz * 0.245,
        });
        if (this.stations.get(id)?.revision !== published.revision) this.readings.delete(id);
      }
    }
    this.stations.clear();
    for (const [id, station] of current) this.stations.set(id, station);
    for (const old of this.readings.keys()) if (!current.has(old)) this.readings.delete(old);
  }

  setPreviewHouse(house?: string): void {
    this.preview = house;
  }

  target(
    feet: Vec3,
    eye: Vec3,
    dir: Vec3,
    occlusionRange = Infinity,
    lens: Vec3 = eye,
    solids: readonly Box[] = [],
  ): AimTarget | undefined {
    let nearest = Infinity,
      pick: Station | undefined;
    for (const station of this.stations.values()) {
      const s = station;
      if (this.preview === s.room.id || !atVenue(feet, s.room, -0.2)) continue;
      // Interaction range is enforced server-side from the player's eyes to the stand's center.
      if (Math.hypot(feet.x - (s.x - s.nx * 0.245), feet.y + 1.5 - s.y, feet.z - (s.z - s.nz * 0.245)) > 3.35)
        continue;
      const denom = dir.x * s.nx + dir.z * s.nz;
      if (denom >= -0.12 || (eye.x - s.x) * s.nx + (eye.z - s.z) * s.nz <= 0) continue;
      // Use the visible reticle even when the follow camera is behind the visitor.
      const t = ((s.x - lens.x) * s.nx + (s.z - lens.z) * s.nz) / denom;
      if (t < 0 || t > nearest) continue;
      const x = lens.x + dir.x * t,
        y = lens.y + dir.y * t,
        z = lens.z + dir.z * t;
      if (Math.abs((x - s.x) * s.nz - (z - s.z) * s.nx) > 0.45 || Math.abs(y - s.y) > 0.4) continue;
      const dx = x - eye.x,
        dy = y - eye.y,
        dz = z - eye.z,
        distance = Math.hypot(dx, dy, dz);
      if (distance < 0.01 || distance > Math.min(3.48, occlusionRange + 0.012)) continue;
      const sight = { x: dx / distance, y: dy / distance, z: dz / distance };
      if (solids.some((box) => rayBox(eye, sight, box, distance - 0.02) !== null)) continue;
      nearest = t;
      pick = s;
    }
    if (!pick) return;
    const { app, id, label } = pick;
    const tally = this.readings.get(id);
    return {
      kind: 'showcase-terminal',
      id,
      title:
        label ||
        (app.kind === 'poll' ? 'Visitor poll' : app.kind === 'counter' ? 'Guestbook' : 'Project note'),
      detail: app.kind === 'note' ? 'A note from the curator' : app.text + (tally ? '  ·  ' + tally : ''),
      hint:
        app.kind === 'poll'
          ? `E · ${app.options[0]}    Shift+E · ${app.options[1]}`
          : app.kind === 'counter'
            ? 'E · Sign guestbook'
            : 'E · Read note',
    };
  }

  activate(target: AimTarget, alternate = false): boolean {
    if (target.kind !== 'showcase-terminal') return false;
    const s = this.stations.get(target.id);
    if (!s || this.preview === s.room.id) return true;
    const now = performance.now();
    for (const [ticket, job] of this.pending) if (now - job.at >= 5000) this.pending.delete(ticket);
    if (now - this.lastSent < 240 || [...this.pending.values()].some(({ key }) => key === s.id)) return true;
    this.lastSent = now;
    this.next = this.next >= 0x7ffffffe ? 1 : this.next + 1;
    this.pending.set(this.next, { key: s.id, revision: s.revision, at: now });
    this.send({
      type: 'studio',
      action: 'run-app',
      house: s.room.id,
      prop: s.slot,
      revision: s.revision,
      terminalRequest: this.next,
      ...(s.app.kind === 'poll' ? { input: alternate ? 1 : 0 } : {}),
    });
    return true;
  }

  receive(msg: StudioServerMessage): boolean {
    if (msg.type !== 'studio-result' || msg.action !== 'run-app' || msg.terminalRequest === undefined)
      return false;
    const ticket = msg.terminalRequest,
      job = this.pending.get(ticket);
    this.pending.delete(ticket);
    if (!job) return true;
    const s = this.stations.get(job.key);
    if (!s || s.revision !== job.revision || msg.house !== s.room.id || this.preview === s.room.id)
      return true;
    if (!msg.ok || !msg.app) {
      this.notice(msg.message);
      return true;
    }
    this.feedback(s, msg.app);
    return true;
  }

  private feedback(s: Station, app: NonNullable<Result['app']>): void {
    if (app.kind === 'note') {
      this.notice(app.text);
      return;
    }
    if (app.kind === 'counter') {
      const count = `${app.count} ${app.count === 1 ? 'visitor' : 'visitors'}`;
      this.readings.set(s.id, count);
      this.notice(`${app.text} · ${count}. Your visit is counted once.`);
      return;
    }
    const [a, b] = app.votes;
    const count = `${app.options[0]}: ${a} · ${app.options[1]}: ${b}`;
    this.readings.set(s.id, count);
    this.notice(app.selected === undefined ? count : `Your vote: ${app.options[app.selected]}. ${count}`);
  }

  reset(): void {
    this.stations.clear();
    this.readings.clear();
    this.pending.clear();
    this.preview = undefined;
    this.lastSent = -Infinity;
  }
}
