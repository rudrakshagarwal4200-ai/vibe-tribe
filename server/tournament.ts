import {
  createMatch,
  emptyInput,
  STEP,
  tickMatch,
  type ArenaFighter,
  type ArenaInput,
  type ArenaMatch,
} from '../shared/arena-clash/combat.js';
import { ARENA, atVenue } from '../shared/island-venues.ts';
import { ARENA_STYLES, type TournamentCommand } from '../shared/tournament.ts';
import type { Player } from '../shared/types.ts';
import type { Game } from './game.ts';

type Entry = { id: string; style: string };
type Bout = {
  entrants: [Player, Player];
  simulation: ArenaMatch;
  keys: [ArenaInput, ArenaInput];
  lastSend: number;
  elapsed: number;
  end: number;
};

export class Tournament {
  private waiting?: Entry;
  private bout?: Bout;

  constructor(private readonly game: Game) {}

  handle(player: Player, msg: TournamentCommand): void {
    const index = this.bout?.entrants.findIndex(({ id }) => id === player.id) ?? -1;
    if (msg.action === 'input') {
      if (!this.bout || index === -1 || !msg.keys || typeof msg.keys !== 'object') return;
      const keys = emptyInput();
      for (const key of ['up', 'down', 'punch', 'kick', 'super', 'power'] as const)
        keys[key] = msg.keys[key] === true;
      keys.move = msg.keys.move === 1 ? 1 : msg.keys.move === -1 ? -1 : 0;
      this.bout.keys[index] = keys;
      return;
    }
    if (msg.action === 'leave') return this.leave(player.id);
    if (msg.action !== 'queue' || index !== -1 || this.waiting?.id === player.id) return;
    if (!this.eligible(player) || !ARENA_STYLES.some(({ id }) => id === msg.style)) return;
    if (this.bout) {
      this.game.onEvent(
        { type: 'notice', text: 'A match is underway. Queue when the ring clears.' },
        player.id,
      );
      return;
    }
    const opponent = this.waiting && this.game.players.get(this.waiting.id);
    if (opponent && this.eligible(opponent)) {
      this.bout = {
        entrants: [opponent, player],
        simulation: createMatch({
          ids: [this.waiting!.style, msg.style],
          stage: 'relay',
          mode: 'online',
          rule: { seconds: 45, wins: 1 },
        }),
        keys: [emptyInput(), emptyInput()],
        lastSend: -Infinity,
        elapsed: 0,
        end: 0,
      };
      this.waiting = undefined;
      this.update(0, this.game.now());
    } else {
      if (this.waiting) this.leave(this.waiting.id);
      this.waiting = { id: player.id, style: msg.style };
      this.game.onEvent({ type: 'tournament-state', phase: 'queued' }, player.id);
    }
  }

  fighting(id: string): boolean {
    return this.bout?.entrants.some((player) => player.id === id) ?? false;
  }

  leave(id: string): void {
    if (this.waiting?.id === id) {
      this.waiting = undefined;
      this.game.onEvent({ type: 'tournament-state', phase: 'idle' }, id);
    }
    if (this.fighting(id)) this.finish();
  }

  update(dt: number, now: number): void {
    if (this.waiting) {
      const player = this.game.players.get(this.waiting.id);
      if (!player || !this.eligible(player)) this.leave(this.waiting.id);
    }
    const bout = this.bout;
    if (!bout) return;
    bout.elapsed += dt;
    while (bout.elapsed + 0.000001 >= STEP) {
      bout.elapsed -= STEP;
      tickMatch(bout.simulation, bout.keys);
    }
    const { phase, time, fighters, winner } = bout.simulation;
    fighters.forEach((fighter, index) => this.pose(bout.entrants[index], fighter));
    if (phase === 'over') {
      if (!bout.end) bout.end = now + 5000;
      if (now >= bout.end) return this.finish();
    }
    if (now - bout.lastSend < 95) return;
    bout.lastSend = now;
    for (const { id } of bout.entrants)
      this.game.onEvent(
        {
          type: 'tournament-match',
          phase,
          time: Math.ceil(time),
          hp: fighters.map(({ hp }) => hp),
          meter: fighters.map(({ meter }) => meter),
          names: bout.entrants.map(({ name }) => name),
          winner,
        },
        id,
      );
  }

  private eligible(player: Player): boolean {
    return !player.deadUntil && !player.vehicle && atVenue(player, ARENA) && player.y <= 0.5;
  }

  private pose(player: Player, fighter: ArenaFighter) {
    Object.assign(player, {
      x: ARENA.x + fighter.x * 0.66,
      y: fighter.y + 0.135,
      z: ARENA.z,
      vx: fighter.move,
      vy: fighter.vy,
      vz: 0,
      yaw: (-fighter.face * Math.PI) / 2,
      pitch: 0,
      grounded: fighter.y === 0,
      crouch: fighter.crouch,
      arenaPose: fighter.attack ? 1 : fighter.block ? 2 : 0,
    });
  }

  private finish() {
    const bout = this.bout;
    this.bout = undefined;
    bout?.entrants.forEach((player, index) => {
      Object.assign(player, {
        x: ARENA.x + (index ? 3.3 : -3.3),
        y: 0.08,
        z: ARENA.z + 5.8,
        crouch: false,
        vy: 0,
        arenaPose: 0,
      });
      this.game.onEvent({ type: 'tournament-state', phase: 'idle' }, player.id);
    });
  }
}
