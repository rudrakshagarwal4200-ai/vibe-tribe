import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { validateWorld } from '../server/persistence.ts';
import { DISTRICT_EVENTS, districtEventTime } from '../shared/district-events.ts';
import { getStaticColliders, INITIAL_DOORS } from '../shared/map.ts';
import { idleInput, overlaps } from '../shared/movement.ts';
import { ISLAND_QUESTS } from '../shared/quest-island.ts';
import { BICYCLE_STANDS, FULL_TANK, gasStationAt, SHARE_BICYCLE } from '../shared/roadside.ts';
import { vehicleFits } from '../shared/road-vehicle.ts';
import { BRIDGES, deckAt } from '../shared/sky-district.ts';
import { townNpcFor, townNpcPose } from '../shared/town-life.ts';
import type { GameEvent, Player } from '../shared/types.ts';

function fixture() {
  let now = 2_000;
  const game = new Game({ vibeTribe: true, now: () => Math.floor(now) });
  const events: { recipient?: string; event: GameEvent }[] = [];
  game.onEvent = (event, recipient) => events.push({ event, recipient });
  const action = (player: Player, action: string, target?: string) => {
    now += 100;
    game.handle(player.id, { type: 'action', action, target });
  };
  const step = (count: number) => {
    for (let i = 0; i < count; i++) {
      now += 1000 / 30;
      game.step();
    }
  };
  return { game, events, action, step, now: () => Math.floor(now), advance: (ms: number) => { now += ms; } };
}

test('phone texts go only to the pair and a retired number cannot receive a conversation reply', () => {
  const { game, events, advance } = fixture();
  const sender = game.join('Sender').player;
  const recipient = game.join('Recipient').player;
  const other = game.join('Bystander').player;
  game.phone.connect(sender.id);
  const number = game.phone.connect(recipient.id);
  game.phone.connect(other.id);
  let auditCount = 0;
  game.onChat = () => { auditCount++; };

  game.handle(sender.id, { type: 'phone-text', number, text: 'See you at Lantern Reach!' });
  const receipts = events.filter(({ event }) => event.type === 'phone-text');
  assert.deepEqual(receipts.map(({ recipient }) => recipient), [sender.id, recipient.id]);
  assert.equal(auditCount, 1);
  game.handle(sender.id, { type: 'phone-text', number, text: 'Repeat' });
  advance(800);
  game.handle(sender.id, { type: 'phone-text', number, text: 'Mismatch', peerId: other.id });
  advance(800);
  game.handle(sender.id, { type: 'phone-text', number, text: 'x'.repeat(241) });
  assert.equal(events.filter(({ event }) => event.type === 'phone-text').length, 2);
  assert.ok(events.filter(({ event }) => event.type === 'phone-text-error').every(({ recipient }) => recipient === sender.id));
  assert.equal(auditCount, 1);
});

test('five reachable mainland quest givers lead to one-time Meme Coin rewards on Quest Island', () => {
  const { game, events, action, now } = fixture();
  const { player, token } = game.join('Delivery rider');
  let expectedCoins = 0;
  const colliders = getStaticColliders(INITIAL_DOORS);
  function speak(id: string) {
    const npc = townNpcFor(id)!;
    const { x, y, z } = townNpcPose(npc, now() + 100);
    Object.assign(player, { x: x + 1, y, z, grounded: true });
    action(player, 'town-talk', id);
  }
  function journal() {
    game.sendQuestJournal(player.id);
    const message = events.at(-1)?.event;
    assert.ok(message?.type === 'quest-journal');
    return message;
  }

  for (const quest of ISLAND_QUESTS) {
    const npc = townNpcFor(quest.giver.id)!;
    assert.ok(npc.patrol);
    for (let time = 0; time < 42_000; time += 400) {
      const p = townNpcPose(npc, time);
      assert.equal(deckAt(p.x, p.z)?.id, 'mainland');
      assert.equal(colliders.some((box) => overlaps(p, box, 1.65)), false, quest.giver.name + ' patrol at ' + time);
    }
    assert.equal(deckAt(quest.contact.x, quest.contact.z)?.id, 'garden');
    speak(quest.contact.id);
    assert.equal(journal().coins, expectedCoins);
    speak(quest.giver.id);
    assert.equal(journal().stages[quest.id], 1, quest.giver.name);
    speak(quest.contact.id);
    expectedCoins += quest.reward;
    assert.equal(journal().coins, expectedCoins, quest.contact.name);
    speak(quest.contact.id);
    assert.equal(journal().coins, expectedCoins);
  }

  const world = JSON.parse(JSON.stringify(game.exportWorld()));
  validateWorld(world);
  const restarted = new Game({ vibeTribe: true, world, now });
  const rejoined = restarted.join(player.name, token).player;
  let restored = 0;
  restarted.onEvent = (event) => { if (event.type === 'quest-journal') restored = event.coins; };
  restarted.sendQuestJournal(rejoined.id);
  assert.equal(restored, expectedCoins);
  for (let minute = 0; minute < 12; minute++) {
    assert.ok(DISTRICT_EVENTS.some((event) => districtEventTime(event, minute * 60_000).live));
  }
});

test('cars stop when empty, tow seated drivers to a clear bay, spill if left pumping, and save fuel', () => {
  const { game, action, step, now } = fixture();
  const { player, token } = game.join('Motorist');
  game.handle(player.id, { type: 'economy', action: 'buy-npc', product: 'car', revision: game.economy.view(player.id)!.revision });
  Object.assign(player, { x: -4, y: 0, z: 52, yaw: Math.PI, grounded: true });
  action(player, 'vehicle-summon', 'npc-car');
  const car = player.vehicle!;
  assert.equal(car.fuel, FULL_TANK);
  action(player, 'vehicle-tow');
  assert.equal(car.service, undefined);
  car.fuel = 0.07;
  let seq = 0;
  for (let i = 0; i < 24; i++) {
    game.handle(player.id, { type: 'input', input: { ...idleInput(), seq: seq++, forward: 1, yaw: Math.PI } });
    step(6);
  }
  assert.equal(car.fuel, 0);
  assert.equal(car.speed, 0);
  action(player, 'vehicle-tow');
  assert.equal(car.service, 'tow-attach');
  action(player, 'vehicle-exit');
  assert.equal(player.vehicle, car);
  step(52);
  assert.equal(car.service, 'towing');
  step(84);
  assert.equal(car.service, undefined);
  assert.ok(gasStationAt(player.x, player.z));
  assert.equal(player.vehicle, car);
  assert.equal(car.fuel, 0);
  action(player, 'vehicle-pump');
  step(50);
  assert.ok(car.fuel > 25 && car.fuel < FULL_TANK);
  assert.equal(car.service, 'fueling');
  step(138);
  assert.equal(car.fuel, FULL_TANK);
  assert.equal(car.service, 'spilling');
  action(player, 'vehicle-pump');
  assert.equal(car.service, undefined);

  car.fuel = 31.5;
  action(player, 'vehicle-exit');
  const world = JSON.parse(JSON.stringify(game.exportWorld()));
  validateWorld(world);
  const restored = new Game({ vibeTribe: true, world, now: () => now() + 200 });
  const driver = restored.join(player.name, token).player;
  Object.assign(driver, { y: 0, grounded: true });
  restored.handle(driver.id, { type: 'action', action: 'vehicle-summon', target: 'npc-car' });
  assert.equal(driver.vehicle?.fuel, 31.5);
});

test('bicycles are available only at a stand and all bridge landings fit cars and bicycles', () => {
  const { game, action, step } = fixture();
  const player = game.join('Cyclist').player;
  const stand = BICYCLE_STANDS[0];
  action(player, 'vehicle-summon', SHARE_BICYCLE);
  action(player, 'bike-rent', stand.id);
  assert.equal(player.vehicle, undefined);
  Object.assign(player, { x: stand.x, y: 0, z: stand.z, grounded: true, yaw: 0 });
  action(player, 'bike-rent', stand.id);
  const bicycle = player.vehicle!;
  assert.equal(bicycle.car, SHARE_BICYCLE);
  assert.equal(bicycle.kind, 'bike');
  game.handle(player.id, { type: 'input', input: { ...idleInput(), seq: 1, forward: 1 } });
  step(10);
  assert.ok(Math.abs(player.z - stand.z) > 0.1);
  assert.equal(bicycle.fuel, undefined);

  const boxes = getStaticColliders(INITIAL_DOORS);
  for (const { id, start, end, axis } of BRIDGES) {
    for (let along = start - 12; along < end + 12; along += 0.45) {
      const x = axis === 'x' ? along : 0;
      const z = axis === 'x' ? 0 : along;
      const heading = axis === 'x' ? Math.PI / 2 : 0;
      assert.ok(vehicleFits(x, z, heading, boxes), id + ' car clearance at ' + along);
      assert.ok(vehicleFits(x, z, heading, boxes, 'bike'), id + ' bicycle clearance at ' + along);
    }
  }
});
