import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { TheaterRoom } from '../server/theater.ts';
import { AIRFIELDS } from '../shared/air-travel.ts';
import { TICK_RATE } from '../shared/catalog.ts';
import { ISLAND_STREETS } from '../shared/island-venues.ts';
import { getStaticColliders, INITIAL_DOORS } from '../shared/map.ts';
import { idleInput, movePlayer, overlaps, TRIBE_MOVEMENT } from '../shared/movement.ts';
import { findLanding, SHUTTLE_CLEARANCE, SHUTTLE_STOPS } from '../shared/shuttle.ts';
import { ISLAND_PATHS, worldDeckContains } from '../shared/sky-district.ts';
import {
  insideTheater,
  THEATER_MAX_SDP,
  THEATER_MAX_VIEWERS,
  THEATER_SITE,
  type TheaterClientMessage,
  type TheaterServerMessage,
  type TheaterSignal,
} from '../shared/theater.ts';
import type { Motion } from '../shared/types.ts';

const offer = { kind: 'offer', sdp: 'v=0\r\ns=Theater\r\n' } satisfies TheaterSignal;
const answer = { kind: 'answer', sdp: 'v=0\r\ns=Viewer\r\n' } satisfies TheaterSignal;
const ice = {
  kind: 'ice',
  candidate: 'candidate:1 1 udp 2122260223 theater.local 52000 typ host',
  sdpMid: '0',
  sdpMLineIndex: 0,
} satisfies TheaterSignal;

test('visitors walk from Watch Bridge and the Tournament shuttle gate through the cinema entrance', () => {
  const boxes = getStaticColliders(INITIAL_DOORS);
  const { gate, aircraft } = AIRFIELDS.find((field) => field.id === 'police')!;
  const stop = SHUTTLE_STOPS.find((candidate) => candidate.id === 'island:police')!;
  assert.equal(insideTheater(gate), false);
  assert.deepEqual(findLanding(stop.anchor, boxes), gate);
  const wings = 3.55;
  assert.ok(Math.hypot(gate.x - aircraft.x, gate.z - aircraft.z) > SHUTTLE_CLEARANCE + wings);
  assert.ok(worldDeckContains(aircraft.x, aircraft.z, wings));
  assert.ok(!boxes.some((box) => overlaps(aircraft, box, 2, wings)));
  assert.ok(![...ISLAND_STREETS, ...ISLAND_PATHS].some(([px, pz, w, d]) =>
    Math.abs(aircraft.x - px) < w / 2 + wings && Math.abs(aircraft.z - pz) < d / 2 + wings));
  const { x, z, depth } = THEATER_SITE;
  const frontage = z + depth / 2 + 3.5;

  function visitor(startX: number, startZ: number) {
    const p: Motion = { x: startX, y: 0, z: startZ, vx: 0, vy: 0, vz: 0, grounded: true };
    return {
      p,
      walk(tx: number, tz: number) {
        const gap = () => Math.hypot(p.x - tx, p.z - tz);
        const limit = Math.ceil((gap() / TRIBE_MOVEMENT.walk + 2) * TICK_RATE);
        for (let i = 0; i < limit && gap() > 0.16; i++) {
          const yaw = Math.atan2(p.x - tx, p.z - tz);
          movePlayer(p, { ...idleInput(), forward: 1, yaw }, 1 / TICK_RATE, boxes, true);
        }
        assert.ok(gap() <= 0.16, `Walk to ${tx},${tz} stopped at ${p.x},${p.z}`);
        assert.equal(p.y, 0);
      },
    };
  }
  const bridge = visitor(-132, 0);
  bridge.walk(-169, 0);
  bridge.walk(-188, 0);
  bridge.walk(-191, 21);
  bridge.walk(-192, frontage);
  for (const guest of [bridge, visitor(gate.x, gate.z)]) {
    guest.walk(x, frontage);
    assert.equal(insideTheater(guest.p), false);
    guest.walk(x, THEATER_SITE.screenZ + 2.7);
    assert.equal(insideTheater(guest.p), true);
    guest.walk(x, frontage);
    assert.equal(insideTheater(guest.p), false);
    guest.walk(-192, frontage);
    guest.walk(-191, 21);
    guest.walk(-188, 0);
  }
});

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
