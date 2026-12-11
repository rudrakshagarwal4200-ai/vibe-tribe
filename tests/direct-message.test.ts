import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.ts';
import { MEETUP_STALLS } from '../shared/island-venues.ts';
import type { GameEvent } from '../shared/types.ts';

test('direct messages resolve exact recipients and never fan out to bystanders or invalid targets', () => {
  let now = 100_000;
  const game = new Game({ now: () => now });
  const a = game.join('Alice').player;
  const b = game.join('Morgan Vale').player;
  game.join('Morgan');
  const events: { e: GameEvent; to?: string }[] = [];
  const logs: { recipientId?: string; text: string }[] = [];
  game.onEvent = (e, to) => events.push({ e, to });
  game.onChat = (entry) => logs.push(entry);
  const send = (text: string) => {
    now += 800;
    events.length = 0;
    game.handle(a.id, { type: 'chat', text });
  };
  for (const address of ['"morgan vale"', b.id]) {
    send(`/PM ${address} Meet <here>`);
    assert.deepEqual(
      events.map(({ to }) => to),
      [a.id, b.id],
    );
    assert.ok(
      events.every(
        ({ e }) =>
          e.type === 'chat' && e.channel === 'pm' && e.text === 'Meet <here>' && e.recipientName === b.name,
      ),
    );
    assert.equal(logs.at(-1)?.recipientId, b.id);
    game.handle(a.id, { type: 'chat', text: `/pm ${b.id} spam` });
    assert.equal(events.length, 2);
  }
  assert.equal(logs.length, 2, 'one log per accepted message');
  for (const text of [
    '/pm',
    '/pm "Morgan Vale"',
    '/pm "Missing" hello',
    '/pm Alice hello',
    '/pm "Morgan Va" hello',
    '/pm "Morgan Vale hello',
  ]) {
    send(text);
    assert.ok(events.every(({ e, to }) => e.type === 'notice' && to === a.id));
    assert.equal(logs.length, 2);
  }
  game.disconnect(b.id);
  send(`/pm ${b.id} offline`);
  assert.equal(logs.length, 2);
  assert.ok(events.every(({ e }) => e.type === 'notice'));
});

test('a meetup delivers direct messages only to the pair and ordinary text only to the stall', () => {
  let now = 100_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const sender = game.join('Alex').player;
  const recipient = game.join('Morgan Vale').player;
  const bystander = game.join('Sam').player;
  const { x, z } = MEETUP_STALLS[0];
  for (const player of [sender, bystander]) Object.assign(player, { x, y: 0, z });
  game.handle(sender.id, { type: 'island', action: 'claim', stall: 0, name: 'Book club' });
  assert.equal(game.islands.groupFor(bystander.id)?.host, sender.id);
  assert.equal(game.islands.groupFor(recipient.id), undefined);

  const events: { event: GameEvent; to?: string }[] = [];
  const logs: { channel: string; recipientId?: string; text: string }[] = [];
  game.onEvent = (event, to) => events.push({ event, to });
  game.onChat = (entry) => logs.push(entry);
  function send(text: string) {
    now += 800;
    events.length = 0;
    game.handle(sender.id, { type: 'chat', text });
  }
  const recipients = () => events.map(({ to }) => to).sort();
  for (const address of [recipient.id, '"Morgan Vale"']) {
    send(`/PM ${address} Save a seat`);
    assert.deepEqual(recipients(), [sender.id, recipient.id].sort());
    assert.ok(events.every(({ event }) => event.type === 'chat' && event.channel === 'pm' && event.text === 'Save a seat'));
    assert.equal(logs.at(-1)?.recipientId, recipient.id);
    assert.equal(logs.at(-1)?.channel, 'pm');
    Object.assign(recipient, { x, y: 0, z });
  }
  send('/pm Missing Save a seat');
  assert.deepEqual(recipients(), [sender.id]);
  assert.equal(events[0].event.type, 'notice');
  assert.equal(logs.length, 2);
  Object.assign(recipient, { x: 0, y: 0, z: 0 });
  send('Welcome to the book club');
  assert.deepEqual(recipients(), [sender.id, bystander.id].sort());
  assert.ok(events.every(({ event }) => event.type === 'chat' && event.channel === 'group' && event.text === 'Welcome to the book club'));
  assert.equal(logs.length, 3);
  assert.equal(logs.at(-1)?.channel, 'group');
});
