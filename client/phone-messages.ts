import {
  PHONE_NUMBER_PATTERN,
  PHONE_TEXT_LIMIT,
  type PhoneClientMessage,
  type PhoneTextMessage,
} from '../shared/vibe-phone.ts';

type Receipt = Extract<PhoneTextMessage, { type: 'phone-text' }>;
type Conversation = { name: string; number: string; messages: Receipt[]; unread: number };

export class PhoneMessages {
  private conversations = new Map<string, Conversation>();
  private selected = '';
  private visible = false;
  private contacts: HTMLSelectElement;
  private history: HTMLElement;
  private numberField: HTMLElement;
  private number: HTMLInputElement;
  private body: HTMLInputElement;
  private status: HTMLElement;
  private pending?: { body: string; timer: number };

  constructor(
    panel: HTMLElement,
    private send: (message: PhoneClientMessage) => boolean,
    private onUnread: (count: number) => void,
  ) {
    panel.className = 'vibe-phone__messages';
    panel.innerHTML = `
      <label>Conversation<select data-text-contacts></select></label>
      <div class="vibe-phone__thread" data-text-history role="log" aria-label="Messages" tabindex="0"></div>
      <form>
        <label data-text-number-field>Resident number<input type="tel" inputmode="numeric" autocomplete="off" placeholder="555 0000" maxlength="8" required></label>
        <div class="vibe-phone__composer"><input data-text-body aria-label="Message" autocomplete="off" placeholder="Write a message" required><button type="submit">Send</button></div>
      </form>
      <p class="vibe-phone__notice" role="status" data-text-status></p>`;
    this.contacts = panel.querySelector('[data-text-contacts]')!;
    this.history = panel.querySelector('[data-text-history]')!;
    this.numberField = panel.querySelector('[data-text-number-field]')!;
    this.number = this.numberField.querySelector('input')!;
    this.body = panel.querySelector('[data-text-body]')!;
    this.status = panel.querySelector('[data-text-status]')!;
    this.body.maxLength = PHONE_TEXT_LIMIT;
    this.contacts.addEventListener('change', () => {
      this.selected = this.contacts.value;
      this.render();
    });
    panel.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      this.submit();
    });
    this.render();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) this.render();
  }

  receive(message: PhoneTextMessage): void {
    if (message.type === 'phone-text-error') {
      this.finish(message.message);
      return;
    }
    let thread = this.conversations.get(message.peerId);
    if (!thread) {
      if (this.conversations.size >= 64) {
        const oldest = [...this.conversations.keys()].find((id) => id !== this.selected);
        if (oldest) this.conversations.delete(oldest);
      }
      thread = { name: message.peerName, number: message.peerNumber, messages: [], unread: 0 };
      this.conversations.set(message.peerId, thread);
    }
    thread.name = message.peerName;
    thread.number = message.peerNumber;
    thread.messages.push(message);
    if (thread.messages.length > 60) thread.messages.shift();
    if (message.direction === 'sent') {
      if (this.pending?.body === this.body.value) this.body.value = '';
      this.finish('');
      this.selected = message.peerId;
    } else {
      thread.unread++;
      if (!this.selected && !this.number.value && !this.body.value) this.selected = message.peerId;
    }
    this.render();
  }

  reset(): void {
    this.conversations.clear();
    this.selected = this.number.value = this.body.value = '';
    this.finish('');
    this.render();
  }

  private submit(): void {
    if (this.pending) return;
    const number = this.conversations.get(this.selected)?.number ?? this.number.value.replace(/\s/g, '');
    const body = this.body.value;
    if (!PHONE_NUMBER_PATTERN.test(number) || !body.trim()) {
      this.status.textContent = 'Enter a district number and message.';
      return;
    }
    if (!this.send({ type: 'phone-text', number, text: body, peerId: this.selected || undefined })) {
      this.status.textContent = 'Reconnecting to the district…';
      return;
    }
    this.status.textContent = 'Sending…';
    this.pending = { body, timer: window.setTimeout(() => this.finish('Message unconfirmed. Try again.'), 4000) };
  }

  private finish(status: string): void {
    clearTimeout(this.pending?.timer);
    this.pending = undefined;
    this.status.textContent = status;
  }

  private render(): void {
    const active = this.conversations.get(this.selected);
    if (active && this.visible) active.unread = 0;
    this.contacts.replaceChildren(new Option('New message', ''));
    let unread = 0;
    for (const [id, thread] of this.conversations) {
      unread += thread.unread;
      this.contacts.add(new Option(thread.name + (thread.unread ? ' · ' + thread.unread : ''), id));
    }
    this.contacts.value = this.selected;
    this.onUnread(unread);
    this.numberField.hidden = !!active;
    this.number.required = !active;
    this.history.replaceChildren();
    if (active) {
      for (const item of active.messages) {
        const line = document.createElement('p');
        line.dataset.direction = item.direction;
        line.textContent = item.text;
        this.history.append(line);
      }
      this.history.scrollTop = this.history.scrollHeight;
    } else {
      const empty = document.createElement('p');
      empty.className = 'vibe-phone__empty';
      empty.textContent = 'Send a message to a resident who’s online.';
      this.history.append(empty);
    }
  }
}
