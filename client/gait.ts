// A full cycle is two steps. Drive it by distance so network snapshot frequency
// does not change cadence. Stance travels backwards; the lifted leg recovers forwards.
export const TAU = Math.PI * 2;
const ramp = (v: number) => Math.max(0, Math.min(1, v));
export const runBlend = (speed: number) => {
  const t = ramp((speed - 3.75) / 2.3);
  return t * t * (3 - 2 * t);
};
export type WalkStyle = { pace: number; reach: number; arm: number; sway: number; seed: number };
const styles = [
  { pace: 0.95, reach: 1.04, arm: 0.80, sway: 1.1 },
  { pace: 1.10, reach: 0.91, arm: 1.10, sway: 0.72 },
  { pace: 1.00, reach: 1.00, arm: 0.96, sway: 0.84 },
] as const;
export function walkStyle(id: string): WalkStyle {
  let seed = 7;
  for (let i = 0; i < id.length; i++) seed = (Math.imul(seed, 31) + id.charCodeAt(i)) >>> 0;
  return { ...styles[seed % styles.length], seed: (seed % 997) / 997 * TAU };
}
export function cyclePerMetre(speed: number, crouch: number, style: WalkStyle): number {
  // Longer steps at speed; shorter steps while crouching.
  return TAU * style.pace / (1.30 + 0.24 * Math.min(4, speed) + 0.66 * runBlend(speed) - 0.41 * crouch);
}
export function footTravel(phase: number): number {
  const t = ((phase / TAU) % 1 + 1) % 1;
  const half = t < 0.5 ? 2 * t : 2 * t - 1;
  // Nearly linear support stroke, with eased reversal at heel strike and toe-off.
  const stroke = 0.73 * half + 0.27 * half * half * (3 - 2 * half);
  return t < 0.5 ? 1 - 2 * stroke : -1 + 2 * stroke;
}
