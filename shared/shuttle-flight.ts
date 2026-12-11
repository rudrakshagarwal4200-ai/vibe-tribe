import type { Vec3 } from './types.ts';

/** A single collision-cleared straight leg on the authority's millisecond clock. */
export interface ShuttleLeg {
  from: Vec3;
  to: Vec3;
  start: number;
  duration: number;
  ramp: number;
}

export const LIFT_BOARD_MS = 1600;
export const LIFT_TRAVEL_MS = 7000;
export const LIFT_ALIGHT_MS = 1280;
export const LIFT_SEATS = 8;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smoothStep = (x: number) => {
  x = clamp01(x);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

export function makeLeg(from: Vec3, to: Vec3, start: number, duration: number, ramp: number): ShuttleLeg {
  return {
    from: { x: from.x, y: from.y, z: from.z },
    to: { x: to.x, y: to.y, z: to.z },
    start,
    duration,
    ramp: Math.min(duration / 2, Math.max(0, ramp)),
  };
}

// Integrating a raised-cosine speed envelope gives a continuous acceleration at both
// ends and where it meets cruise. Its cruise speed is distance / (duration - ramp).
export function legProgress(leg: ShuttleLeg, now: number): number {
  const t = now - leg.start;
  const { ramp, duration } = leg;
  if (t <= 0) return 0;
  if (t >= duration) return 1;
  if (ramp === 0) return t / duration;
  const area = duration - ramp;
  if (t < ramp) return (t - (ramp / Math.PI) * Math.sin((Math.PI * t) / ramp)) / (2 * area);
  if (t > duration - ramp) {
    const left = duration - t;
    return 1 - (left - (ramp / Math.PI) * Math.sin((Math.PI * left) / ramp)) / (2 * area);
  }
  return (t - ramp / 2) / area;
}

export function sampleLeg<T extends Vec3>(leg: ShuttleLeg, now: number, out: T): T {
  const t = legProgress(leg, now);
  out.x = leg.from.x + (leg.to.x - leg.from.x) * t;
  out.y = leg.from.y + (leg.to.y - leg.from.y) * t;
  out.z = leg.from.z + (leg.to.z - leg.from.z) * t;
  return out;
}

export function privateLeg(from: Vec3, to: Vec3, start: number, speed: number): ShuttleLeg {
  const cruise = (1000 * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)) / speed;
  const ramp = Math.min(Math.max(540, (1000 * speed) / 6), cruise);
  return makeLeg(from, to, start, Math.max(1, cruise + ramp), ramp);
}

/** All eight standing places keep their indices while fellow passengers leave.
 * At arrival the deck stays still while the group walks off onto the north apron. */
export function liftSeat<T extends Vec3>(center: Vec3, seat: number, alight: number, out: T): T {
  const column = (seat % 4) - 1.5;
  const row = seat < 4 ? 0 : 1;
  const t = smoothStep(alight);
  // File through the twin doors, then spread out beyond the boarding bridge.
  const throughDoor = Math.sin(Math.PI * t);
  out.x = center.x + column * (0.51 + 0.39 * t - 0.31 * throughDoor * throughDoor);
  out.y = center.y;
  out.z = center.z + (row ? 0.48 : -0.42) * (1 - t) - (3.4 + row * 0.75) * t;
  return out;
}
