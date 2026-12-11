import { EYE_HEIGHT, PLAYER_HEIGHT, PLAYER_RADIUS } from './catalog.ts';
import { insideBuilding, MAP_BOUND } from './map.ts';
import { WORLD_EXTENT, worldDeckContains } from './sky-district.ts';
import { onShowcase } from './showcase.ts';
import type { Box, Input, Motion, Vec3 } from './types.ts';

export const idleInput = (): Input => ({
  seq: 0,
  forward: 0,
  right: 0,
  yaw: 0,
  pitch: 0,
  jump: false,
  sprint: false,
  crouch: false,
});
export function overlaps(p: Vec3, b: Box, height: number, radius = PLAYER_RADIUS): boolean {
  return (
    p.x + radius > b.x - b.w / 2 &&
    p.x - radius < b.x + b.w / 2 &&
    p.z + radius > b.z - b.d / 2 &&
    p.z - radius < b.z + b.d / 2 &&
    p.y + height > b.y - b.h / 2 + 0.015 &&
    p.y < b.y + b.h / 2 - 0.015
  );
}
export const TRIBE_MOVEMENT = { walk: 4.35, sprint: 7.1, indoorSprint: 5.2, acceleration: 19, braking: 24 };
const CROUCH_HEIGHT = 1.15;

/** Advance the movement and return whether the resident is crouched after applying clearance. */
export function movePlayer(p: Motion, input: Input, dt: number, colliders: Box[], skyDistrict = false): boolean {
  const near = colliders.filter(
    (b) => Math.abs(b.x - p.x) < b.w / 2 + 2 && Math.abs(b.z - p.z) < b.d / 2 + 2,
  );
  const crouch = input.crouch || near.some((b) => overlaps(p, b, PLAYER_HEIGHT) && !overlaps(p, b, CROUCH_HEIGHT));
  const height = crouch ? CROUCH_HEIGHT : PLAYER_HEIGHT;
  const accelerate = p.vx !== undefined && p.vz !== undefined;
  const speed = crouch
    ? 2.15
    : !accelerate
      ? input.sprint
        ? 6.7
        : 4.3
      : input.sprint
        ? insideBuilding(p)
          ? TRIBE_MOVEMENT.indoorSprint
          : TRIBE_MOVEMENT.sprint
        : TRIBE_MOVEMENT.walk;
  const n = Math.max(1, Math.hypot(input.forward, input.right));
  const fx = -Math.sin(input.yaw),
    fz = -Math.cos(input.yaw);
  const targetX = ((fx * input.forward + Math.cos(input.yaw) * input.right) / n) * speed;
  const targetZ = ((fz * input.forward - Math.sin(input.yaw) * input.right) / n) * speed;
  let dx = targetX * dt;
  let dz = targetZ * dt;
  if (accelerate) {
    const vx = p.vx ?? 0;
    const vz = p.vz ?? 0;
    const changeX = targetX - vx;
    const changeZ = targetZ - vz;
    const rate =
      Math.hypot(targetX, targetZ) > Math.hypot(vx, vz)
        ? TRIBE_MOVEMENT.acceleration
        : TRIBE_MOVEMENT.braking;
    const blend = Math.min(1, (rate * dt) / Math.max(0.001, Math.hypot(changeX, changeZ)));
    p.vx = vx + changeX * blend;
    p.vz = vz + changeZ * blend;
    dx = p.vx * dt;
    dz = p.vz * dt;
  }
  if (input.jump && p.grounded) {
    p.vy = 5.5;
    p.grounded = false;
  }
  p.vy = Math.max(-30, p.vy - 15.5 * dt);
  const onUpperDeck = skyDistrict && onShowcase(p.x, p.y, p.z);
  for (const [axis, delta] of [
    ['x', dx],
    ['z', dz],
  ] as const) {
    const previous = p[axis];
    const desired = p[axis] + delta;
    p[axis] = desired;
    for (const b of near)
      if (overlaps(p, b, height)) {
        const top = b.y + b.h / 2;
        if (
          p.grounded &&
          top - p.y <= 0.24 &&
          top >= p.y &&
          !near.some((other) => other !== b && overlaps({ ...p, y: top + 0.02 }, other, height))
        ) {
          p.y = top;
          continue;
        }
        const half = (axis === 'x' ? b.w : b.d) / 2;
        if (delta > 0) p[axis] = b[axis] - half - PLAYER_RADIUS - 0.001;
        if (delta < 0) p[axis] = b[axis] + half + PLAYER_RADIUS + 0.001;
      }
    const bound = skyDistrict ? WORLD_EXTENT : MAP_BOUND - 1;
    p[axis] = Math.max(-bound, Math.min(bound, p[axis]));
    if (skyDistrict) {
      const margin = PLAYER_RADIUS + 0.04;
      const walkable = onUpperDeck
        ? onShowcase(p.x, p.y, p.z, margin)
        : worldDeckContains(p.x, p.z, margin);
      if (!walkable) p[axis] = previous;
    }
    if (accelerate && p[axis] !== desired) {
      if (axis === 'x') p.vx = 0;
      else p.vz = 0;
    }
  }
  const oldY = p.y;
  p.y += p.vy * dt;
  p.grounded = false;
  for (const b of near)
    if (overlaps(p, b, height)) {
      if (p.vy <= 0 && oldY >= b.y + b.h / 2 - 0.08) {
        p.y = b.y + b.h / 2;
        p.vy = 0;
        p.grounded = true;
      } else if (p.vy > 0 && oldY + height <= b.y - b.h / 2 + 0.08) {
        p.y = b.y - b.h / 2 - height;
        p.vy = 0;
      }
    }
  if (p.y <= 0) {
    p.y = 0;
    p.vy = 0;
    p.grounded = true;
  }
  return crouch;
}
export function direction(yaw: number, pitch: number): Vec3 {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
}
export function eyes(p: Vec3 & { crouch?: boolean }): Vec3 {
  return { x: p.x, y: p.y + (p.crouch ? 1.02 : EYE_HEIGHT), z: p.z };
}
export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
export function rayBox(origin: Vec3, dir: Vec3, box: Box, range = Infinity): number | null {
  let min = 0,
    max = range;
  for (const [axis, size] of [
    ['x', 'w'],
    ['y', 'h'],
    ['z', 'd'],
  ] as const) {
    const lo = box[axis] - box[size] / 2,
      hi = box[axis] + box[size] / 2;
    if (Math.abs(dir[axis]) < 1e-8) {
      if (origin[axis] < lo || origin[axis] > hi) return null;
    } else {
      const a = (lo - origin[axis]) / dir[axis],
        b = (hi - origin[axis]) / dir[axis];
      min = Math.max(min, Math.min(a, b));
      max = Math.min(max, Math.max(a, b));
      if (min > max) return null;
    }
  }
  return min;
}
