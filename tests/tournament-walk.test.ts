import assert from 'node:assert/strict';
import { test } from 'node:test';
import { islandTarget } from '../client/island-venues.ts';
import { TournamentControls } from '../client/tournament.ts';
import { Game } from '../server/game.ts';
import { TICK_RATE } from '../shared/catalog.ts';
import { ARENA } from '../shared/island-venues.ts';
import { getStaticColliders } from '../shared/map.ts';
import { idleInput, movePlayer, TRIBE_MOVEMENT } from '../shared/movement.ts';
import type { TournamentView } from '../shared/tournament.ts';

test('the ring prompt and queue admit the same positions at each edge and above the floor', () => {
  const game = new Game({ vibeTribe: true });
  const { player } = game.join('Ring visitor');
  let queued = false;
  game.onEvent = (event, id) => {
    if (id === player.id && event.type === 'tournament-state') queued = event.phase === 'queued';
  };
  const check = (x: number, y: number, z: number, expected: boolean) => {
    Object.assign(player, { x, y, z });
    assert.equal(islandTarget(player)?.id === ARENA.id, expected);
    game.handle(player.id, { type: 'tournament', action: 'queue', style: 'volt' });
    assert.equal(queued, expected);
    game.handle(player.id, { type: 'tournament', action: 'leave' });
    assert.equal(queued, false);
  };
  for (const side of [-1, 1]) {
    for (const gap of [0, 0.3]) {
      check(ARENA.x + side * (ARENA.width / 2 + gap), 0, ARENA.z, gap === 0);
      check(ARENA.x, 0, ARENA.z + side * (ARENA.depth / 2 + gap), gap === 0);
    }
  }
  check(ARENA.x, 0.5, ARENA.z, true);
  check(ARENA.x, 0.51, ARENA.z, false);
});

test('two residents walk Watch Bridge, choose styles, play with separate health, leave and reconnect', (t) => {
  class Element {
    hidden = false;
    textContent = '';
    children: Element[] = [];
    append(...children: Element[]) { this.children.push(...children); }
  }
  const body = new Element();
  for (const [name, value] of Object.entries({
    document: { body, createElement: () => new Element() },
    window: new EventTarget(),
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }

  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const colliders = getStaticColliders(game.doors);
  const entrants = ['Aster', 'Birch'].map((name, index) => {
    const { player, token } = game.join(name);
    assert.equal(Boolean(player.admin), false);
    const offset = index ? 0.5 : -0.5;
    Object.assign(player, { x: -129, y: 0, z: offset, grounded: true, health: 70 + index });
    let metres = 0;
    for (const [x, z] of [[-185, offset], [-185, -11], [ARENA.x + offset, ARENA.z + 5.8]]) {
      const remaining = () => Math.hypot(x - player.x, z - player.z);
      const limit = Math.ceil((remaining() / TRIBE_MOVEMENT.walk + 2) * TICK_RATE);
      for (let frame = 0; remaining() > 0.15 && frame < limit; frame++) {
        const { x: fromX, z: fromZ } = player;
        movePlayer(player, { ...idleInput(), forward: 1, yaw: Math.atan2(fromX - x, fromZ - z) },
          1 / TICK_RATE, colliders, true);
        metres += Math.hypot(fromX - player.x, fromZ - player.z);
      }
      assert.ok(remaining() <= 0.15, name + ' could not reach the next waypoint');
    }
    assert.equal(islandTarget(player)?.id, ARENA.id);
    const ui = new TournamentControls((msg) => game.handle(player.id, msg), () => {});
    const choose = (label: string) => {
      const options = [...ui.render().matchAll(/data-action="tournament-queue" data-target="([^"]+)">([^<]+)</g)];
      const style = options.find((option) => option[2] === label)?.[1];
      assert.ok(style, label + ' must be selectable');
      game.handle(player.id, { type: 'tournament', action: 'queue', style });
    };
    const key = (code: string, down: boolean) =>
      ui.key({ code, repeat: false, preventDefault() {} } as KeyboardEvent, down);
    return { player, token, ui, choose, key, metres };
  });
  const [first, second] = entrants;
  const scores: Extract<TournamentView, { type: 'tournament-match' }>[] = [];
  game.onEvent = (event, id) => {
    if (event.type !== 'tournament-state' && event.type !== 'tournament-match') return;
    const recipient = entrants.find(({ player }) => player.id === id);
    assert.ok(recipient, 'arena events must be addressed to a participant');
    recipient.ui.receive(event);
    if (event.type === 'tournament-match') scores.push(event);
  };
  const advance = (frames: number) => {
    for (let i = 0; i < frames; i++) { now += 1000 / TICK_RATE; game.step(); }
  };
  first.choose('Mobility');
  assert.match(first.ui.render(), /Waiting for another player/);
  assert.match(first.ui.render(), /Leave queue/);
  game.handle(first.player.id, { type: 'tournament', action: 'queue', style: 'onyx' });
  advance(90);
  assert.equal(scores.length, 0, 'queuing twice must not create a solo match');
  assert.equal(first.ui.queued, true);
  game.handle(first.player.id, { type: 'tournament', action: 'leave' });
  assert.equal(first.ui.queued, false);
  first.choose('Balanced');
  second.choose('Counter');
  assert.deepEqual(scores[0].names, ['Aster', 'Birch']);
  assert.deepEqual(scores[0].hp, [100, 100]);
  for (const root of body.children) {
    assert.equal(root.hidden, false);
    assert.match(root.children[0].textContent, /Aster.*Get ready.*Birch/);
  }
  advance(75);
  first.key('KeyD', true);
  advance(24);
  first.key('KeyD', false);
  first.key('KeyJ', true);
  advance(40);
  first.key('KeyJ', false);
  const matchHp = Math.min(...scores.map(({ hp }) => hp[1]));
  assert.ok(matchHp < 100);
  assert.deepEqual(entrants.map(({ player }) => player.health), [70, 71]);
  assert.equal(first.key('Escape', true), true);
  for (const [index, { ui, player }] of entrants.entries()) {
    assert.equal(game.tournament.fighting(player.id), false);
    assert.equal(ui.playing, false);
    assert.equal(body.children[index].hidden, true);
    assert.equal(player.z, ARENA.z + 5.8);
  }
  first.choose('Balanced');
  second.choose('Mobility');
  assert.equal(second.ui.playing, true);
  game.disconnect(second.player.id);
  assert.equal(first.ui.playing, false);
  const returning = game.join('Birch', second.token);
  assert.equal(returning.returning, true);
  assert.equal(returning.player.id, second.player.id);
  assert.equal(game.tournament.fighting(returning.player.id), false);
  assert.equal(returning.player.z, ARENA.z + 5.8);
  t.diagnostic('Watch Bridge walks: ' + entrants.map(({ metres }) => metres.toFixed(2)).join(' and ') +
    ' m; second match health ' + matchHp + '/100, city health 70 and 71.');
});
