import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import { talkToTownNpc } from '../server/town-quests.ts';
import { getStaticColliders, INITIAL_DOORS } from '../shared/map.ts';
import { overlaps } from '../shared/movement.ts';
import { TOWN_NPCS, townNpcFor, townNpcPose } from '../shared/town-life.ts';
import { deckAt, ISLANDS, worldDeckContains } from '../shared/sky-district.ts';
import type { Player } from '../shared/types.ts';

const EPOCH = 1_796_461_200_000;

test('the regular hosts and pedestrians cover the mainland and all satellite decks', () => {
  const populations = new Map<string, number>();
  for (const { name, position, event, quest } of TOWN_NPCS) {
    if (event || quest) continue;
    const deck = deckAt(position.x, position.z);
    assert.ok(deck, name + ' starts on a deck');
    populations.set(deck.id, (populations.get(deck.id) ?? 0) + 1);
  }
  assert.equal(populations.get('mainland'), 20);
  for (const island of ISLANDS) {
    const count = populations.get(island.id) ?? 0;
    assert.ok(count >= 5 && count <= 10, island.name + ' population is ' + count);
  }
});

function inFrontOf(id: string) {
  const npc = townNpcFor(id)!;
  const { x, y, z } = npc.position;
  return { x: x + Math.sin(npc.heading) * 2.2, y, z: z + Math.cos(npc.heading) * 2.2 };
}

test('deterministic NPC patrols stay clear of static geometry through a full route', () => {
  const colliders = getStaticColliders(INITIAL_DOORS);
  const radius = 0.28;
  for (const npc of TOWN_NPCS) {
    const first = townNpcPose(npc, EPOCH);
    assert.deepEqual(townNpcPose(npc, EPOCH), first);
    if (!npc.patrol) {
      assert.deepEqual(townNpcPose(npc, EPOCH + 40_000), first);
      continue;
    }
    assert.notDeepEqual(townNpcPose(npc, EPOCH + 1000), first);
    const points = npc.patrol.legs.map(({ from }) => from);
    const xs = points.map(({ x }) => x);
    const zs = points.map(({ z }) => z);
    const minX = Math.min(...xs) - radius, maxX = Math.max(...xs) + radius;
    const minZ = Math.min(...zs) - radius, maxZ = Math.max(...zs) + radius;
    const nearby = colliders.filter(({ x, z, w, d }) =>
      x + w / 2 > minX && x - w / 2 < maxX && z + d / 2 > minZ && z - d / 2 < maxZ,
    );
    const cycle = (npc.patrol.length / npc.patrol.speed) * 1000;
    for (let elapsed = 0; elapsed <= cycle; elapsed += 80) {
      const pose = townNpcPose(npc, EPOCH + elapsed);
      const blocker = nearby.find((box) => overlaps(pose, box, 1.8, radius));
      assert.equal(blocker, undefined, `${npc.name} crosses map geometry at ${pose.x}, ${pose.z}`);
      assert.ok(worldDeckContains(pose.x, pose.z, radius), `${npc.name} leaves the deck at ${pose.x}, ${pose.z}`);
    }
  }
});

test('town conversation requires server proximity, same floor and a clear view', () => {
  const position = inFrontOf('mayor');
  const player = { ...position, crouch: false, deadUntil: 0, arrestedUntil: 0 };
  const colliders = getStaticColliders(INITIAL_DOORS);
  assert.ok(talkToTownNpc('mayor', undefined, { player, time: EPOCH, colliders })?.progress);
  for (const change of [{ x: player.x + 8 }, { y: player.y + 3.4 }, { deadUntil: EPOCH + 500 }]) {
    assert.equal(
      talkToTownNpc('mayor', undefined, { player: { ...player, ...change }, time: EPOCH, colliders }),
      null,
    );
  }
  const npc = townNpcFor('mayor')!;
  const barrier = {
    x: (player.x + npc.position.x) / 2,
    y: 1.5,
    z: (player.z + npc.position.z) / 2,
    w: 1,
    h: 3,
    d: 0.2,
  };
  assert.equal(
    talkToTownNpc('mayor', undefined, { player, time: EPOCH, colliders: [...colliders, barrier] }),
    null,
  );
});

test('both town quests survive checkpoints and pay once per identity', () => {
  let time = EPOCH;
  const game = new Game({ vibeTribe: true, now: () => time });
  const { player, token } = game.join('Town Explorer');
  const talk = (world: Game, resident: Player, target: string) => {
    time += 100;
    Object.assign(resident, inFrontOf(target));
    world.handle(resident.id, { type: 'action', action: 'town-talk', target });
  };
  const progress = (world: Game, resident: Player) =>
    world.exportProfiles().find((item) => item.id === resident.id)?.townQuests;
  const startingMoney = player.money;
  let checkpoint = '';
  const save = () => {
    checkpoint = serializeWorld(game.exportWorld());
  };
  game.onHouseClaim = save;

  talk(game, player, 'nurse-mira');
  assert.equal(progress(game, player), undefined);
  talk(game, player, 'mayor');
  talk(game, player, 'mayor');
  assert.deepEqual(progress(game, player), { 'civic-dispatch': 1 });
  assert.equal(player.money, startingMoney);
  talk(game, player, 'nurse-mira');
  assert.deepEqual(progress(game, player), { 'civic-dispatch': 2 });
  game.onHouseClaim = () => {
    throw new Error('Simulated checkpoint failure');
  };
  talk(game, player, 'mayor');
  assert.deepEqual(progress(game, player), { 'civic-dispatch': 2 });
  assert.equal(player.money, startingMoney);

  game.onHouseClaim = save;
  talk(game, player, 'mayor');
  assert.equal(player.money, startingMoney + 120);
  talk(game, player, 'dentist');
  talk(game, player, 'market-runner');
  talk(game, player, 'dentist');
  assert.equal(player.money, startingMoney + 210);

  const restored = new Game({ vibeTribe: true, now: () => time, world: parseWorld(checkpoint) });
  const resumed = restored.join(player.name, token).player;
  assert.deepEqual(progress(restored, resumed), { 'civic-dispatch': 3, 'clinic-supplies': 3 });
  for (const id of ['mayor', 'nurse-mira', 'mayor', 'dentist', 'market-runner', 'dentist'])
    talk(restored, resumed, id);
  assert.equal(resumed.money, startingMoney + 210);
});
