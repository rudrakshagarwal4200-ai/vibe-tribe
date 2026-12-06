import { DISTRICT_EVENTS, districtEventTime } from '../shared/district-events.ts';
import { ISLAND_QUESTS, type QuestJournal } from '../shared/quest-island.ts';

export class PhoneQuests {
  private journal?: QuestJournal;
  private rollup = '';

  constructor(private panel: HTMLElement) {
    this.panel.className = 'vibe-phone__listing';
  }

  setJournal(journal?: QuestJournal): void {
    this.journal = journal;
    this.rollup = '';
  }

  update(now: number): void {
    if (this.panel.hidden || this.panel.closest('[hidden]')) return;
    const events = DISTRICT_EVENTS.map((event) => districtEventTime(event, now));
    const key = JSON.stringify(events);
    if (this.rollup === key) return;
    this.rollup = key;
    const completed = ISLAND_QUESTS.filter(({ id }) => this.journal?.stages[id] === 3).length;
    this.panel.innerHTML =
      '<div class="vibe-phone__balance"><img src="/meme-coin.png" width="36" height="36" alt=""><div><h2>' +
      (this.journal?.coins ?? 0) + ' Meme Coins</h2><p>' + completed + ' of ' + ISLAND_QUESTS.length +
      ' quests completed</p></div></div><h3>Lantern Reach</h3><ul>' +
      ISLAND_QUESTS.map(({ id, title, giver, contact, brief, reward }) => {
        const stage = this.journal?.stages[id];
        const detail = stage === 3 ? 'Complete' : stage === 1 ? brief : 'Talk to ' + giver.name + ' on the mainland.';
        const goal = stage === 1 ? '<small>Find ' + contact.name + ' by ' + contact.place + '.</small>' : '';
        return '<li><strong>' + title + '</strong><span class="vibe-phone__coin">+' + reward + '</span><p>' +
          detail + '</p>' + goal + '</li>';
      }).join('') + '</ul><h3>District events</h3><ul>' +
      DISTRICT_EVENTS.map(({ name }, index) => {
        const { live, minutes } = events[index];
        return '<li><strong>' + name + '</strong><p>' +
          (live ? 'Live · ends in ' : 'Starts in ') + minutes + ' min</p></li>';
      }).join('') + '</ul>';
  }
}
