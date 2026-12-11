import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { PhoneDirectory } from '../server/vibe-phone.ts';
import { VoiceRelay, type VoiceSocket } from '../server/voice.ts';
import {
  PHONE_NUMBER_PATTERN,
  PHONE_RING_MS,
  phoneVoiceTag,
  tagPhoneVoiceFrame,
} from '../shared/vibe-phone.ts';
import type { PhoneServerMessage, PhoneTextMessage } from '../shared/vibe-phone.ts';
import {
  decodeVoiceFrame,
  encodeVoiceFrame,
  VOICE_FRAME_BYTES,
  VOICE_ID_BYTES,
  VOICE_SAMPLES,
} from '../shared/voice.ts';

test('phone numbers are unique among live residents and only the intended recipient can answer', () => {
  let now = 3000;
  const a = 'a1234567-a000-4000-8000-000000000001';
  const b = 'a1234567-a000-4000-8000-000000000002';
  const c = 'a1234567-a000-4000-8000-000000000003';
  const names = new Map([
    [a, 'Alice'],
    [b, 'Bailey'],
    [c, 'Casey'],
  ]);
  const messages = new Map<string, PhoneServerMessage>();
  const phone = new PhoneDirectory(
    (id) => (names.has(id) ? { name: names.get(id)!, deadUntil: 0 } : undefined),
    (id, message) => messages.set(id, message),
    () => now,
  );
  const [first, second, third] = [a, b, c].map((id) => phone.connect(id));
  assert.ok([first, second, third].every((number) => PHONE_NUMBER_PATTERN.test(number)));
  assert.equal(new Set([first, second, third]).size, 3);
  assert.equal(phone.connect(a), first);

  phone.handle(a, { type: 'phone-dial', number: second });
  const call = messages.get(a)?.call;
  assert.equal(call?.state, 'outgoing');
  assert.equal(call?.peerNumber, second);
  assert.equal(messages.get(b)?.call?.state, 'incoming');
  assert.equal(messages.get(b)?.call?.peerNumber, first);
  assert.equal(messages.has(c), false);
  assert.equal(phone.voiceRoute(a), undefined);

  phone.handle(a, { type: 'phone-answer', callId: call!.id });
  phone.handle(c, { type: 'phone-answer', callId: call!.id });
  assert.equal(phone.voiceRoute(a), undefined);
  phone.handle(c, { type: 'phone-dial', number: second });
  assert.match(messages.get(c)?.message ?? '', /busy/);
  phone.handle(b, { type: 'phone-answer', callId: call!.id });
  assert.deepEqual(phone.voiceRoute(a), { id: call!.id, peerId: b });
  assert.deepEqual(phone.voiceRoute(b), { id: call!.id, peerId: a });
  phone.disconnect(a);
  assert.equal(phone.voiceRoute(b), undefined);
  assert.equal(messages.get(b)?.call, null);
  assert.match(messages.get(b)?.message ?? '', /disconnected/);
  assert.equal(phone.connect(a), first);

  now += 3000;
  phone.handle(a, { type: 'phone-dial', number: second });
  const secondCall = messages.get(b)?.call;
  assert.equal(secondCall?.state, 'incoming');
  phone.handle(b, { type: 'phone-answer', callId: call!.id });
  assert.equal(phone.voiceRoute(a), undefined);
  phone.handle(b, { type: 'phone-decline', callId: secondCall!.id });
  assert.match(messages.get(a)?.message ?? '', /declined/);

  now += 3000;
  phone.handle(a, { type: 'phone-dial', number: second });
  const expiredCall = messages.get(b)?.call;
  now += PHONE_RING_MS;
  phone.handle(b, { type: 'phone-answer', callId: expiredCall!.id });
  assert.equal(phone.voiceRoute(a), undefined);
  assert.match(messages.get(a)?.message ?? '', /No answer/);
});

test('two residents can exchange texts, and get useful answers for wrong or disconnected numbers', () => {
  let now = 10_000;
  const game = new Game({ vibeTribe: true, now: () => now });
  const alice = game.join('Alice').player;
  const bailey = game.join('Bailey').player;
  const first = game.phone.connect(alice.id);
  const second = game.phone.connect(bailey.id);
  const unused = ['5550000', '5550001', '5550002'].find((n) => n !== first && n !== second)!;
  const messages: { to: string | undefined; event: PhoneServerMessage | PhoneTextMessage }[] = [];
  game.onEvent = (event, to) => {
    if (event.type === 'phone-text' || event.type === 'phone-text-error' || event.type === 'phone-state')
      messages.push({ to, event });
  };
  const rejected = (number: string) => {
    now += 2100;
    game.handle(alice.id, { type: 'phone-dial', number });
    game.handle(alice.id, { type: 'phone-text', number, text: 'Are you there?' });
    assert.deepEqual(messages.splice(0), [
      { to: alice.id, event: { type: 'phone-state', call: null, message: 'That number is unavailable.' } },
      { to: alice.id, event: { type: 'phone-text-error', message: 'This resident is unavailable.' } },
    ]);
  };
  rejected(unused);
  now += 2100;
  for (const [sender, peer, from, to, text] of [
    [alice, bailey, first, second, 'Meet at the bridge?'],
    [bailey, alice, second, first, 'On my way!'],
  ] as const) {
    game.handle(sender.id, { type: 'phone-text', number: to, text, peerId: peer.id });
    const receipts = messages.splice(0);
    const event = receipts[0]?.event;
    assert.ok(event?.type === 'phone-text' && event.id);
    assert.deepEqual(receipts, [
      { to: sender.id, event: { type: 'phone-text', id: event.id, direction: 'sent', peerId: peer.id, peerName: peer.name, peerNumber: to, text } },
      { to: peer.id, event: { type: 'phone-text', id: event.id, direction: 'received', peerId: sender.id, peerName: sender.name, peerNumber: from, text } },
    ]);
  }
  game.disconnect(bailey.id);
  rejected(second);
});

class AudioSocket implements VoiceSocket {
  readyState = 1;
  packets: Uint8Array[] = [];
  private onMessage?: (event: { data: string | ArrayBuffer }) => void;

  send(data: string | Uint8Array): void {
    if (typeof data !== 'string') this.packets.push(data);
  }

  close(): void {
    this.readyState = 3;
  }

  addEventListener(
    type: 'message' | 'close' | 'error',
    listener: (event: { data: string | ArrayBuffer }) => void,
  ): void {
    if (type === 'message') this.onMessage = listener;
  }

  receive(data: string | ArrayBuffer): void {
    this.onMessage?.({ data });
  }
}

test('call voice crosses distance only between the accepted pair and never falls back to proximity', () => {
  const game = new Game();
  const [a, b, c, d] = ['Alice', 'Bailey', 'Casey', 'Devon'].map((name) => game.join(name).player);
  [a, b, c, d].forEach((player, index) =>
    Object.assign(player, { x: index === 1 ? 80 : index, y: 0, z: 24 }),
  );
  const messages = new Map<string, PhoneServerMessage>();
  const phone = new PhoneDirectory(
    (id) => game.players.get(id),
    (id, message) => messages.set(id, message),
  );
  const relay = new VoiceRelay({ players: game.players, phone });
  const sequence = new Map<AudioSocket, number>();
  const [alice, bailey, casey, devon] = [a, b, c, d].map((player) => {
    const socket = new AudioSocket();
    const ticket = relay.register(player.id);
    relay.connect(socket, 'fixture');
    socket.receive(JSON.stringify({ type: 'join', ticket }));
    socket.receive(JSON.stringify({ type: 'config', listening: true, transmitting: true, muted: [] }));
    phone.connect(player.id);
    return socket;
  });
  const speak = (socket: AudioSocket, callId?: string) => {
    const next = (sequence.get(socket) ?? 0) + 1;
    sequence.set(socket, next);
    const frame = encodeVoiceFrame(new Float32Array(VOICE_SAMPLES).fill(0.25), next);
    socket.receive(callId ? tagPhoneVoiceFrame(new Uint8Array(frame), callId).buffer : frame);
  };
  try {
    phone.handle(a.id, { type: 'phone-dial', number: phone.connect(b.id) });
    const callId = messages.get(b.id)!.call!.id;
    speak(alice, callId);
    assert.equal(bailey.packets.length, 0, 'ringing carries no phone voice');
    assert.equal(casey.packets.length, 0, 'tagged media never falls back to proximity');
    phone.handle(b.id, { type: 'phone-answer', callId });
    speak(alice);
    speak(alice, callId);
    assert.equal(bailey.packets.length, 1);
    assert.equal(phoneVoiceTag(bailey.packets[0], VOICE_FRAME_BYTES + VOICE_ID_BYTES), callId);
    assert.equal(casey.packets.length, 0, 'a nearby bystander receives no call voice');
    assert.equal(devon.packets.length, 0);

    speak(bailey, callId);
    assert.equal(alice.packets.length, 1, 'the distant pair can talk in both directions');
    speak(casey, callId);
    speak(casey);
    assert.equal(alice.packets.length, 1, 'spoofed and nearby media cannot enter an accepted call');
    assert.equal(devon.packets.length, 1, 'other residents retain proximity voice');

    phone.handle(b.id, { type: 'phone-hangup', callId });
    speak(alice, callId);
    assert.equal(bailey.packets.length, 1, 'late audio is discarded after hangup');
    assert.equal(casey.packets.length, 0, 'late audio remains private');
    speak(alice);
    assert.equal(casey.packets.length, 1);
    assert.equal(decodeVoiceFrame(Uint8Array.from(casey.packets[0]).buffer)?.id, a.id);
  } finally {
    relay.close();
  }
});
