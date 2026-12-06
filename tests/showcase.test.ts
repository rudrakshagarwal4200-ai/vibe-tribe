import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { parseWorld, serializeWorld } from '../server/persistence.ts';
import { validProposal } from '../server/studio-data.ts';
import { VIBE_BLOCKS } from '../shared/map.ts';
import { overlaps } from '../shared/movement.ts';
import { BRAND_ROOMS, SHOWCASE_SHUTTLE, SHOWCASE_STOPS, onShowcase } from '../shared/showcase.ts';
import { SHOWCASE_INTERIORS } from '../shared/showcase-interiors.ts';
import type { GameEvent } from '../shared/types.ts';
import { studioLayoutBoxes, studioLayoutFits } from '../shared/vibe-studio.ts';

test('public showcase shuttle carries multiple visitors vertically and reconnects at a safe stop', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const first = game.join('First visitor');
  const second = game.join('Second visitor');
  const [mainland, upper] = SHOWCASE_STOPS;
  assert.ok(!VIBE_BLOCKS.some((box) => overlaps(mainland, box, 1.78, 2.75)), 'mainland pad is clear');
  const move = (player: typeof first.player) =>
    game.handle(player.id, { type: 'shuttle', action: 'showcase' });
  const craft = () => game.snapshot().shuttles!.find(({ house }) => house === SHOWCASE_SHUTTLE)!;
  const advance = (milliseconds: number) => {
    now += milliseconds;
    game.step(1 / 30);
  };
  move(first.player);
  assert.equal(craft().phase, 'ready', 'remote interaction does not summon or board');
  advance(100);
  for (const { player } of [first, second]) {
    Object.assign(player, { x: mainland.x, y: mainland.y, z: mainland.z, grounded: true });
    move(player);
  }
  assert.deepEqual(craft().riders, [first.player.id, second.player.id]);
  for (let i = 0; i < 130; i++) advance(33.33);
  assert.equal(craft().phase, 'flying');
  assert.equal(craft().x, mainland.x);
  assert.equal(craft().z, mainland.z);
  assert.equal(first.player.y, second.player.y);
  assert.ok(first.player.y > 0 && first.player.y < upper.y);
  game.disconnect(second.player.id);
  const rejoined = game.join(second.player.name, second.token).player;
  assert.equal(rejoined.y, mainland.y);
  for (let i = 0; i < 240; i++) advance(33.33);
  assert.equal(first.player.y, upper.y);
  assert.equal(first.player.grounded, true);
  assert.equal(onShowcase(first.player.x, first.player.y, first.player.z, 0.35), true);
  move(first.player);
  for (let i = 0; i < 300; i++) advance(33.33);
  assert.equal(first.player.y, mainland.y);
  assert.equal(first.player.grounded, true);
  assert.equal(craft().phase, 'ready');
});

test('all showcase interiors fit their room and an operator can update one without changing other houses', () => {
  const base = new Game({ vibeTribe: true });
  const admin = base.join('showcase_admin');
  [...base.profiles.values()].find(({ id }) => id === admin.player.id)!.account = {
    username: 'showcase_admin',
    passwordHash: `scrypt$32768$8$3$${'0'.repeat(32)}$${'0'.repeat(64)}`,
  };
  const game = new Game({ vibeTribe: true, adminProfileId: admin.player.id, world: base.exportWorld() });
  const curator = game.join(admin.player.name, admin.token).player;
  const visitor = game.join('Showcase visitor').player;
  for (const room of BRAND_ROOMS) {
    const proposal = SHOWCASE_INTERIORS[room.id];
    assert.ok(proposal && validProposal(proposal) && studioLayoutFits(room.id, proposal.layout!), room.name);
    assert.ok(
      studioLayoutBoxes(room.id, proposal.layout!).every((box) => box.y > room.y),
      room.name,
    );
    assert.deepEqual(game.studio.published(room.id)?.proposal, { ...proposal, projectUrl: room.url });
  }
  assert.equal(game.studio.view(curator.id).showcase?.length, 10);
  assert.equal(game.studio.view(visitor.id).showcase, undefined);
  const [{ id: house }, { id: another }] = BRAND_ROOMS;
  const events: GameEvent[] = [];
  game.onEvent = (event) => events.push(event);
  game.studio.handle(visitor, { type: 'studio', action: 'issue-key', house });
  assert.equal(
    events.some((event) => event.type === 'studio-result' && event.ok),
    false,
  );
  events.length = 0;
  game.studio.handle(curator, { type: 'studio', action: 'issue-key', house });
  const auth = events.find((event) => event.type === 'studio-result' && event.ok);
  assert.equal(auth?.type, 'studio-result');
  assert.ok(auth.apiKey);
  assert.equal(game.studio.keyOwner(auth.apiKey)?.house, house);
  const proposal = { ...SHOWCASE_INTERIORS[house], title: 'New curated layout' };
  game.studio.saveDraft(curator.id, house, proposal);
  assert.equal(game.studio.published(house)?.proposal.title, SHOWCASE_INTERIORS[house].title);
  game.studio.submit(curator.id, house);
  const revision = game.studio.view(curator.id).review.find((room) => room.house === house)!.revision;
  game.studio.handle(curator, { type: 'studio', action: 'review', house, revision, approve: true });
  const saved = parseWorld(serializeWorld(game.exportWorld()));
  const restored = new Game({ vibeTribe: true, adminProfileId: curator.id, world: saved });
  assert.equal(restored.studio.published(house)?.proposal.title, proposal.title);
  assert.equal(restored.studio.published(another)?.proposal.title, SHOWCASE_INTERIORS[another].title);
  assert.ok(!restored.doors.some((door) => door.id === house));
});
