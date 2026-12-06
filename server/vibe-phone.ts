import {
  PHONE_NUMBER_PATTERN,
  PHONE_RING_MS,
  PHONE_TEXT_LIMIT,
  type PhoneClientMessage,
  type PhoneServerMessage,
  type PhoneTextMessage,
  type PhoneVoiceRoute,
} from '../shared/vibe-phone.ts';
import type { Player } from '../shared/types.ts';

interface Call {
  id: string;
  caller: string;
  callee: string;
  active: boolean;
  expires: number;
}

export class PhoneDirectory {
  private numbersById = new Map<string, string>();
  private idsByNumber = new Map<string, string>();
  private calls = new Map<string, Call>();
  private nextDial = new Map<string, number>();
  private nextText = new Map<string, number>();

  constructor(
    private player: (id: string) => Pick<Player, 'name' | 'deadUntil'> | undefined,
    private send: (id: string, message: PhoneServerMessage) => void,
    private now = Date.now,
    private sendText: (id: string, message: PhoneTextMessage) => void = () => {},
  ) {}

  connect(id: string): string {
    const assigned = this.numbersById.get(id);
    if (assigned) return assigned;
    // Player IDs are stable UUIDs. Resolve collisions with other live residents locally.
    const first = Number.parseInt(id.slice(0, 8), 16) % 10_000 || 0;
    for (let offset = 0; offset < 10_000; offset++) {
      const suffix = ((first + offset) % 10_000).toString().padStart(4, '0');
      const number = `555${suffix}`;
      if (this.idsByNumber.has(number)) continue;
      this.idsByNumber.set(number, id);
      this.numbersById.set(id, number);
      return number;
    }
    throw new Error('The district phone directory is full.');
  }

  disconnect(id: string): void {
    const number = this.numbersById.get(id);
    if (number) this.idsByNumber.delete(number);
    this.numbersById.delete(id);
    this.nextDial.delete(id);
    this.nextText.delete(id);
    const call = this.calls.get(id);
    if (call) this.finish(call, 'The other resident disconnected.');
  }

  handle(id: string, message: PhoneClientMessage): void {
    const now = this.now();
    this.expire(now);
    if (!this.numbersById.has(id) || !this.available(id)) return;
    if (message.type === 'phone-dial') {
      this.dial(id, message.number, now);
      return;
    }
    if (message.type === 'phone-text') {
      this.text(id, message, now);
      return;
    }
    const call = this.calls.get(id);
    if (!call || message.callId !== call.id) return;
    if (message.type === 'phone-hangup' && (call.active || call.caller === id)) {
      this.finish(call, call.active ? 'Call ended.' : 'Call canceled.');
    } else if (!call.active && call.callee === id) {
      if (message.type === 'phone-answer') {
        call.active = true;
        this.sendCall(call);
      } else if (message.type === 'phone-decline') this.finish(call, 'Call declined.');
    }
  }

  expire(now = this.now()): void {
    for (const [id, call] of this.calls) {
      if (id !== call.caller) continue;
      if (!this.available(call.caller) || !this.available(call.callee)) {
        this.finish(call, 'A resident became unavailable.');
      } else if (!call.active && call.expires <= now) this.finish(call, 'No answer.');
    }
  }

  voiceRoute(id: string): PhoneVoiceRoute | undefined {
    const call = this.calls.get(id);
    return call?.active ? { id: call.id, peerId: id === call.caller ? call.callee : call.caller } : undefined;
  }

  private available(id: string): boolean {
    const player = this.player(id);
    return !!player && !player.deadUntil;
  }

  private text(id: string, message: Extract<PhoneClientMessage, { type: 'phone-text' }>, now: number): void {
    if ((this.nextText.get(id) ?? 0) > now) {
      this.sendText(id, { type: 'phone-text-error', message: 'Wait a moment before sending again.' });
      return;
    }
    this.nextText.set(id, now + 700);
    const text = typeof message.text === 'string' ? message.text.trim() : '';
    const recipient = typeof message.number === 'string' ? this.idsByNumber.get(message.number) : undefined;
    const sender = this.player(id);
    const peer = recipient && this.player(recipient);
    const from = this.numbersById.get(id);
    if (!sender || !from) return;
    if (!text || text.length > PHONE_TEXT_LIMIT || /[\u0000-\u001f\u007f]/u.test(text)) {
      this.sendText(id, { type: 'phone-text-error', message: 'Enter a message of up to 240 characters.' });
      return;
    }
    if (!recipient || !peer || peer.deadUntil || recipient === id || (message.peerId && message.peerId !== recipient)) {
      this.sendText(id, { type: 'phone-text-error', message: 'This resident is unavailable.' });
      return;
    }
    const receipt = { type: 'phone-text', id: crypto.randomUUID(), text } as const;
    this.sendText(id, {
      ...receipt, direction: 'sent', peerId: recipient, peerName: peer.name, peerNumber: message.number,
    });
    this.sendText(recipient, {
      ...receipt, direction: 'received', peerId: id, peerName: sender.name, peerNumber: from,
    });
  }

  private dial(id: string, number: string, now: number): void {
    if (this.calls.has(id)) return;
    if ((this.nextDial.get(id) ?? 0) > now) {
      this.send(id, { type: 'phone-state', call: null, message: 'Wait a moment before dialing again.' });
      return;
    }
    this.nextDial.set(id, now + 2000);
    const callee =
      typeof number === 'string' && PHONE_NUMBER_PATTERN.test(number)
        ? this.idsByNumber.get(number)
        : undefined;
    const error =
      !callee || !this.available(callee)
        ? 'That number is unavailable.'
        : callee === id
          ? 'This is your own number.'
          : this.calls.has(callee)
            ? 'That line is busy.'
            : '';
    if (!callee || error) {
      this.send(id, { type: 'phone-state', call: null, message: error });
      return;
    }
    const call = { id: crypto.randomUUID(), caller: id, callee, active: false, expires: now + PHONE_RING_MS };
    this.calls.set(id, call);
    this.calls.set(callee, call);
    this.sendCall(call);
  }

  private sendCall(call: Call): void {
    for (const id of [call.caller, call.callee]) {
      const peerId = id === call.caller ? call.callee : call.caller;
      const peer = this.player(peerId);
      const peerNumber = this.numbersById.get(peerId);
      if (this.calls.get(id) !== call || !peer || !peerNumber) continue;
      this.send(id, {
        type: 'phone-state',
        call: {
          id: call.id,
          state: call.active ? 'active' : id === call.caller ? 'outgoing' : 'incoming',
          peerId,
          peerName: peer.name,
          peerNumber,
        },
      });
    }
  }

  private finish(call: Call, message: string): void {
    this.calls.delete(call.caller);
    this.calls.delete(call.callee);
    for (const id of [call.caller, call.callee]) {
      if (this.numbersById.has(id)) this.send(id, { type: 'phone-state', call: null, message });
    }
  }
}
