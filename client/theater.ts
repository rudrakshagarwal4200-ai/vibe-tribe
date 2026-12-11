import * as THREE from 'three';
import {
  THEATER_MAX_SDP,
  THEATER_MAX_VIEWERS,
  type TheaterClientMessage,
  type TheaterServerMessage,
  type TheaterSignal,
} from '../shared/theater.ts';
import './theater.css';

interface TheaterOptions {
  send: (message: TheaterClientMessage) => void;
  onControls?: (open: boolean) => void;
  notice?: (message: string) => void;
}

interface Peer {
  pc: RTCPeerConnection;
  session: string;
  ice: RTCIceCandidateInit[];
  operations: Promise<void>;
}

const SHARE_CONSTRAINTS = {
  video: { frameRate: { ideal: 20, max: 30 }, width: { ideal: 1280 }, height: { ideal: 720 } },
  audio: true,
};

// Public STUN handles address discovery. Media flows between the game browsers.
const RTC_CONFIGURATION: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };

export class Theater {
  private panel = document.createElement('section');
  private viewport = document.createElement('div');
  private video = document.createElement('video');
  private status = document.createElement('p');
  private closing: HTMLButtonElement;
  private sharing: HTMLButtonElement;
  private fullscreen: HTMLButtonElement;
  private audio: HTMLButtonElement;
  private retry: HTMLButtonElement;
  private near = false;
  private admin = false;
  private watching = false;
  private hosting = false;
  private session: string | null = null;
  private pending = false;
  private failure = '';
  private peers = new Map<string, Peer>();
  private captureGeneration = 0;
  private acknowledgment?: ReturnType<typeof setTimeout>;
  private capture?: MediaStream;
  private stream?: MediaStream;
  private screen?: THREE.Mesh;
  private idleMaterial?: THREE.Material | THREE.Material[];
  private displayMaterial: THREE.MeshBasicMaterial;
  private texture: THREE.VideoTexture;

  constructor(private options: TheaterOptions) {
    this.panel.className = 'theater-panel';
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-labelledby', 'theater-title');
    const header = document.createElement('header');
    const title = document.createElement('h2');
    title.id = 'theater-title';
    title.textContent = 'District theater';
    this.closing = this.button('Close', () => this.close());
    header.append(title, this.closing);
    this.status.className = 'theater-status';
    this.status.setAttribute('role', 'status');
    this.viewport.className = 'theater-viewport';
    this.video.autoplay = this.video.playsInline = this.video.muted = true;
    this.video.setAttribute('aria-label', 'Live theater screen');
    this.video.onloadeddata = this.video.onplaying = () => this.updateScreen();
    this.viewport.append(this.video);
    const actions = document.createElement('div');
    actions.className = 'theater-actions';
    this.sharing = this.button('Share screen', () => {
      if (this.hosting || this.pending) this.stop();
      else void this.start();
    });
    this.fullscreen = this.button('Fullscreen', () => {
      void this.viewport.requestFullscreen().catch(() => this.options.notice?.('Fullscreen could not open.'));
    });
    this.audio = this.button('Unmute', () => {
      if (this.hosting) return;
      this.video.muted = !this.video.muted;
      this.render();
    });
    this.retry = this.button('Reconnect viewer', () => {
      this.failure = '';
      if (this.watching) this.send('leave');
      this.send('watch');
      this.render();
    });
    actions.append(this.sharing, this.fullscreen, this.audio, this.retry);
    this.panel.append(header, this.status, this.viewport, actions);
    document.body.append(this.panel);
    this.texture = new THREE.VideoTexture(this.video);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.displayMaterial = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });
    this.render();
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  attachScreen(mesh: THREE.Mesh): void {
    if (this.screen && this.idleMaterial) this.screen.material = this.idleMaterial;
    this.screen = mesh;
    this.idleMaterial = mesh.material;
    this.updateScreen();
  }

  setAdmin(admin: boolean): void {
    if (this.admin === admin) return;
    this.admin = admin;
    if (!admin && (this.hosting || this.pending)) this.stop();
    this.render();
  }

  setNearby(near: boolean): void {
    if (near === this.near) return;
    this.near = near;
    if (near) this.send('watch');
    else {
      this.send('leave');
      this.clearState();
      this.close();
    }
    this.render();
  }

  open(): void {
    if (!this.near) {
      this.options.notice?.('Enter the theater to watch.');
      return;
    }
    if (this.isOpen) return;
    this.panel.hidden = false;
    this.options.onControls?.(true);
    if (!this.watching) this.send('watch');
    this.closing.focus({ preventScroll: true });
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.leaveFullscreen();
    this.video.muted = true;
    this.panel.hidden = true;
    this.options.onControls?.(false);
  }

  reset(): void {
    this.near = this.admin = false;
    this.clearState();
    this.close();
    this.render();
  }

  receive(message: TheaterServerMessage): void {
    if (!this.near) return;
    if (message.type === 'theater-state') {
      this.state(message);
      return;
    }
    if (message.session !== this.session) return;
    if (message.type === 'theater-peer') {
      if (!message.joined) this.dropPeer(message.peer);
      else if (this.hosting && this.capture && !this.peers.has(message.peer)) this.startPeer(message.peer);
      return;
    }
    const peer = this.peer(message.peer);
    if (!peer) return;
    this.schedule(message.peer, peer, async () => {
      const signal = message.signal;
      if (signal.kind === 'ice') {
        const candidate = {
          candidate: signal.candidate,
          sdpMid: signal.sdpMid,
          sdpMLineIndex: signal.sdpMLineIndex,
        };
        if (peer.pc.remoteDescription) await this.addCandidate(peer, candidate);
        else if (peer.ice.length < 32) peer.ice.push(candidate);
        return;
      }
      if ((signal.kind === 'offer' && this.hosting) || (signal.kind === 'answer' && !this.hosting)) return;
      await peer.pc.setRemoteDescription({ type: signal.kind, sdp: signal.sdp });
      for (const candidate of peer.ice.splice(0)) await this.addCandidate(peer, candidate);
      if (signal.kind === 'offer') {
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        this.sendDescription(message.peer, peer);
      }
    });
  }

  private state(message: Extract<TheaterServerMessage, { type: 'theater-state' }>): void {
    const wasHosting = this.hosting;
    this.watching = message.watching;
    this.hosting = message.hosting;
    if (this.session !== message.session) {
      this.closePeers();
      this.setStream(undefined);
    }
    this.session = message.session;
    this.failure = message.error ?? '';
    if (this.hosting && this.capture) {
      clearTimeout(this.acknowledgment);
      this.pending = false;
      this.setStream(this.capture);
    } else if (this.hosting) {
      // A late server acknowledgment must not start an abandoned browser capture.
      this.send('stop');
    } else if (wasHosting || (this.pending && (message.error || message.session))) {
      this.releaseCapture();
    }
    this.render();
  }

  private async start(): Promise<void> {
    if (!this.admin || !this.near || this.pending || this.session) return;
    if (!navigator.mediaDevices?.getDisplayMedia || !window.RTCPeerConnection) {
      this.failure = 'Screen sharing needs a current desktop browser on HTTPS or localhost.';
      this.render();
      return;
    }
    const generation = ++this.captureGeneration;
    this.pending = true;
    this.failure = '';
    this.render();
    try {
      // This call runs directly inside the button click, while browser activation is live.
      const stream = await navigator.mediaDevices.getDisplayMedia(SHARE_CONSTRAINTS);
      const video = stream.getVideoTracks()[0];
      if (!this.admin || !this.near || generation !== this.captureGeneration || !video) {
        stream.getTracks().forEach((track) => track.stop());
        if (generation === this.captureGeneration) this.releaseCapture();
        this.render();
        return;
      }
      this.capture = stream;
      video.addEventListener(
        'ended',
        () => {
          if (this.capture === stream) this.stop();
        },
        { once: true },
      );
      this.send('start');
      this.acknowledgment = setTimeout(() => {
        if (!this.pending) return;
        this.stop();
        this.failure = 'The theater did not accept the share.';
        this.render();
      }, 6000);
    } catch (error) {
      if (generation !== this.captureGeneration) return;
      this.releaseCapture();
      this.failure =
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Screen sharing canceled.'
          : 'The browser could not share that screen.';
      this.render();
    }
  }

  private stop(): void {
    if (this.hosting || this.capture) this.send('stop');
    this.releaseCapture();
    this.closePeers();
    this.setStream(undefined);
    this.render();
  }

  private releaseCapture(): void {
    this.captureGeneration++;
    this.pending = false;
    clearTimeout(this.acknowledgment);
    const capture = this.capture;
    this.capture = undefined;
    capture?.getTracks().forEach((track) => track.stop());
  }

  private clearState(): void {
    this.watching = this.hosting = false;
    this.session = null;
    this.failure = '';
    this.releaseCapture();
    this.closePeers();
    this.setStream(undefined);
  }

  private startPeer(id: string): void {
    const peer = this.peer(id);
    const capture = this.capture;
    if (!peer || !capture) return;
    this.schedule(id, peer, async () => {
      for (const track of capture.getTracks()) {
        const sender = peer.pc.addTrack(track, capture);
        const params = sender.getParameters();
        if (track.kind === 'video' && params.encodings?.length) {
          params.encodings[0].maxBitrate = 1_200_000;
          void sender.setParameters(params).catch(() => {});
        }
      }
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      this.sendDescription(id, peer);
    });
  }

  private peer(id: string): Peer | undefined {
    const existing = this.peers.get(id);
    if (existing) return existing;
    const session = this.session;
    if (!session || this.peers.size >= (this.hosting ? THEATER_MAX_VIEWERS : 1)) return;
    let pc: RTCPeerConnection;
    try {
      pc = new RTCPeerConnection(RTC_CONFIGURATION);
    } catch {
      this.failed('This browser could not create a theater connection.');
      return;
    }
    const peer: Peer = { pc, session, ice: [], operations: Promise.resolve() };
    this.peers.set(id, peer);
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate?.candidate) return;
      this.sendSignal(id, peer, {
        kind: 'ice',
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid,
        sdpMLineIndex: candidate.sdpMLineIndex,
      });
    };
    pc.ontrack = ({ streams, track }) => {
      if (!this.isCurrent(id, peer) || this.hosting) return;
      const stream = streams[0] ?? this.stream ?? new MediaStream();
      if (!stream.getTracks().includes(track)) stream.addTrack(track);
      this.setStream(stream);
    };
    pc.onconnectionstatechange = () => {
      if (!this.isCurrent(id, peer)) return;
      if (pc.connectionState === 'connected') {
        this.failure = '';
        this.render();
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.dropPeer(id);
        if (!this.hosting) {
          this.setStream(undefined);
          this.failed('The screen connection failed. Reconnect to try again.');
        }
      }
    };
    return peer;
  }

  private async addCandidate(peer: Peer, candidate: RTCIceCandidateInit): Promise<void> {
    try {
      await peer.pc.addIceCandidate(candidate);
    } catch {
      // A browser may reject a candidate for one interface and connect through another.
    }
  }

  private schedule(id: string, peer: Peer, operation: () => Promise<void>): void {
    peer.operations = peer.operations
      .then(async () => {
        if (this.isCurrent(id, peer)) await operation();
      })
      .catch(() => {
        if (!this.isCurrent(id, peer)) return;
        this.dropPeer(id);
        if (!this.hosting) this.failed('The screen connection failed. Reconnect to try again.');
      });
  }

  private sendDescription(id: string, peer: Peer): void {
    const description = peer.pc.localDescription;
    if (!description || (description.type !== 'offer' && description.type !== 'answer')) return;
    // ICE is sent separately and stripping candidate lines keeps SDP within the game message limit.
    const sdp = description.sdp.replace(/^a=(candidate:.*|end-of-candidates)\r?\n/gm, '');
    if (sdp.length > THEATER_MAX_SDP) throw new Error('Theater SDP exceeds the message limit');
    this.sendSignal(id, peer, { kind: description.type, sdp });
  }

  private sendSignal(id: string, peer: Peer, signal: TheaterSignal): void {
    if (this.isCurrent(id, peer))
      this.options.send({
        type: 'theater',
        action: 'signal',
        session: peer.session,
        peer: id,
        signal,
      });
  }

  private isCurrent(id: string, peer: Peer): boolean {
    return this.session === peer.session && this.peers.get(id) === peer;
  }

  private dropPeer(id: string): void {
    const peer = this.peers.get(id);
    this.peers.delete(id);
    peer?.pc.close();
  }

  private closePeers(): void {
    for (const id of this.peers.keys()) this.dropPeer(id);
  }

  private setStream(stream?: MediaStream): void {
    if (this.stream === stream) {
      this.render();
      return;
    }
    this.stream = stream;
    this.video.muted = true;
    this.video.srcObject = stream ?? null;
    if (stream) void this.video.play().catch(() => {});
    else {
      this.video.pause();
      this.leaveFullscreen();
    }
    this.updateScreen();
    this.render();
  }

  private updateScreen(): void {
    if (this.screen && this.idleMaterial) {
      this.screen.material =
        this.stream && this.video.readyState >= 2 ? this.displayMaterial : this.idleMaterial;
    }
  }

  private leaveFullscreen(): void {
    if (document.fullscreenElement === this.viewport) void document.exitFullscreen().catch(() => {});
  }

  private send(action: 'watch' | 'leave' | 'start' | 'stop'): void {
    this.options.send({ type: 'theater', action });
  }

  private failed(message: string): void {
    this.failure = message;
    this.render();
  }

  private render(): void {
    const video = !!this.stream?.getVideoTracks().length;
    this.viewport.hidden = !video;
    this.sharing.hidden = !this.admin || (!!this.session && !this.hosting && !this.pending);
    this.sharing.textContent = this.hosting ? 'Stop sharing' : this.pending ? 'Cancel share' : 'Share screen';
    this.fullscreen.hidden = !video || !this.viewport.requestFullscreen;
    this.audio.hidden = this.hosting || !this.stream?.getAudioTracks().length;
    this.audio.textContent = this.video.muted ? 'Unmute' : 'Mute';
    // A full room has no session for this viewer. Let them try again when a seat opens.
    this.retry.hidden = this.hosting || !this.failure || (!this.session && this.watching);
    this.status.textContent =
      this.failure ||
      (this.pending
        ? 'Choose a screen in your browser.'
        : this.hosting
          ? 'You are sharing live.'
          : video
            ? 'Live screen'
            : this.session
              ? 'Connecting to the live screen…'
              : this.watching
                ? 'The theater is idle.'
                : 'Joining the theater…');
  }

  private button(label: string, click: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = click;
    return button;
  }
}
