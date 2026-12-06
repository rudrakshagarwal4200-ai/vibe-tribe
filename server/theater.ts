import {
  THEATER_MAX_ICE,
  THEATER_MAX_SDP,
  THEATER_MAX_VIEWERS,
  type TheaterClientMessage,
  type TheaterServerMessage,
  type TheaterSignal,
} from '../shared/theater.ts';

interface TheaterRoomOptions {
  canWatch: (id: string) => boolean;
  canHost: (id: string) => boolean;
  send: (id: string, message: TheaterServerMessage) => void;
  now?: () => number;
}

interface Show {
  id: string;
  host: string;
  viewers: Set<string>;
}

interface Rate {
  since: number;
  actions: number;
  signals: number;
  bytes: number;
}

function cleanSignal(input: unknown): TheaterSignal | undefined {
  if (!input || typeof input !== 'object') return;
  const value = input as Record<string, unknown>;
  if (value.kind === 'offer' || value.kind === 'answer') {
    if (typeof value.sdp !== 'string' || !/^v=0\r?\n/.test(value.sdp) || value.sdp.length > THEATER_MAX_SDP)
      return;
    return { kind: value.kind, sdp: value.sdp };
  }
  if (value.kind !== 'ice') return;
  const { candidate, sdpMid, sdpMLineIndex } = value;
  if (
    typeof candidate !== 'string' ||
    !candidate.startsWith('candidate:') ||
    candidate.length > THEATER_MAX_ICE ||
    /[\r\n\0]/.test(candidate) ||
    (sdpMid !== null && (typeof sdpMid !== 'string' || sdpMid.length > 32)) ||
    (sdpMLineIndex !== null &&
      (typeof sdpMLineIndex !== 'number' ||
        !Number.isInteger(sdpMLineIndex) ||
        sdpMLineIndex < 0 ||
        sdpMLineIndex > 32)) ||
    (sdpMid === null && sdpMLineIndex === null)
  )
    return;
  return { kind: 'ice', candidate, sdpMid, sdpMLineIndex };
}

export class TheaterRoom {
  private watchers = new Set<string>();
  private show?: Show;
  private rates = new Map<string, Rate>();

  constructor(private options: TheaterRoomOptions) {}

  handle(id: string, message: TheaterClientMessage): void {
    const rate = this.rate(id);
    if (message.action === 'signal') {
      const signal = cleanSignal(message.signal);
      if (!signal) return;
      const host = this.show?.host === id;
      rate.bytes += signal.kind === 'ice' ? signal.candidate.length : signal.sdp.length;
      if (++rate.signals > (host ? 220 : 65) || rate.bytes > (host ? 360_000 : 80_000)) return;
      this.relay(id, message.session, message.peer, signal);
      return;
    }
    // Leaving and stopping always release permissions, even during a signaling burst.
    if (message.action === 'leave') {
      this.leave(id);
      return;
    }
    if (message.action === 'stop') {
      if (this.show?.host === id) this.endShow();
      return;
    }
    if (++rate.actions > 20) return;
    if (message.action === 'watch') {
      if (!this.options.canWatch(id)) {
        this.sendState(id, 'Enter the theater to watch.');
        return;
      }
      if (!this.watchers.has(id) && this.viewers() >= THEATER_MAX_VIEWERS) {
        this.sendState(id, 'The theater stream is full.');
        return;
      }
      this.watchers.add(id);
      this.sendState(id);
      this.joinShow(id);
    } else if (message.action === 'start') {
      if (!this.options.canHost(id) || !this.options.canWatch(id)) {
        this.sendState(id, 'A district admin inside the theater can start a show.');
        return;
      }
      if (this.show) {
        this.sendState(id, this.show.host === id ? undefined : 'The theater is already showing a screen.');
        return;
      }
      this.watchers.add(id);
      const show = (this.show = { id: crypto.randomUUID(), host: id, viewers: new Set() });
      this.sendState(id);
      for (const member of this.watchers) {
        if (this.show !== show) break;
        if (member === show.host || !this.options.canWatch(member)) continue;
        this.sendState(member);
        if (this.show === show && this.watchers.has(member)) this.joinShow(member);
      }
    }
  }

  reconcile(): void {
    if (this.show && (!this.options.canHost(this.show.host) || !this.options.canWatch(this.show.host))) {
      this.endShow();
    }
    for (const member of this.watchers) if (!this.options.canWatch(member)) this.leave(member);
  }

  disconnect(id: string): void {
    this.leave(id, false);
    this.rates.delete(id);
  }

  private viewers(): number {
    return this.watchers.size - (this.show ? 1 : 0);
  }

  private joinShow(id: string): void {
    const show = this.show;
    if (
      !show ||
      show.host === id ||
      !this.watchers.has(id) ||
      !this.options.canWatch(id) ||
      show.viewers.has(id) ||
      show.viewers.size >= THEATER_MAX_VIEWERS
    )
      return;
    show.viewers.add(id);
    this.options.send(show.host, { type: 'theater-peer', session: show.id, peer: id, joined: true });
  }

  private sendState(id: string, error?: string): void {
    const watching = this.watchers.has(id);
    this.options.send(id, {
      type: 'theater-state',
      watching,
      session: watching ? (this.show?.id ?? null) : null,
      hosting: this.show?.host === id,
      ...(error ? { error } : {}),
    });
  }

  private leave(id: string, acknowledge = true): void {
    const wasWatching = this.watchers.delete(id);
    if (this.show?.host === id) this.endShow();
    else if (this.show?.viewers.delete(id)) {
      this.options.send(this.show.host, {
        type: 'theater-peer',
        session: this.show.id,
        peer: id,
        joined: false,
      });
    }
    if (acknowledge && wasWatching) this.sendState(id);
  }

  private endShow(): void {
    this.show = undefined;
    for (const member of this.watchers) this.sendState(member);
  }

  private relay(sender: string, session: unknown, peer: unknown, signal: TheaterSignal): void {
    const show = this.show;
    if (
      !show ||
      session !== show.id ||
      typeof peer !== 'string' ||
      sender === peer ||
      !this.options.canHost(show.host) ||
      !this.options.canWatch(sender) ||
      !this.options.canWatch(peer)
    )
      return;
    if (sender === show.host) {
      if (!show.viewers.has(peer) || signal.kind === 'answer') return;
    } else if (peer !== show.host || !show.viewers.has(sender) || signal.kind === 'offer') return;
    this.options.send(peer, { type: 'theater-signal', session: show.id, peer: sender, signal });
  }

  private rate(id: string): Rate {
    const now = this.options.now?.() ?? Date.now();
    const previous = this.rates.get(id);
    if (previous && now - previous.since < 10_000) return previous;
    const next = { since: now, actions: 0, signals: 0, bytes: 0 };
    this.rates.set(id, next);
    return next;
  }
}
