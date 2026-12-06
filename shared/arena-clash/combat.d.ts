export interface ArenaInput {
  move: number;
  up: boolean;
  down: boolean;
  punch: boolean;
  kick: boolean;
  grab: boolean;
  super: boolean;
  style: boolean;
  power: boolean;
}

export interface ArenaFighter {
  x: number;
  y: number;
  vy: number;
  face: number;
  hp: number;
  meter: number;
  wins: number;
  move: number;
  crouch: boolean;
  block: boolean;
  attack: { key: string; time: number } | null;
}

export interface ArenaMatch {
  fighters: ArenaFighter[];
  phase: 'ready' | 'fight' | 'roundOver' | 'over';
  round: number;
  time: number;
  winner: number | null;
}

export const STEP: number;
export function emptyInput(): ArenaInput;
export function createMatch(config: {
  ids: string[];
  stage: string;
  mode: 'online';
  rule: { seconds: number; wins: number };
}): ArenaMatch;
export function tickMatch(match: ArenaMatch, inputs: ArenaInput[], dt?: number): void;
