import {
  PHONE_NUMBER_LENGTH,
  PHONE_NUMBER_PATTERN,
  formatPhoneNumber,
  type PhoneCall,
  type PhoneClientMessage,
  type PhoneServerMessage,
  type PhoneTextMessage,
} from '../shared/vibe-phone.ts';
import { PhoneMessages } from './phone-messages.ts';
import type { VoiceStatus } from './voice.ts';
import './vibe-phone.css';

interface PhoneOptions {
  send: (message: PhoneClientMessage) => boolean;
  onOpenChange: (open: boolean) => void;
  onUnreadChange: (count: number) => void;
  enableMicrophone: () => void;
  disableMicrophone?: () => void;
}

type PhonePage = 'calls' | 'messages' | 'roadside' | 'quests';

const keypadLabels = ['', '', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
const keypad = keypadLabels
  .slice(1)
  .map(
    (letters, index) =>
      `<button type="button" class="vibe-phone__key" data-phone-action="${index + 1}">
    <b>${index + 1}</b><small aria-hidden="true">${letters || '&nbsp;'}</small>
  </button>`,
  )
  .join('');

export class VibePhone {
  private root = document.createElement('section');
  private number = '';
  private digits = '';
  private call: PhoneCall | null = null;
  private opener?: HTMLElement;
  private voiceKey = '';
  private micReady = false;
  private numberDisplay: HTMLElement;
  private digitDisplay: HTMLElement;
  private dialer: HTMLElement;
  private dialButton: HTMLButtonElement;
  private callScreen: HTMLElement;
  private callStatus: HTMLElement;
  private peerName: HTMLElement;
  private peerNumber: HTMLElement;
  private answerControls: HTMLElement;
  private endButton: HTMLButtonElement;
  private notice: HTMLElement;
  private micStatus: HTMLElement;
  private micButton: HTMLButtonElement;
  private closeButton: HTMLButtonElement;
  private page: PhonePage = 'calls';
  private messages: PhoneMessages;

  constructor(private options: PhoneOptions) {
    this.root.className = 'vibe-phone';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'District phone');
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="vibe-phone__glass">
        <div class="vibe-phone__speaker" aria-hidden="true"></div>
        <header class="vibe-phone__header">
          <div><small>MY NUMBER</small><span data-phone-number></span></div>
          <button class="vibe-phone__close" data-phone-action="close" type="button" aria-label="Close phone">×</button>
        </header>
        <nav class="vibe-phone__apps" aria-label="Phone apps">
          <button type="button" data-phone-page="calls">Calls</button>
          <button type="button" data-phone-page="messages">Messages<span data-phone-unread hidden></span></button>
          <button type="button" data-phone-page="roadside">Roadside</button>
          <button type="button" data-phone-page="quests">Quests</button>
        </nav>
        <div class="vibe-phone__screen">
          <div data-phone-dialer>
            <div class="vibe-phone__display">
              <h2>Phone</h2>
              <output data-phone-digits aria-label="Number to call" aria-live="polite"></output>
            </div>
            <div class="vibe-phone__keypad" role="group" aria-label="Dial keypad">
              ${keypad}
              <button type="button" class="vibe-phone__key vibe-phone__key--tool" data-phone-action="clear">Clear</button>
              <button type="button" class="vibe-phone__key" data-phone-action="0"><b>0</b><small aria-hidden="true">&nbsp;</small></button>
              <button type="button" class="vibe-phone__key vibe-phone__key--tool" data-phone-action="backspace" aria-label="Delete last digit">⌫</button>
            </div>
            <button class="vibe-phone__call-button" data-phone-action="dial" type="button" disabled>Call</button>
          </div>
          <div class="vibe-phone__call-screen" data-phone-call-screen hidden>
            <div class="vibe-phone__call-details" aria-live="polite">
              <p class="vibe-phone__call-status" data-phone-call-status></p>
              <div class="vibe-phone__call-symbol" aria-hidden="true">☎</div>
              <h2 data-phone-peer-name></h2>
              <p class="vibe-phone__peer-number" data-phone-peer-number></p>
            </div>
            <div class="vibe-phone__answer-controls" data-phone-answer-controls hidden>
              <button class="vibe-phone__end-button" type="button" data-phone-action="decline">Decline</button>
              <button class="vibe-phone__call-button" type="button" data-phone-action="answer">Answer</button>
            </div>
            <button class="vibe-phone__end-button" type="button" data-phone-action="hangup" hidden></button>
          </div>
          <p class="vibe-phone__notice" role="status" data-phone-notice></p>
          <div data-phone-panel="messages" hidden></div>
          <div data-phone-panel="roadside" hidden></div>
          <div data-phone-panel="quests" hidden></div>
        </div>
        <footer class="vibe-phone__footer">
          <span data-phone-mic-status>Connecting voice…</span>
          <button type="button" data-phone-action="microphone" disabled>Enable mic</button>
        </footer>
        <span class="vibe-phone__bar" aria-hidden="true"></span>
      </div>`;
    this.numberDisplay = this.root.querySelector('[data-phone-number]')!;
    this.digitDisplay = this.root.querySelector('[data-phone-digits]')!;
    this.dialer = this.root.querySelector('[data-phone-dialer]')!;
    this.dialButton = this.root.querySelector('[data-phone-action="dial"]')!;
    this.callScreen = this.root.querySelector('[data-phone-call-screen]')!;
    this.callStatus = this.root.querySelector('[data-phone-call-status]')!;
    this.peerName = this.root.querySelector('[data-phone-peer-name]')!;
    this.peerNumber = this.root.querySelector('[data-phone-peer-number]')!;
    this.answerControls = this.root.querySelector('[data-phone-answer-controls]')!;
    this.endButton = this.root.querySelector('[data-phone-action="hangup"]')!;
    this.notice = this.root.querySelector('[data-phone-notice]')!;
    this.micStatus = this.root.querySelector('[data-phone-mic-status]')!;
    this.micButton = this.root.querySelector('[data-phone-action="microphone"]')!;
    this.closeButton = this.root.querySelector('[data-phone-action="close"]')!;
    const unread = this.root.querySelector<HTMLElement>('[data-phone-unread]')!;
    this.messages = new PhoneMessages(this.panel('messages'), options.send, (count) => {
      unread.textContent = String(count);
      unread.hidden = count === 0;
      options.onUnreadChange(count);
    });
    this.root.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      const page = button?.dataset.phonePage as PhonePage | undefined;
      if (page) this.showPage(page);
      const action = button?.dataset.phoneAction;
      if (action) this.activate(action);
    });
    this.root.addEventListener('keydown', (event) => {
      if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === 'Tab') {
        const controls = [...this.root.querySelectorAll<HTMLButtonElement>('button:enabled')].filter(
          (button) => button.getClientRects().length > 0,
        );
        const edge = event.shiftKey ? controls[0] : controls.at(-1);
        if (document.activeElement === edge) {
          event.preventDefault();
          (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
        }
        return;
      }
      if (event.key !== 'Escape' && (this.page !== 'calls' || this.call)) return;
      const action =
        event.key === 'Escape'
          ? 'close'
          : event.key === 'Backspace'
            ? 'backspace'
            : /^\d$/.test(event.key)
              ? event.key
              : null;
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      this.activate(action);
    });
    this.renderDigits();
    this.showPage('calls');
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  setNumber(number?: string): void {
    this.number = number && PHONE_NUMBER_PATTERN.test(number) ? number : '';
    this.numberDisplay.textContent = formatPhoneNumber(this.number);
  }

  setOpen(open: boolean): void {
    if (open === this.isOpen || (open && !this.number)) return;
    if (open && document.activeElement instanceof HTMLElement) this.opener = document.activeElement;
    this.root.hidden = !open;
    this.messages.setVisible(open && this.page === 'messages');
    this.options.onOpenChange(open);
    if (open) this.closeButton.focus({ preventScroll: true });
    else {
      this.opener?.focus({ preventScroll: true });
      this.opener = undefined;
    }
  }

  receive(message: PhoneServerMessage): void {
    const wasCalling = !!this.call;
    const focusInPhone = this.root.contains(document.activeElement);
    this.call = message.call;
    this.notice.textContent = message.message ?? '';
    this.showPage(this.call?.state === 'incoming' ? 'calls' : this.page);
    if (!this.call) {
      if (wasCalling) {
        this.digits = '';
        this.renderDigits();
      }
      if (focusInPhone && wasCalling && this.page === 'calls') this.closeButton.focus({ preventScroll: true });
      return;
    }
    const { state, peerName, peerNumber } = this.call;
    this.callScreen.dataset.state = state;
    this.callStatus.textContent =
      state === 'active' ? 'Connected' : state === 'incoming' ? 'Incoming call' : 'Calling…';
    this.peerName.textContent = peerName;
    this.peerNumber.textContent = formatPhoneNumber(peerNumber);
    this.answerControls.hidden = state !== 'incoming';
    this.endButton.hidden = state === 'incoming';
    this.endButton.textContent = state === 'active' ? 'End call' : 'Cancel call';
    if (state === 'incoming') {
      this.setOpen(true);
      this.answerControls
        .querySelector<HTMLButtonElement>('[data-phone-action="answer"]')
        ?.focus({ preventScroll: true });
    } else if (focusInPhone && this.page === 'calls') {
      this.endButton.focus({ preventScroll: true });
    }
  }

  receiveText(message: PhoneTextMessage): void {
    this.messages.receive(message);
  }

  panel(page: Exclude<PhonePage, 'calls'>): HTMLElement {
    return this.root.querySelector('[data-phone-panel="' + page + '"]')!;
  }

  private showPage(page: PhonePage): void {
    this.page = page;
    this.dialer.hidden = page !== 'calls' || !!this.call;
    this.callScreen.hidden = page !== 'calls' || !this.call;
    this.notice.hidden = page !== 'calls';
    for (const tab of this.root.querySelectorAll<HTMLButtonElement>('[data-phone-page]'))
      tab.setAttribute('aria-pressed', String(tab.dataset.phonePage === page));
    for (const panel of this.root.querySelectorAll<HTMLElement>('[data-phone-panel]'))
      panel.hidden = panel.dataset.phonePanel !== page;
    this.messages.setVisible(this.isOpen && page === 'messages');
  }

  setVoiceStatus(status: VoiceStatus): void {
    const { connected, deafened, microphone, talking } = status;
    const key = `${connected}:${deafened}:${microphone}:${talking}`;
    if (key === this.voiceKey) return;
    this.voiceKey = key;
    this.micReady = microphone === 'ready';
    this.micStatus.textContent = !connected
      ? 'Voice unavailable'
      : deafened
        ? 'Voice deafened'
        : talking
          ? 'Mic live'
          : this.micReady
            ? 'Mic ready'
            : microphone === 'requesting'
              ? 'Waiting for mic…'
              : microphone === 'unsupported'
                ? 'Mic unsupported'
                : microphone === 'blocked'
                  ? 'Mic unavailable'
                  : 'Mic off';
    this.micButton.hidden = this.micReady && !this.options.disableMicrophone;
    this.micButton.disabled =
      !connected ||
      (!this.micReady && (deafened || microphone === 'requesting' || microphone === 'unsupported'));
    this.micButton.textContent = this.micReady
      ? 'Turn off mic'
      : microphone === 'blocked'
        ? 'Retry mic'
        : 'Enable mic';
  }

  reset(): void {
    this.setOpen(false);
    this.setNumber();
    this.digits = '';
    this.renderDigits();
    this.call = null;
    this.notice.textContent = '';
    this.messages.reset();
    this.showPage('calls');
  }

  private activate(action: string): void {
    if (action === 'close') {
      this.setOpen(false);
      return;
    }
    if (action === 'microphone') {
      if (this.micReady) this.options.disableMicrophone?.();
      else this.options.enableMicrophone();
      return;
    }
    if (this.call) {
      if (action === 'answer') this.options.send({ type: 'phone-answer', callId: this.call.id });
      if (action === 'decline') this.options.send({ type: 'phone-decline', callId: this.call.id });
      if (action === 'hangup') this.options.send({ type: 'phone-hangup', callId: this.call.id });
      return;
    }
    if (action === 'dial') {
      if (PHONE_NUMBER_PATTERN.test(this.digits)) {
        this.notice.textContent = this.options.send({ type: 'phone-dial', number: this.digits })
          ? 'Dialing…'
          : 'Reconnecting to the district…';
      }
      return;
    }
    if (action === 'clear') this.digits = '';
    else if (action === 'backspace') this.digits = this.digits.slice(0, -1);
    else if (/^\d$/.test(action) && this.digits.length < PHONE_NUMBER_LENGTH) this.digits += action;
    this.notice.textContent = '';
    this.renderDigits();
  }

  private renderDigits(): void {
    this.digitDisplay.textContent = formatPhoneNumber(this.digits) || 'Enter a number';
    this.digitDisplay.classList.toggle('vibe-phone__empty', !this.digits);
    this.dialButton.disabled = !PHONE_NUMBER_PATTERN.test(this.digits);
  }
}
