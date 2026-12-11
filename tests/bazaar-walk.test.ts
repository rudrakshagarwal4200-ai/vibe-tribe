import assert from 'node:assert/strict';
import { test } from 'node:test';
import { islandTarget } from '../client/island-venues.ts';
import { renderBazaarShop } from '../client/venue-controls.ts';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import { TICK_RATE } from '../shared/catalog.ts';
import { BAZAAR_SHOPS, type BazaarItemId } from '../shared/island-venues.ts';
import { getStaticColliders, HOUSES } from '../shared/map.ts';
import { idleInput, movePlayer, TRIBE_MOVEMENT } from '../shared/movement.ts';
import { NPC_STOCK_PER_WEEK } from '../shared/vibe-economy.ts';
import type { GameEvent } from '../shared/types.ts';

test('walk from Southwatch Bridge through every Bazaar shop and take home a private Studio table', () => {
  let now = Date.UTC(2026, 11, 7, 12);
  const clock = () => Math.floor(now);
  const game = new Game({ vibeTribe: true, now: clock, startingMoney: 1000 });
  const { player, token } = game.join('Bazaar resident');
  const house = HOUSES[0].id;
  game.doors.find(({ id }) => id === house)!.owner = player.id;
  const stock = (id: BazaarItemId) => game.economy.view(player.id)!.products.find((p) => p.id === id)!;
  const colliders = getStaticColliders(game.doors);
  const events: GameEvent[] = [];
  game.onEvent = (event, to) => { if (to === player.id) events.push(event); };
  const buy = (product: BazaarItemId) => {
    now += 1000;
    events.length = 0;
    game.handle(player.id, { type: 'economy', action: 'buy-npc', product, revision: game.economy.view(player.id)!.revision });
    return events.find((event) => event.type === 'economy-result');
  };
  const addTable = () => {
    now += 1000;
    events.length = 0;
    game.handle(player.id, { type: 'island', action: 'add-decor' });
    return events.find((event) => event.type === 'notice');
  };
  const walk = (x: number, z: number) => {
    const distance = () => Math.hypot(x - player.x, z - player.z);
    const frames = Math.ceil((distance() / TRIBE_MOVEMENT.walk + 2) * TICK_RATE);
    for (let frame = 0; frame < frames && distance() > 0.14; frame++) {
      const yaw = Math.atan2(player.x - x, player.z - z);
      movePlayer(player, { ...idleInput(), forward: 1, yaw }, 1 / TICK_RATE, colliders, true);
      now += 1000 / TICK_RATE;
    }
    assert.ok(distance() < 0.15, `Walk to ${x}, ${z} stopped at ${player.x.toFixed(2)}, ${player.z.toFixed(2)}`);
  };
  Object.assign(player, { x: 0, y: 0, z: 129, vx: 0, vz: 0, vy: 0, grounded: true, hunger: 40 });
  walk(0, 204);
  const routes: Record<BazaarItemId, [number, number][]> = {
    threads: [],
    accessories: [[-22, 214]],
    food: [[-23, 214]],
    housewares: [[-14, 220], [-14, 230]],
  };
  let balance = player.money;
  for (const shop of BAZAAR_SHOPS) {
    for (const [x, z] of routes[shop.id]) walk(x, z);
    const outside = shop.z + shop.front * (shop.depth / 2 + 2);
    walk(shop.x, outside);
    assert.equal(islandTarget(player), undefined);
    assert.equal(buy(shop.id)?.ok, false, shop.name + ' outside');
    assert.equal(player.money, balance);
    assert.equal(stock(shop.id).remaining, NPC_STOCK_PER_WEEK);
    walk(shop.x, shop.z);
    assert.equal(islandTarget(player)?.id, shop.id);
    if (shop.id === 'housewares') assert.equal(addTable()?.tone, 'error');
    assert.equal(buy(shop.id)?.ok, true, shop.name);
    balance -= shop.price;
    assert.equal(player.money, balance);
    assert.equal(stock(shop.id).remaining, NPC_STOCK_PER_WEEK - 1);
    if (shop.id === 'food') {
      assert.equal(player.hunger, 75);
      assert.equal(stock(shop.id).owned, false);
      assert.equal(buy(shop.id)?.ok, true);
      balance -= shop.price;
      assert.equal(player.hunger, 100);
      assert.equal(stock(shop.id).remaining, NPC_STOCK_PER_WEEK - 2);
    } else {
      assert.equal(stock(shop.id).owned, true);
      assert.equal(buy(shop.id)?.ok, false, shop.name + ' duplicate');
    }
    assert.equal(player.money, balance);
    if (shop.id === 'threads' || shop.id === 'accessories')
      assert.equal(game.snapshot().players.find((p) => p.id === player.id)?.wardrobe, shop.id === 'threads' ? 1 : 3);
    if (shop.id === 'housewares') {
      assert.match(addTable()?.text ?? '', /private Room Studio draft/);
      assert.equal(addTable()?.tone, 'error');
    }
    walk(shop.x, outside);
    assert.equal(islandTarget(player), undefined);
  }
  assert.equal(addTable()?.tone, 'error');
  const restored = new Game({ vibeTribe: true, now: clock, world: parseWorld(serializeWorld(game.exportWorld())) });
  const returning = restored.join('Bazaar resident', token).player;
  assert.equal(returning.money, balance);
  assert.equal(restored.snapshot().players.find((p) => p.id === returning.id)?.wardrobe, 3);
  assert.equal(restored.economy.owns(returning.id, 'housewares'), true);
  assert.equal(restored.studio.ownedDraft(returning.id, house).draft?.layout?.length, 3);
  assert.equal(restored.studio.published(house), undefined);
});

test('Bazaar counters enable checkout only when their weekly stock is available', () => {
  let now = Date.UTC(2026, 11, 7, 12);
  const game = new Game({ vibeTribe: true, now: () => now, startingMoney: 1000 });
  const { player } = game.join('Orchard patron');
  const orchard = BAZAAR_SHOPS.find((shop) => shop.id === 'food')!;
  Object.assign(player, { x: orchard.x, y: 0, z: orchard.z });
  const product = () => game.economy.view(player.id)!.products.find((p) => p.id === orchard.id)!;
  const counter = () => renderBazaarShop(orchard, product(), String);
  assert.match(renderBazaarShop(orchard, undefined, String), /disabled>Checking stock/);
  assert.match(counter(), /data-value="food">Buy · \$12/);
  for (let count = 0; count < NPC_STOCK_PER_WEEK; count++) {
    now += 1000;
    game.handle(player.id, { type: 'economy', action: 'buy-npc', product: orchard.id, revision: count });
  }
  assert.equal(product().remaining, 0);
  assert.match(counter(), /disabled>Sold out this week/);
  now += 7 * 24 * 60 * 60 * 1000;
  assert.equal(product().remaining, NPC_STOCK_PER_WEEK);
  assert.match(counter(), /data-value="food">Buy · \$12/);
});
