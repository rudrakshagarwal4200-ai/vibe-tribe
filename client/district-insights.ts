import { districtPhase } from '../shared/district-clock.ts';
import { HOUSES } from '../shared/map.ts';
import { BRIDGES, WORLD_DECKS } from '../shared/sky-district.ts';
import type { Player, Snapshot } from '../shared/types.ts';
import type { StudioView } from '../shared/vibe-studio.ts';

const amount = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function districtDollars(balance: number): string {
  return amount.format(Math.floor(balance));
}

export const insightsFrame = `
  <section class="insights-frame">
    <header class="insights-hero"><div><p class="eyebrow">Vibe Tribe</p><h2>District insights</h2></div><span class="insights-live">Live</span></header>
    <div id="district-insights" class="insights-content" aria-label="District activity"></div>
  </section>`;

export function updateDistrictInsights(
  panel: HTMLElement,
  state: Snapshot,
  player: Player | undefined,
  studio: StudioView | undefined,
  escape: (value: unknown) => string,
): void {
  const houses = HOUSES.map((house) => ({ house, door: state.doors.find(({ id }) => id === house.id) }));
  const taken = houses.filter(({ door }) => door?.owner).length;
  const home = houses.find(({ door }) => door?.owner === player?.id && door?.owner);
  const sunrise = state.districtClock ? districtPhase(state.districtClock, state.time) : 0.75;
  const time = sunrise < 0.10 ? 'Sunrise' : sunrise < 0.34 ? 'Daylight' : sunrise < 0.54 ? 'Sunset' : 'Night';
  const summary = [state.players.length, taken, time, player?.money, home?.house.id, studio?.rooms.length, studio?.listings.length];
  const key = JSON.stringify([summary, houses.map(({ door }) => [door?.id, door?.ownerName, Boolean(door?.owner)])]);
  if (panel.dataset.renderKey === key) return;
  panel.dataset.renderKey = key;

  const listingCount = studio?.listings.length;
  panel.innerHTML = `
    <div class="insights-metrics">
      <div><span>Residents online</span><strong>${state.players.length}</strong></div>
      <div><span>Homes available</span><strong>${houses.length - taken}</strong></div>
      <div><span>Published rooms</span><strong>${studio ? studio.rooms.length : '—'}</strong></div>
      <div><span>Market listings</span><strong>${listingCount ?? '—'}</strong></div>
    </div>
    <div class="insights-columns">
      <section class="insights-card">
        <h3>Housing</h3><p>${taken} of ${houses.length} occupied</p>
        <div class="insights-housing-meter" role="meter" aria-label="Occupied homes" aria-valuemin="0" aria-valuemax="${houses.length}" aria-valuenow="${taken}">
          ${houses.map((_, index) => `<i${index < taken ? ' class="filled"' : ''}></i>`).join('')}
        </div>
        <ul class="insights-house-list">${houses.map(({ house, door }) => `<li><span>${escape(house.name)}</span><span${door?.owner ? '' : ' class="vacant"'}>${door?.owner ? escape(door.ownerName ?? 'Occupied') : 'Available'}</span></li>`).join('')}</ul>
      </section>
      <section class="insights-card">
        <h3>World and travel</h3>
        <dl><div><dt>Current light</dt><dd>${time}</dd></div><div><dt>Districts</dt><dd>${WORLD_DECKS.length}</dd></div><div><dt>Walking bridges</dt><dd>${BRIDGES.length}</dd></div></dl>
        <ul class="insights-destinations">${WORLD_DECKS.map((deck) => `<li>${escape(deck.name)}</li>`).join('')}</ul>
        <p><kbd>K</kbd> Aerial view · <kbd>M</kbd> District atlas</p>
      </section>
      <section class="insights-card insights-personal">
        <h3>Your resident record</h3>
        <dl><div><dt>Home</dt><dd>${home ? escape(home.house.name) : 'Unassigned'}</dd></div><div><dt>Wallet</dt><dd>${player ? districtDollars(player.money) : '—'}</dd></div></dl>
      </section>
    </div>`;
}
