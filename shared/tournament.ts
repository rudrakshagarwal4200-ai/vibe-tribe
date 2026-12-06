import type { ArenaInput } from './arena-clash/combat.js';

export const ARENA_STYLES = [
  { id: 'volt', name: 'Balanced' },
  { id: 'drift', name: 'Mobility' },
  { id: 'onyx', name: 'Counter' },
] as const;

export type TournamentCommand = { type: 'tournament' } & (
  { action: 'queue'; style: string } | { action: 'leave' } | { action: 'input'; keys: Partial<ArenaInput> }
);

export type TournamentView =
  | { type: 'tournament-state'; phase: 'idle' | 'queued' }
  | {
      type: 'tournament-match';
      phase: 'ready' | 'fight' | 'roundOver' | 'over';
      time: number;
      names: string[];
      hp: number[];
      meter: number[];
      winner: number | null;
    };
