import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DistrictServices } from '../client/district-services.ts';
import { Accounts, profileForToken } from '../server/accounts.ts';
import { Game } from '../server/game.ts';
import { handleHttp } from '../server/http.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import { HOUSES } from '../shared/map.ts';
import { townNpcFor } from '../shared/town-life.ts';
import type { EconomyClientMessage, EconomyServerMessage, EconomyView } from '../shared/vibe-economy.ts';
import {
  STUDIO_CAR_RECIPE,
  STUDIO_COLORS,
  STUDIO_CRAFT_PARTS,
  STUDIO_MATERIAL_PRICE,
  STUDIO_PARTS,
  STUDIO_VEHICLE_RECIPES,
  type StudioClientMessage,
  type StudioServerMessage,
} from '../shared/vibe-studio.ts';

const MONDAY = Date.UTC(2026, 11, 7);
const account = (username: string) => ({
  username,
  passwordHash: 'scrypt$32768$8$3$' + 'b'.repeat(32) + '$' + 'c'.repeat(64),
});

function fixture() {
  let time = MONDAY;
  const game = new Game({ vibeTribe: true, requireSellerPass: true, startingMoney: 3000, now: () => time });
  const results: Extract<EconomyServerMessage, { type: 'economy-result' }>[] = [];
  game.onEvent = (event) => {
    if (event.type === 'economy-result') results.push(event);
  };
  const advance = (ms = 200) => {
    time += ms;
  };
  function send(id: string, msg: EconomyClientMessage) {
    advance();
    const index = results.length;
    game.handle(id, msg);
    return results.at(index);
  }
  const view = (id: string) => game.economy.view(id)!;
  return { game, send, view, advance };
}

test('Market sends refreshed wallets after workshop purchases and a resident sale commits', () => {
  const { game, send, advance } = fixture();
  const seller = game.join('Market seller');
  const { player: buyer } = game.join('Market buyer');
  profileForToken(game, seller.token)!.account = account('market_seller');
  game.doors.find(({ id }) => id === HOUSES[0].id)!.owner = seller.player.id;
  const mayor = townNpcFor('mayor')!;
  Object.assign(seller.player, mayor.position, { z: mayor.position.z + 1.4 });
  assert.equal(send(seller.player.id, { type: 'economy', action: 'apply-seller-pass', revision: 0 })?.ok, true);

  const updates = new Map<string, EconomyView>();
  const studioResults: Extract<StudioServerMessage, { type: 'studio-result' }>[] = [];
  game.onEvent = (event, target) => {
    if (event.type === 'economy-state' && target) updates.set(target, event.economy);
    if (event.type === 'studio-result') studioResults.push(event);
  };
  const market = (id: string, msg: StudioClientMessage) => {
    const index = studioResults.length;
    updates.clear();
    advance();
    game.handle(id, msg);
    return studioResults.at(index);
  };

  const sellerBalance = 3000 - STUDIO_PARTS.engine.price;
  assert.equal(market(seller.player.id, { type: 'studio', action: 'buy-parts', part: 'engine', quantity: 1 })?.ok, true);
  assert.equal(updates.get(seller.player.id)?.balance, sellerBalance);
  assert.equal(market(buyer.id, { type: 'studio', action: 'buy-guide', part: 'engine' })?.ok, true);
  let buyerBalance = 3000 - STUDIO_CRAFT_PARTS.engine.guidePrice;
  assert.equal(updates.get(buyer.id)?.balance, buyerBalance);
  assert.equal(market(buyer.id, { type: 'studio', action: 'buy-material', quantity: 1 })?.ok, true);
  buyerBalance -= STUDIO_MATERIAL_PRICE;
  assert.equal(updates.get(buyer.id)?.balance, buyerBalance);

  assert.equal(market(seller.player.id, {
    type: 'studio', action: 'list-item', item: { kind: 'part', part: 'engine' }, price: 100, quantity: 1,
  })?.ok, true);
  const listing = game.studio.view(buyer.id).listings[0].id;
  game.onHouseClaim = () => { throw new Error('simulated save failure'); };
  const purchase = { type: 'studio', action: 'buy-listing', listing } as const;
  assert.equal(market(buyer.id, purchase)?.ok, false);
  assert.equal(updates.size, 0);
  assert.equal(buyer.money, buyerBalance);
  assert.equal(seller.player.money, sellerBalance);

  game.onHouseClaim = () => { serializeWorld(game.exportWorld()); };
  assert.equal(market(buyer.id, purchase)?.ok, true);
  assert.equal(updates.get(buyer.id)?.balance, buyerBalance - 100);
  assert.equal(updates.get(seller.player.id)?.balance, sellerBalance + 100);
});

test('live market and wallet updates leave the open Bank forms mounted', () => {
  const { game, view } = fixture();
  const initial = view(game.join('Bank visitor').player.id);
  let replacements = 0;
  const wallet = { textContent: '' };
  const bank = {
    dataset: {} as Record<string, string>,
    set innerHTML(_html: string) { replacements++; },
    querySelector: (selector: string) => selector === '[data-bank-balance]' ? wallet : null,
  };
  const root = {
    addEventListener() {},
    querySelector: (selector: string) => selector === '[data-economy-bank]' ? bank : null,
    querySelectorAll: () => [],
  } as unknown as HTMLElement;
  const services = new DistrictServices(root, String);
  const receive = (economy: EconomyView) => services.receive({ type: 'economy-state', economy });
  receive(initial);
  const [first, ...rest] = initial.products;
  receive({ ...initial, products: [{ ...first, remaining: first.remaining - 1 }, ...rest] });
  receive({ ...initial, balance: 3025 });
  assert.equal(replacements, 1);
  assert.equal(wallet.textContent, '$3,025');
  receive({ ...initial, balance: 3025, revision: 1 });
  assert.equal(replacements, 2);
});

test('weekly NPC stock is authoritative across buyers, rollover and checkpoint restore', () => {
  const { game, send, view, advance } = fixture();
  const stock = Array.from({ length: 21 }, (_, idx) => game.join('Buyer ' + idx));
  const buy = { type: 'economy', action: 'buy-npc', product: 'car', revision: 0 } as const;
  for (const { player } of stock.slice(0, 20)) assert.equal(send(player.id, buy)?.ok, true);
  const { player } = stock[20];
  assert.equal(send(player.id, buy)?.ok, false);
  assert.equal(player.money, 3000);
  assert.equal(view(player.id).products.find(({ id }) => id === 'car')?.remaining, 0);
  assert.equal(view(player.id).products.find(({ id }) => id === 'bike')?.remaining, 20);
  const prior = new Game({
    vibeTribe: true,
    now: game.now,
    world: parseWorld(serializeWorld(game.exportWorld())),
  });
  assert.equal(prior.economy.view(player.id)?.products.find(({ id }) => id === 'car')?.remaining, 0);

  advance(7 * 86_400_000);
  assert.equal(send(player.id, buy)?.ok, true);
  assert.equal(send(player.id, { ...buy, revision: 1 })?.ok, false);
  assert.equal(player.money, 2200);
  assert.equal(view(player.id).products.find(({ id }) => id === 'car')?.remaining, 19);
  advance();
  Object.assign(player, { x: 0, y: 0, z: 24, grounded: true });
  game.handle(player.id, { type: 'action', action: 'vehicle-summon', target: 'npc-car' });
  assert.equal(player.vehicle?.car, 'npc-car');
});

test('shuttle entitlement follows the installed pad and current house ownership', () => {
  const { game, send, view } = fixture();
  const a = game.join('Pilot').player;
  const b = game.join('New owner').player;
  const [first, second] = HOUSES.map((house) => game.doors.find(({ id }) => id === house.id)!);
  const buy = (product: 'launch-pad' | 'shuttle', buyer = a) =>
    send(buyer.id, { type: 'economy', action: 'buy-npc', product, revision: view(buyer.id).revision });
  assert.equal(buy('launch-pad')?.ok, false);
  first.owner = a.id;
  assert.equal(buy('shuttle')?.ok, false);
  assert.equal(buy('launch-pad')?.ok, true);
  assert.deepEqual(game.economy.installedPads(), [{ house: first.id, owner: a.id }]);
  assert.deepEqual(game.economy.launchPads(), []);
  assert.equal(buy('shuttle')?.ok, true);
  assert.equal(game.economy.launchHouse(a.id), first.id);
  first.owner = b.id;
  second.owner = a.id;
  assert.equal(game.economy.launchHouse(a.id), undefined);
  assert.equal(buy('launch-pad', b)?.ok, true);
  assert.equal(
    send(a.id, { type: 'economy', action: 'install-pad', revision: view(a.id).revision })?.ok,
    true,
  );
  assert.equal(game.economy.launchHouse(a.id), second.id);
  assert.deepEqual(game.economy.installedPads(), [
    { house: first.id, owner: b.id },
    { house: second.id, owner: a.id },
  ]);
});

test('restored crafted bikes and shuttles grant the matching road and air travel only', () => {
  const { game, send, advance } = fixture();
  const { player, token } = game.join('Vehicle crafter');
  const door = game.doors.find(({ id }) => id === HOUSES[0].id)!;
  door.owner = player.id;
  assert.equal(
    send(player.id, { type: 'economy', action: 'buy-npc', product: 'launch-pad', revision: 0 })?.ok,
    true,
  );
  const saved = game.exportWorld();
  const cars = (['bike', 'shuttle'] as const).map((category) => ({
    id: crypto.randomUUID(),
    name: `Crafted ${category}`,
    category,
    components: STUDIO_CAR_RECIPE.map((part) => ({
      id: crypto.randomUUID(),
      part,
      category,
      label: STUDIO_VEHICLE_RECIPES[category].parts[part].name,
      variant: STUDIO_VEHICLE_RECIPES[category].parts[part].variants[0],
      color: STUDIO_COLORS[0],
    })),
  }));
  saved.studio!.inventory.push({
    resident: player.id,
    parts: { chassis: 0, engine: 0, transmission: 0, wheels: 0 },
    cars,
  });
  const restored = new Game({ vibeTribe: true, now: game.now, world: parseWorld(serializeWorld(saved)) });
  const owner = restored.join('Vehicle crafter', token).player;
  const [bike, shuttle] = cars;
  assert.equal(restored.economy.launchHouse(owner.id), door.id);
  Object.assign(owner, { x: 0, y: 0, z: 24, grounded: true });
  restored.handle(owner.id, { type: 'action', action: 'vehicle-summon', target: shuttle.id });
  assert.equal(owner.vehicle, undefined);
  advance();
  restored.handle(owner.id, { type: 'action', action: 'vehicle-summon', target: bike.id });
  assert.equal(restored.snapshot().players[0].vehicle?.kind, 'bike');
  const outsider = restored.join('Outsider').player;
  assert.equal(restored.economy.launchHouse(outsider.id), undefined);
  Object.assign(outsider, { x: 2, y: 0, z: 24, grounded: true });
  restored.handle(outsider.id, { type: 'action', action: 'vehicle-summon', target: bike.id });
  assert.equal(outsider.vehicle, undefined);
});

test('gifts and loans roll back together with balances, then survive replay and restart', () => {
  const { game, send, view } = fixture();
  const a = game.join('Sender');
  const b = game.join('Receiver');
  profileForToken(game, b.token)!.account = account('receiver');
  game.disconnect(b.player.id);
  a.player.admin = true;
  const gift = { type: 'economy', action: 'gift', revision: 0, recipient: 'receiver', amount: 250 } as const;
  assert.equal(send(a.player.id, { ...gift, action: 'admin-gift' })?.ok, false);
  game.onHouseClaim = () => {
    serializeWorld(game.exportWorld());
    throw new Error('simulated save failure');
  };
  assert.equal(send(a.player.id, gift)?.ok, false);
  assert.equal(view(a.player.id).balance, 3000);
  assert.equal(view(b.player.id).balance, 3000);
  game.onHouseClaim = () => {
    serializeWorld(game.exportWorld());
  };
  assert.equal(send(a.player.id, gift)?.ok, true);
  assert.equal(send(a.player.id, gift)?.ok, false);
  assert.equal(view(a.player.id).balance, 2750);
  assert.equal(view(b.player.id).balance, 3250);
  assert.equal(send(a.player.id, { type: 'economy', action: 'loan', revision: 1, amount: 500 })?.ok, false);
  profileForToken(game, a.token)!.account = account('sender');
  game.options.adminProfileId = a.player.id;
  assert.equal(send(a.player.id, { ...gift, action: 'admin-gift', revision: 1 })?.ok, true);
  assert.equal(view(a.player.id).balance, 2750);
  assert.equal(view(b.player.id).balance, 3500);
  assert.equal(send(a.player.id, { type: 'economy', action: 'loan', revision: 2, amount: 501 })?.ok, true);
  assert.deepEqual(view(a.player.id).loan, { principal: 501, remaining: 552 });
  assert.equal(send(a.player.id, { type: 'economy', action: 'loan', revision: 3, amount: 1 })?.ok, false);
  assert.equal(send(a.player.id, { type: 'economy', action: 'repay', revision: 3, amount: 252 })?.ok, true);

  const restored = new Game({
    vibeTribe: true,
    now: game.now,
    world: parseWorld(serializeWorld(game.exportWorld())),
  });
  const returning = restored.join('', a.token).player;
  assert.deepEqual(restored.economy.view(returning.id)?.loan, { principal: 501, remaining: 300 });
  restored.handle(returning.id, { type: 'economy', action: 'repay', revision: 4, amount: 300 });
  assert.equal(restored.economy.view(returning.id)?.loan, null);
  assert.equal(returning.money, 2699);
});

test('admin starter grants are committed once in registration and roll back on failure', async () => {
  const { game, send } = fixture();
  const admin = game.join('Administrator');
  const guest = game.join('New resident');
  profileForToken(game, admin.token)!.account = account('economy_admin');
  game.options.adminProfileId = admin.player.id;
  assert.equal(
    send(admin.player.id, { type: 'economy', action: 'set-starter-grant', revision: 0, amount: 500 })?.ok,
    true,
  );
  let fail = true;
  const accounts = new Accounts(
    game,
    () => {
      serializeWorld(game.exportWorld());
      if (fail) throw new Error('simulated account save failure');
    },
    () => {},
    () => false,
  );
  const password = 'A test passphrase for economy only';
  const request = (action: 'register' | 'login', token?: string) =>
    handleHttp(
      new Request('https://fixture.invalid/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, username: 'registered_resident', password, token }),
      }),
      (req, res) => accounts.handle(req, res, 'economy-fixture', () => true),
    );
  assert.equal((await request('register', guest.token)).status, 503);
  assert.equal(guest.player.money, 3000);
  assert.equal(profileForToken(game, guest.token)?.account, undefined);
  fail = false;
  const registered = await request('register', guest.token);
  assert.equal(registered.status, 200);
  assert.equal(profileForToken(game, (await registered.json()).token)?.money, 3500);
  assert.equal(guest.player.money, 3500);
  const login = await request('login');
  assert.equal(login.status, 200);
  assert.equal(profileForToken(game, (await login.json()).token)?.money, 3500);
});

test('a new seller pass requires a registered property owner in reach of the mayor', () => {
  const { game, send, view } = fixture();
  const { player, token } = game.join('Workshop resident');
  const door = game.doors.find(({ id }) => id === HOUSES[0].id)!;
  const pass = { type: 'economy', action: 'apply-seller-pass', revision: 0 } as const;
  const mayor = townNpcFor('mayor')!;
  const nearMayor = { ...mayor.position, z: mayor.position.z + 1.4 };
  Object.assign(player, nearMayor);
  door.owner = player.id;
  assert.equal(send(player.id, pass)?.ok, false);
  profileForToken(game, token)!.account = account('seller');
  Object.assign(player, { x: 0, y: 0, z: 24 });
  assert.equal(view(player.id).sellerPass.eligible, true);
  assert.equal(send(player.id, pass)?.ok, false);
  assert.equal(game.economy.hasSellerPass(player.id), false);
  Object.assign(player, nearMayor);
  assert.equal(send(player.id, pass)?.ok, true);
  assert.equal(view(player.id).sellerPass.held, true);
  assert.equal(send(player.id, pass)?.ok, false);
  const restored = new Game({ vibeTribe: true, world: parseWorld(serializeWorld(game.exportWorld())) });
  assert.equal(restored.economy.hasSellerPass(player.id), true);
});
