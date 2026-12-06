// Offset from the start of a shared twelve-minute cycle.
export const DISTRICT_EVENTS = [
  { id: 'southbank-party', name: 'Southbank Block Party', x: -47, z: 69, start: 0, minutes: 5, color: '#bd75f2', kind: 'party' },
  { id: 'cloud-wedding', name: 'Cloud Garden Wedding', x: 53, z: 92, start: 3, minutes: 4, color: '#ffbbd1', kind: 'wedding' },
  { id: 'foundry-fair', name: 'Foundry Night Fair', x: 55, z: -64, start: 6, minutes: 4, color: '#f7ac62', kind: 'fair' },
  { id: 'lantern-vigil', name: 'Lantern Walk', x: 208, z: -38, start: 8, minutes: 4, color: '#b6e0bf', kind: 'lanterns' },
] as const;

export type DistrictEvent = (typeof DISTRICT_EVENTS)[number];

export function districtEventTime(event: DistrictEvent, time: number): { live: boolean; minutes: number } {
  const cycle = 12 * 60_000;
  const elapsed = ((time - event.start * 60_000) % cycle + cycle) % cycle;
  const live = elapsed < event.minutes * 60_000;
  return { live, minutes: Math.ceil((live ? event.minutes * 60_000 - elapsed : cycle - elapsed) / 60_000) };
}
