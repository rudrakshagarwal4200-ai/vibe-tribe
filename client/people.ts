import { JOBS } from '../shared/catalog.ts';
import { roadVehicleKind } from '../shared/road-vehicle.ts';
import { onShowcaseLevel, SHOWCASE_ISLAND, SHOWCASE_SHUTTLE } from '../shared/showcase.ts';
import { bridgeAt, deckAt } from '../shared/sky-district.ts';
import type { Player, Snapshot } from '../shared/types.ts';

/** Public areas only: a resident's house, room and expedition seat stay out of the directory. */
export function vibePresence(state: Snapshot, resident: Player): [area: string, travel: string] {
  const { id, x, y, z, vehicle } = resident;
  const expedition = state.expedition;
  if (expedition?.crew.some((member) => member.id === id)) {
    const destination = expedition.destination ?? expedition.mode;
    if (destination === 'sea') return ['Sea expedition', 'Aboard submarine'];
    if (destination === 'space') return ['Space expedition', 'Aboard spacecraft'];
    return ['Mission Control', 'Aboard spacecraft'];
  }

  const area = onShowcaseLevel(x, y, z) ? SHOWCASE_ISLAND.name
    : deckAt(x, z)?.name ?? bridgeAt(x, z)?.name ?? 'Between islands';
  const shuttle = state.shuttles?.find((craft) =>
    (craft.phase === 'boarded' || craft.phase === 'flying') &&
    (craft.house === SHOWCASE_SHUTTLE ? craft.riders?.includes(id) : craft.owner === id),
  );
  if (shuttle?.phase === 'flying') {
    return [shuttle.house === SHOWCASE_SHUTTLE ? 'Showcase shuttle' : 'District shuttle', 'In flight'];
  }
  if (shuttle) return [area, 'Aboard shuttle'];
  if (vehicle) {
    const kind = roadVehicleKind(vehicle.car, vehicle.kind);
    return [area, kind === 'bike' ? 'On a bicycle' : kind === 'scooter' ? 'On a scooter' : 'In a car'];
  }
  return [area, 'On foot'];
}

export function peopleHtml(state: Snapshot, self: string | undefined, serverName: string, escape: (text: string) => string): string {
  const vibe = Boolean(state.districtClock);
  const rows = state.players.map((resident) => {
    const id = escape(resident.id);
    const name = escape(resident.name);
    const own = resident.id === self;
    const link = own ? name + ' <small>YOU</small>'
      : `<button class="resident-link" data-action="resident" data-target="${id}" aria-label="View ${name}">${name} <span aria-hidden="true">↗</span></button>`;
    const mute = own ? '<small>YOU</small>'
      : `<button class="voice-mute" data-action="voice-mute" data-target="${id}">Mute</button>`;
    let details: string, travel: string, color: string;
    if (vibe) {
      const [area, status] = vibePresence(state, resident);
      details = `<span>${area}</span>`;
      travel = status;
      color = 'var(--accent)';
    } else {
      const job = JOBS[resident.job];
      details = `<span style="color:${job.color}">${resident.jobTitle ? escape(resident.jobTitle) + '<small>' + job.name + '</small>' : job.name}</span>`;
      travel = resident.deadUntil ? 'Respawning' : resident.arrestedUntil ? 'In custody' : resident.wantedUntil ? 'Wanted' : 'In the district';
      color = job.color;
    }
    return `<div class="score-row"><span><i style="background:${color}"></i>${link}</span>${details}<span>${travel}<small class="voice-speaking-label" data-voice-speaker="${id}"></small></span><span>${mute}</span></div>`;
  });
  const count = state.players.length;
  const heading = vibe ? 'People in the district.' : 'The people make the city.';
  const instructions = vibe
    ? 'Press Y or Enter to chat nearby. From the street, use /ooc to reach everyone. In a Meetup stall, text and voice go to your group. Select a name and choose Message to write directly. Enable your microphone in Settings, then hold V to talk. Mute affects only what you hear.'
    : 'Hold V for proximity voice after enabling your microphone in Settings. Mute controls only affect what you hear. Text chat: Y, /ooc for everyone, /g for your job group.';
  return `<div class="section-heading"><span class="eyebrow">${escape(serverName)}</span><h2>${heading}</h2><p>${count} ${count === 1 ? 'resident' : 'residents'} connected · Select a name to interact.</p></div><div class="scoreboard"><div class="score-head"><span>RESIDENT</span><span>${vibe ? 'AREA' : 'OCCUPATION'}</span><span>${vibe ? 'TRAVEL' : 'STATUS'}</span><span>VOICE</span></div>${rows.join('')}</div><p class="muted">${instructions}</p>`;
}
