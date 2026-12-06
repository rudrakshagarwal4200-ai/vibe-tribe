import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { TheaterRoom } from '../server/theater.ts';
import {
  THEATER_MAX_SDP,
  THEATER_MAX_VIEWERS,
  THEATER_SITE,
  type TheaterClientMessage,
  type TheaterServerMessage,
  type TheaterSignal,
} from '../shared/theater.ts';

const offer = { kind: 'offer', sdp: 'v=0\r\ns=Theater\r\n' } satisfies TheaterSignal;
const answer = { kind: 'answer', sdp: 'v=0\r\ns=Viewer\r\n' } satisfies TheaterSignal;
const ice = {
  kind: 'ice',
  candidate: 'candidate:1 1 udp 2122260223 theater.local 52000 typ host',
  sdpMid: '0',
  sdpMLineIndex: 0,
} satisfies TheaterSignal;

test('theater admits one admin host and delivers only ordered room-scoped WebRTC signaling', () => {
  const nearby = new Set(['admin', 'viewer', 'other']);
  let administrator = true;
  const messages: { id: string; message: TheaterServerMessage }[] = [];
  const room = new TheaterRoom({
    canWatch: (id) => nearby.has(id),
    canHost: (id) => id === 'admin' && administrator,
    send: (id, message) => messages.push({ id, message }),
  });
  const enter = (id: string, action: 'watch' | 'leave' | 'start' | 'stop') =>
    room.handle(id, { type: 'theater', action });
  enter('outsider', 'watch');
  enter('viewer', 'watch');
  enter('viewer', 'start');
  assert.deepEqual(messages.at(-1)?.message, {
    type: 'theater-state',
    watching: true,
    hosting: false,
    session: null,
    error: 'A district admin inside the theater can start a show.',
  });
  messages.length = 0;
  enter('admin', 'start');
  const active = messages[0]?.message;
  assert.ok(
    messages[0].id === 'admin' && active?.type === 'theater-state' && active.hosting && active.session,
  );
  const sessionId = active.session;
  assert.deepEqual(messages[2], {
    id: 'admin',
    message: { type: 'theater-peer', session: active.session, peer: 'viewer', joined: true },
  });
  enter('other', 'watch');
  assert.equal(messages.at(-1)?.message.type, 'theater-peer');

  const send = (id: string, peer: string, signal: TheaterSignal, session = sessionId) =>
    room.handle(id, { type: 'theater', action: 'signal', peer, signal, session });
  messages.length = 0;
  send('viewer', 'other', ice);
  send('viewer', 'admin', offer);
  send('admin', 'viewer', answer);
  send('admin', 'outsider', offer);
  send('outsider', 'admin', ice);
  send('admin', 'viewer', offer, 'expired-session');
  send('admin', 'viewer', { kind: 'offer', sdp: 'v=0\r\n' + 'a'.repeat(THEATER_MAX_SDP) });
  assert.equal(messages.length, 0);
  send('admin', 'viewer', offer);
  send('viewer', 'admin', answer);
  send('viewer', 'admin', ice);
  assert.deepEqual(
    messages.map(({ id }) => id),
    ['viewer', 'admin', 'admin'],
  );
  assert.deepEqual(
    messages.map(({ message }) => message.type),
    ['theater-signal', 'theater-signal', 'theater-signal'],
  );
  messages.length = 0;
  enter('viewer', 'stop');
  assert.equal(messages.length, 0);
  nearby.delete('other');
  room.reconcile();
  assert.deepEqual(messages[0], {
    id: 'admin',
    message: { type: 'theater-peer', session: active.session, peer: 'other', joined: false },
  });
  messages.length = 0;
  administrator = false;
  room.reconcile();
  assert.ok(messages.every(({ message }) => message.type === 'theater-state' && message.session === null));
  assert.equal(messages.length, 2);
});

test('theater bounds viewer count and ICE forwarding and clears membership on disconnect', () => {
  let now = 0;
  const messages: { id: string; message: TheaterServerMessage }[] = [];
  const room = new TheaterRoom({
    canHost: (id) => id === 'host',
    canWatch: () => true,
    send: (id, message) => messages.push({ id, message }),
    now: () => now,
  });
  room.handle('host', { type: 'theater', action: 'start' });
  const state = messages[0]?.message;
  assert.ok(state?.type === 'theater-state' && state.session);
  for (let i = 0; i <= THEATER_MAX_VIEWERS; i++)
    room.handle('viewer' + i, { type: 'theater', action: 'watch' });
  assert.equal(messages.filter(({ message }) => message.type === 'theater-peer').length, THEATER_MAX_VIEWERS);
  const full = messages.at(-1)?.message;
  assert.ok(full?.type === 'theater-state' && !full.watching);
  messages.length = 0;
  const signal = {
    type: 'theater',
    action: 'signal',
    session: state.session,
    peer: 'host',
    signal: ice,
  } satisfies TheaterClientMessage;
  for (let i = 0; i < 80; i++) room.handle('viewer0', signal);
  assert.equal(messages.length, 65);
  now += 10_000;
  room.handle('viewer0', signal);
  assert.equal(messages.length, 66);
  messages.length = 0;
  room.disconnect('host');
  assert.equal(messages.length, THEATER_MAX_VIEWERS);
  assert.ok(messages.every(({ message }) => message.type === 'theater-state' && message.session === null));
  room.handle('viewer0', signal);
  assert.equal(messages.length, THEATER_MAX_VIEWERS);
});

test('game theater messages use actual presence and admin state and stay targeted', () => {
  const game = new Game({ vibeTribe: true });
  const admin = game.join('Projectionist').player;
  const viewer = game.join('Audience').player;
  const outsider = game.join('Outside').player;
  const received: { id?: string; type: string }[] = [];
  game.onEvent = (event, id) => received.push({ id, type: event.type });
  admin.admin = true;
  Object.assign(admin, THEATER_SITE);
  Object.assign(viewer, THEATER_SITE);
  game.handle(viewer.id, { type: 'theater', action: 'watch' });
  game.handle(admin.id, { type: 'theater', action: 'start' });
  assert.ok(received.some(({ id, type }) => id === admin.id && type === 'theater-peer'));
  assert.ok(received.every(({ id }) => id === viewer.id || id === admin.id));
  received.length = 0;
  game.disconnect(admin.id);
  assert.ok(received.some(({ id, type }) => id === viewer.id && type === 'theater-state'));
  assert.equal(
    received.some(({ id, type }) => id === outsider.id && type.startsWith('theater-')),
    false,
  );
});
