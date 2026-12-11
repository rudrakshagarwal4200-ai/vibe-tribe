import { DISTRICT_EVENTS, districtEventTime } from '../shared/district-events.ts';
import { ISLAND_QUESTS, type QuestJournal } from '../shared/quest-island.ts';

export class PhoneQuests {
  private journal?: QuestJournal;
  private minute = -1;
  private readonly questRows: HTMLLIElement[];
  private readonly eventRows: HTMLLIElement[];

  constructor(private panel: HTMLElement, locate: (id: string) => void) {
    panel.className = 'vibe-phone__listing';
    panel.innerHTML = `
      <div class="vibe-phone__balance"><img src="/meme-coin.png" width="36" height="36" alt="">
        <div><h2 data-balance></h2><p data-completed></p></div></div>
      <details class="phone-events"><summary>District events <span data-live></span></summary>
        <ul>${DISTRICT_EVENTS.map(({ name, id }) => `
          <li><strong>${name}</strong><p></p><button type="button" data-place="${id}"
            aria-label="Show ${name} on the map">Show on map <span aria-hidden="true">↗</span></button></li>`).join('')}</ul>
      </details>
      <h3>Lantern Reach</h3>
      <ul data-quest-list>${ISLAND_QUESTS.map(({ title, reward }) => `
        <li><strong>${title}</strong><span class="vibe-phone__coin">+${reward}</span>
          <p></p><button type="button" data-place></button></li>`).join('')}</ul>`;
    this.questRows = [...panel.querySelectorAll<HTMLLIElement>('[data-quest-list] li')];
    this.eventRows = [...panel.querySelectorAll<HTMLLIElement>('.phone-events li')];
    panel.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-place]');
      if (button?.dataset.place && !button.hidden) locate(button.dataset.place);
    });
  }

  setJournal(journal?: QuestJournal): void {
    this.journal = journal;
    this.minute = -1;
  }

  update(now: number): void {
    if (this.panel.closest('[hidden]')) return;
    const minute = Math.floor(now / 60_000);
    if (this.minute === minute) return;
    this.minute = minute;
    const completed = ISLAND_QUESTS.filter(({ id }) => this.journal?.stages[id] === 3).length;
    this.panel.querySelector('[data-balance]')!.textContent = this.journal ? this.journal.coins + ' Meme Coins' : 'Loading balance…';
    this.panel.querySelector('[data-completed]')!.textContent = this.journal
      ? completed + ' of ' + ISLAND_QUESTS.length + ' quests complete' : 'Waiting for your quest journal';
    ISLAND_QUESTS.forEach(({ id, giver, contact, brief }, index) => {
      const row = this.questRows[index];
      const stage = this.journal?.stages[id];
      const active = stage === 1;
      row.querySelector('p')!.textContent = stage === 3 ? 'Delivered · reward collected' : active ? brief : 'Talk to ' + giver.name + ' on the mainland.';
      const target = active ? contact : giver;
      const button = row.querySelector('button')!;
      button.hidden = stage === 3;
      button.dataset.place = target.id;
      button.textContent = active ? 'Find ' + contact.name + ' ↗' : 'Find guide ↗';
      button.setAttribute('aria-label', 'Show ' + target.name + (active ? ' on Quest Island' : '’s mainland patrol') + ' on the map');
    });

    let liveCount = 0;
    DISTRICT_EVENTS.forEach((event, index) => {
      const { live, minutes } = districtEventTime(event, now);
      if (live) liveCount++;
      const row = this.eventRows[index];
      row.querySelector('p')!.textContent = (live ? 'Live · ends in ' : 'Starts in ') + minutes + ' min';
    });
    this.panel.querySelector('[data-live]')!.textContent = liveCount + ' live';
  }
}
