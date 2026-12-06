import { townNpcActive, townNpcFor, townNpcPose, withinTownNpcReach, type TownNpc } from '../shared/town-life.ts';
import type { Box, Player } from '../shared/types.ts';
import { ISLAND_QUESTS, type IslandQuestId, type QuestJournal } from '../shared/quest-island.ts';

type QuestId = 'civic-dispatch' | 'clinic-supplies' | 'garden-menu' | 'bridge-check' | IslandQuestId;
type QuestStage = 1 | 2 | 3;
export type TownQuestProgress = Partial<Record<QuestId, QuestStage>>;

interface TownTalkContext {
  player: Pick<Player, 'x' | 'y' | 'z' | 'crouch' | 'deadUntil' | 'arrestedUntil'>;
  time: number;
  colliders: Box[];
}

interface TownTalkResult {
  npc: TownNpc;
  text: string;
  reward: number;
  memeReward?: number;
  progress?: TownQuestProgress;
}

interface Quest {
  id: QuestId;
  giver: string;
  contact: string;
  reward: number;
  offer: string;
  reminder: string;
  acknowledged: string;
  complete: string;
}

const QUESTS: readonly Quest[] = [
  {
    id: 'civic-dispatch',
    giver: 'mayor',
    contact: 'nurse-mira',
    reward: 120,
    offer:
      'A Dispatch for the Hospital. Please take this signed dispatch to Mira at Union Hospital reception. Come back when she has read it.',
    reminder: 'Mira is behind the reception desk at Union Hospital, east of the square.',
    acknowledged: 'I’ve read it and signed the receipt. Take it back to Mayor Sable at City Hall.',
    complete: 'A Dispatch for the Hospital is complete. I can file Mira’s receipt now.',
  },
  {
    id: 'clinic-supplies',
    giver: 'dentist',
    contact: 'market-runner',
    reward: 90,
    offer:
      'The Clinic Order. I’m waiting on a parcel of clean linens and dental mirrors. Ask Tavi outside North Market for our parcel and bring it here.',
    reminder: 'Tavi is by the main entrance to North Market in Foundry Ward.',
    acknowledged: 'Here’s the clinic parcel. Take it straight back to Dr. Reed at the dental clinic in Union Hospital.',
    complete:
      'The Clinic Order is complete. I have enough linens and mirrors for another round of appointments.',
  },
  {
    id: 'garden-menu', giver: 'restaurant-host', contact: 'park-guide', reward: 145,
    offer: 'The Garden Menu. Esme has the list of what is ripe this week. Find her walking around Sky Gardens and bring the list back to the host stand.',
    reminder: 'Esme walks between the Garden Bridge and the restaurant.',
    acknowledged: 'Here is the harvest list. The plums are ready earlier than usual. Let Ari know.',
    complete: 'I can put the plum tart on the menu tonight. Thanks for bringing the list.',
  },
  {
    id: 'bridge-check', giver: 'watch-guide', contact: 'southwatch-caretaker', reward: 220,
    offer: 'The Bridge Ledger. Take the path report to Marin at Southwatch Bazaar and bring their notes back to Tournament Island.',
    reminder: 'Marin patrols the south approach near the prison.',
    acknowledged: 'The south bridge rails are in order. Take this marked report back to Anika.',
    complete: 'Both public paths are logged. The bridge team can make its evening round.',
  },
];

export function normalizeTownQuestProgress(saved: unknown): TownQuestProgress {
  const progress: TownQuestProgress = {};
  if (!saved || typeof saved !== 'object') return progress;

  const record = saved as Record<string, unknown>;
  for (const { id } of [...QUESTS, ...ISLAND_QUESTS]) {
    const stage = record[id];
    if (stage === 1 || stage === 2 || stage === 3) progress[id] = stage;
  }
  return progress;
}

export function questJournal(progress: TownQuestProgress | undefined): QuestJournal {
  const journal: QuestJournal = { type: 'quest-journal', coins: 0, stages: {} };
  for (const { id, reward } of ISLAND_QUESTS) {
    if (progress?.[id] === 3) {
      journal.stages[id] = 3;
      journal.coins += reward;
    } else if (progress?.[id] === 1) journal.stages[id] = 1;
  }
  return journal;
}

export function talkToTownNpc(
  target: string,
  savedProgress: TownQuestProgress | undefined,
  context: TownTalkContext,
): TownTalkResult | null {
  const { player, time, colliders } = context;
  const npc = townNpcFor(target);
  if (!npc || !townNpcActive(npc, time) || player.deadUntil > time || player.arrestedUntil > time) return null;
  if (!withinTownNpcReach(npc, townNpcPose(npc, time), player, colliders)) return null;

  const island = ISLAND_QUESTS.find(({ giver, contact }) => target === giver.id || target === contact.id);
  if (island) {
    const { id, giver, contact, brief, complete, reward } = island;
    const stage = savedProgress?.[id];
    if (stage === 3) return { npc, text: 'Thanks again for helping out on Lantern Reach.', reward: 0 };
    if (target === giver.id) {
      return {
        npc, text: brief, reward: 0,
        ...(stage === 1 ? {} : { progress: { ...savedProgress, [id]: 1 } }),
      };
    }
    return stage === 1
      ? { npc, text: complete, reward: 0, memeReward: reward, progress: { ...savedProgress, [id]: 3 } }
      : { npc, text: 'Talk to ' + giver.name + ' on the mainland if you’d like an errand for ' + contact.place + '.', reward: 0 };
  }

  const quest = QUESTS.find(({ giver, contact }) => target === giver || target === contact);
  if (!quest) return { npc, text: npc.line, reward: 0 };

  const stage = savedProgress?.[quest.id] ?? 0;
  if (target === quest.giver) {
    if (stage === 0)
      return { npc, text: quest.offer, reward: 0, progress: { ...savedProgress, [quest.id]: 1 } };
    if (stage === 1) return { npc, text: quest.reminder, reward: 0 };
    if (stage === 2)
      return {
        npc,
        text: quest.complete,
        reward: quest.reward,
        progress: { ...savedProgress, [quest.id]: 3 },
      };
  } else {
    if (stage === 1)
      return { npc, text: quest.acknowledged, reward: 0, progress: { ...savedProgress, [quest.id]: 2 } };
    if (stage === 2) return { npc, text: quest.acknowledged, reward: 0 };
  }
  return { npc, text: npc.line, reward: 0 };
}
