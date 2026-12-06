import { PLAYER_ID_PATTERN, VOICE_ID_BYTES } from './voice.ts';

export const PHONE_NUMBER_LENGTH = 7;
export const PHONE_NUMBER_PATTERN = /^555\d{4}$/;
export const PHONE_RING_MS = 25_000;
export const PHONE_TEXT_LIMIT = 240;

export type PhoneClientMessage =
  | { type: 'phone-dial'; number: string }
  | { type: 'phone-text'; number: string; text: string; peerId?: string }
  | { type: 'phone-answer' | 'phone-decline' | 'phone-hangup'; callId: string };

export interface PhoneCall {
  id: string;
  state: 'incoming' | 'outgoing' | 'active';
  peerId: string;
  peerName: string;
  peerNumber: string;
}

export type PhoneVoiceRoute = Pick<PhoneCall, 'id' | 'peerId'>;

export interface PhoneServerMessage {
  type: 'phone-state';
  call: PhoneCall | null;
  message?: string;
}

export type PhoneTextMessage =
  | { type: 'phone-text-error'; message: string }
  | {
      type: 'phone-text';
      id: string;
      peerId: string;
      peerName: string;
      peerNumber: string;
      direction: 'sent' | 'received';
      text: string;
    };

export function formatPhoneNumber(number: string): string {
  return number.length > 3 ? `${number.slice(0, 3)} ${number.slice(3)}` : number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Media carries its call ID so queued packets can't cross a call boundary.
export const PHONE_VOICE_TAG_BYTES = VOICE_ID_BYTES;

export function tagPhoneVoiceFrame(frame: Uint8Array, callId: string): Uint8Array<ArrayBuffer> {
  const packet = new Uint8Array(frame.byteLength + PHONE_VOICE_TAG_BYTES);
  packet.set(frame);
  encoder.encodeInto(callId, packet.subarray(frame.byteLength));
  return packet;
}

export function phoneVoiceTag(packet: Uint8Array, frameBytes: number): string | undefined {
  if (packet.byteLength !== frameBytes + PHONE_VOICE_TAG_BYTES) return;
  const id = decoder.decode(packet.subarray(frameBytes));
  return PLAYER_ID_PATTERN.test(id) ? id : undefined;
}
