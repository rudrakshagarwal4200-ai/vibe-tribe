import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import {
  ARENA,
  BAZAAR_SHOPS,
  BRAND_ROOMS,
  ISLAND_STREETS,
  ISLAND_VENUES,
  MEETUP_STALLS,
  SHOWCASE,
  atVenue,
} from '../shared/island-venues.ts';
import { HOUSES, VIBE_BLOCKS, insideBuilding } from '../shared/map.ts';
import { movePlayer, idleInput } from '../shared/movement.ts';
import { deckAt } from '../shared/sky-district.ts';
import type { GameEvent } from '../shared/types.ts';
import { onShowcase } from '../shared/showcase.ts';

test('ten independent brand rooms and the island service roads fit their decks', () => {
  const footprints = [
    ...ISLAND_VENUES.filter((venue) => !('y' in venue)).map(({ x, z, width, depth }) => [x, z, width, depth]),
    ...ISLAND_STREETS,
  ];
  for (const [x, z, width, depth] of footprints) {
    const deck = deckAt(x, z);
    assert.ok(deck);
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        assert.equal(deckAt(x + (side * width) / 2, z + (end * depth) / 2, 0.8), deck);
  }
  assert.equal(new Set(BRAND_ROOMS.map(({ id }) => id)).size, 10);
  assert.equal(new Set(BRAND_ROOMS.map(({ url }) => url)).size, 10);
  assert.equal(new Set(BRAND_ROOMS.map(({ width, depth, height }) => `${width},${depth},${height}`)).size, 10);
  for (const room of BRAND_ROOMS) {
    const { x, y, z, width, depth, front, name } = room;
    for (const side of [-1, 1]) for (const end of [-1, 1])
      assert.ok(onShowcase(x + side * width / 2, y, z + end * depth / 2, 0.8), name + ' footprint');
    assert.equal(atVenue({ x, y: 0, z }, room), false);
    const visitor = { x, y, z: z + (depth / 2 + 0.9) * front, vy: 0, grounded: true };
    const input = { ...idleInput(), forward: 1, yaw: front === 1 ? 0 : Math.PI };
    assert.equal(insideBuilding(visitor), false);
    for (let frame = 0; frame < 30; frame++) movePlayer(visitor, input, 1 / 30, VIBE_BLOCKS, true);
    assert.ok(insideBuilding(visitor), name + ' entrance');
    for (let frame = 0; frame < 30; frame++)
      movePlayer(visitor, { ...input, forward: -1 }, 1 / 30, VIBE_BLOCKS, true);
    assert.equal(insideBuilding(visitor), false, name + ' exit');
  }
});

test('meetup groups are first-come and only deliver local text to members while inside', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const host = game.join('Group host').player;
  const attendee = game.join('Group member').player;
  const stranger = game.join('Bystander').player;
  const received: { event: GameEvent; id?: string }[] = [];
  game.onEvent = (event, id) => received.push({ event, id });
  const [group, adjacent] = MEETUP_STALLS;
  Object.assign(host, group);
  Object.assign(attendee, group);
  Object.assign(stranger, adjacent);
  game.handle(host.id, { type: 'island', action: 'claim', stall: 0, name: 'Website club' });
  game.handle(stranger.id, { type: 'island', action: 'claim', stall: 0, name: 'Duplicate claim' });
  assert.equal(game.islands.groupFor(attendee.id)?.name, 'Website club');
  assert.equal(game.islands.groupFor(stranger.id), undefined);
  game.chat(host, 'A private meetup message');
  assert.deepEqual(
    received.filter(({ event }) => event.type === 'chat').map(({ id }) => id),
    [host.id, attendee.id],
  );
  now += 1000;
  game.handle(stranger.id, { type: 'island', action: 'release', stall: 0 });
  assert.ok(game.islands.groupFor(attendee.id));
  game.disconnect(host.id);
  assert.equal(game.islands.groupFor(attendee.id), undefined);
});

test('the arena runs a two-player match and bazaar checkout is local and durable', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const left = game.join('Left fighter').player;
  const right = game.join('Right fighter').player;
  const scoreboard: Extract<GameEvent, { type: 'tournament-match' }>[] = [];
  game.onEvent = (event) => {
    if (event.type === 'tournament-match') scoreboard.push(event);
  };
  game.handle(left.id, { type: 'tournament', action: 'queue', style: 'volt' });
  assert.equal(game.tournament.fighting(left.id), false);
  Object.assign(left, { x: ARENA.x, y: 0, z: ARENA.z + 5.8 });
  Object.assign(right, { x: ARENA.x, y: 0, z: ARENA.z + 5.9 });
  game.handle(left.id, { type: 'tournament', action: 'queue', style: 'volt' });
  game.handle(right.id, { type: 'tournament', action: 'queue', style: 'onyx' });
  assert.equal(game.tournament.fighting(left.id), true);
  const tick = () => {
    now += 1000 / 30;
    game.step();
  };
  for (let index = 0; index < 75; index++) tick();
  game.handle(left.id, { type: 'tournament', action: 'input', keys: { move: 1 } });
  for (let index = 0; index < 24; index++) tick();
  game.handle(left.id, { type: 'tournament', action: 'input', keys: { punch: true } });
  for (let index = 0; index < 40; index++) tick();
  assert.ok(scoreboard.some(({ hp }) => hp[1] < 100));
  assert.equal(right.health, 100);
  game.handle(left.id, { type: 'tournament', action: 'leave' });
  assert.equal(game.tournament.fighting(right.id), false);

  const shirt = BAZAAR_SHOPS[0];
  const purchase = { type: 'economy', action: 'buy-npc', product: shirt.id, revision: 0 } as const;
  game.handle(left.id, purchase);
  assert.equal(game.economy.owns(left.id, shirt.id), false);
  now += 1000;
  Object.assign(left, { x: shirt.x, y: 0, z: shirt.z });
  game.handle(left.id, purchase);
  assert.ok(game.economy.owns(left.id, shirt.id));
  assert.equal(game.snapshot().players.find(({ id }) => id === left.id)?.wardrobe, 1);
  const restored = new Game({ vibeTribe: true, world: game.exportWorld() });
  assert.ok(restored.economy.owns(left.id, shirt.id));
  const house = HOUSES[0].id;
  game.doors.find(({ id }) => id === house)!.owner = left.id;
  const homeware = BAZAAR_SHOPS[3];
  now += 1000;
  Object.assign(left, { x: homeware.x, y: 0, z: homeware.z });
  game.handle(left.id, { ...purchase, product: homeware.id, revision: 1 });
  game.handle(left.id, { type: 'island', action: 'add-decor' });
  assert.equal(game.studio.ownedDraft(left.id, house).draft?.layout?.length, 3);
  assert.equal(game.studio.published(house), undefined);
});

test('only the local admin can schedule a showcase video, audio and image', () => {
  const game = new Game({ vibeTribe: true });
  const admin = game.join('Showcase operator').player;
  const viewer = game.join('Visitor').player;
  let count = 0;
  game.onEvent = (event) => {
    if (event.type === 'island-state') count = event.slides.length;
  };
  Object.assign(admin, { x: SHOWCASE.x, y: SHOWCASE.y, z: SHOWCASE.z, admin: true });
  Object.assign(viewer, { x: SHOWCASE.x, y: SHOWCASE.y, z: SHOWCASE.z });
  const slides = [
    { kind: 'video', url: 'https://media.example.com/intro.mp4', seconds: 14 },
    { kind: 'audio', url: 'https://media.example.com/theme.ogg', seconds: 17 },
    { kind: 'image', url: 'https://media.example.com/poster.png', seconds: 12 },
  ] as const;
  game.handle(viewer.id, { type: 'island', action: 'playlist', slides: [...slides] });
  assert.equal(count, 0);
  game.handle(admin.id, { type: 'island', action: 'playlist', slides: [...slides] });
  assert.equal(count, 3);
});
