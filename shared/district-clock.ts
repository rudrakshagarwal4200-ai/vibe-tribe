export interface DistrictClock {
  dawn: number;
  previousDawn?: number;
  changedAt?: number;
}

export const DAYLIGHT_MS = 20 * 60 * 1000;
const CYCLE_MS = 2 * DAYLIGHT_MS;
const FADE_MS = 8000;

const wrap = (phase: number) => phase - Math.floor(phase);

export function districtPhase(clock: DistrictClock, now: number): number {
  const next = wrap((now - clock.dawn) / CYCLE_MS);
  if (clock.previousDawn === undefined || clock.changedAt === undefined) return next;
  const progress = Math.max(0, Math.min(1, (now - clock.changedAt) / FADE_MS));
  if (progress === 1) return next;
  const previous = wrap((now - clock.previousDawn) / CYCLE_MS);
  const delta = wrap(next - previous + 0.5) - 0.5;
  return wrap(previous + delta * progress * progress * (3 - 2 * progress));
}

export function moveDistrictClock(clock: DistrictClock, now: number, mode: 'day' | 'night'): DistrictClock {
  return {
    dawn: now - (mode === 'day' ? 0 : DAYLIGHT_MS),
    previousDawn: now - districtPhase(clock, now) * CYCLE_MS,
    changedAt: now,
  };
}
