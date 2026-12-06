import type { Vec3 } from './types.ts';

export const THEATER_SITE = { x: -209, y: 0, z: 19, width: 27, depth: 19, screenZ: 11.82 } as const;
export const THEATER_MAX_VIEWERS = 8;
export const THEATER_MAX_SDP = 6600;
export const THEATER_MAX_ICE = 1400;

export function insideTheater(position: Vec3): boolean {
  const { x, y, z, width, depth } = THEATER_SITE;
  return (
    Math.abs(position.x - x) < width / 2 &&
    Math.abs(position.z - z) < depth / 2 &&
    position.y >= y - 0.4 &&
    position.y < y + 5.5
  );
}

export type TheaterSignal =
  | { kind: 'offer' | 'answer'; sdp: string }
  | { kind: 'ice'; candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };

export type TheaterClientMessage = { type: 'theater' } & (
  | { action: 'watch' | 'leave' | 'start' | 'stop' }
  | { action: 'signal'; session: string; peer: string; signal: TheaterSignal }
);

export type TheaterServerMessage =
  | { type: 'theater-state'; session: string | null; watching: boolean; hosting: boolean; error?: string }
  | { type: 'theater-peer'; session: string; peer: string; joined: boolean }
  | { type: 'theater-signal'; session: string; peer: string; signal: TheaterSignal };
