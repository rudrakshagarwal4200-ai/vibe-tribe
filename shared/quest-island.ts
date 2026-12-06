export const QUEST_ISLAND = { x: 202, z: -28, name: 'Lantern Reach · Quest Island' } as const;

export const ISLAND_QUESTS = [
  {
    id: 'lantern-delivery',
    title: 'Lights for the Crossing',
    giver: { id: 'quest-lantern-giver', name: 'Jun Vale', route: [[-12, 24], [-13, 32], [-14, 29]] },
    contact: { id: 'quest-lantern-keeper', name: 'Lyra Moss', x: 181, z: -8, place: 'the bridge lanterns' },
    reward: 12,
    brief: 'Take a fresh lantern wick to Lyra at the east bridge landing on Quest Island.',
    complete: 'That will keep the crossing lit for one more night. Take these Meme Coins.',
  },
  {
    id: 'wedding-vows',
    title: 'Something Borrowed',
    giver: { id: 'quest-vows-giver', name: 'Asha Bell', route: [[11, 24], [14, 28], [10, 33]] },
    contact: { id: 'quest-vows-scribe', name: 'Iris Quill', x: 190, z: 21, place: 'the south terrace' },
    reward: 16,
    brief: 'Asha’s wedding vows need a ribbon and a seal. Take them to Iris on the south terrace of Quest Island.',
    complete: 'Ribbon tied, seal stamped. The next stop is the aisle.',
  },
  {
    id: 'festival-record',
    title: 'One More Track',
    giver: { id: 'quest-record-giver', name: 'Remy Bass', route: [[-49, 23], [-54, 27], [-58, 21]] },
    contact: { id: 'quest-record-dj', name: 'Paz Tempo', x: 225, z: 32, place: 'the open-air turntable' },
    reward: 18,
    brief: 'Carry Remy’s vinyl to Paz at the open-air turntable on the southeast edge of Quest Island.',
    complete: 'I’ll put this on after sunset. You saved the set.',
  },
  {
    id: 'seed-swap',
    title: 'Seeds Against the Wind',
    giver: { id: 'quest-seeds-giver', name: 'Dara Sprout', route: [[52, 20], [58, 20], [57, 26]] },
    contact: { id: 'quest-seeds-grower', name: 'Mina Fern', x: 193, z: -23, place: 'the western garden beds' },
    reward: 15,
    brief: 'Deliver a pouch of windflower seeds to Mina by the western garden beds on Quest Island.',
    complete: 'These will root even in the roughest wind. I’ll plant them beside the path.',
  },
  {
    id: 'sky-post',
    title: 'Postcard from Above',
    giver: { id: 'quest-post-giver', name: 'Kit Gale', route: [[8, -78], [9, -85], [5, -82]] },
    contact: { id: 'quest-post-steward', name: 'Nell Kite', x: 211, z: -31, place: 'the Lantern Reach pavilion' },
    reward: 20,
    brief: 'Take Kit’s postcard to Nell at the purple Lantern Reach pavilion, north of the garden on Quest Island.',
    complete: 'I know exactly who this is for. I’ll get it onto the next flight.',
  },
] as const;

export type IslandQuestId = (typeof ISLAND_QUESTS)[number]['id'];
export type QuestJournal = {
  type: 'quest-journal';
  coins: number;
  stages: Partial<Record<IslandQuestId, 1 | 3>>;
};
