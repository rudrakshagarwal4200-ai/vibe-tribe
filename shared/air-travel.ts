import type { Vec3 } from './types.ts';
import { WORLD_DECKS, type WorldDeck } from './sky-district.ts';

export interface Airfield {
  id: WorldDeck['id'];
  name: string;
  label: Vec3;
  gate: Vec3;
  aircraft: Vec3;
  heading: number;
}

const parking: Record<WorldDeck['id'], Pick<Airfield, 'gate' | 'aircraft' | 'heading'>> = {
  mainland: { gate: { x: -104, y: 0, z: 22 }, aircraft: { x: -112, y: 0, z: 22 }, heading: Math.PI },
  airport: { gate: { x: -39, y: 0, z: -220 }, aircraft: { x: -39, y: 0, z: -225 }, heading: Math.PI / 2 },
  garden: { gate: { x: 223, y: 0, z: -24 }, aircraft: { x: 228, y: 0, z: -24 }, heading: 0 },
  police: { gate: { x: -222, y: 0, z: 19 }, aircraft: { x: -227, y: 0, z: 19 }, heading: Math.PI },
  prison: { gate: { x: 22, y: 0, z: 226 }, aircraft: { x: 22, y: 0, z: 231 }, heading: -Math.PI / 2 },
};

export const AIRFIELDS: readonly Airfield[] = WORLD_DECKS.map(({ id, name, x, z }) => ({
  id,
  name,
  label: { x, y: 1, z },
  ...parking[id],
}));
