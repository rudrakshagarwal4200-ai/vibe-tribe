import {
  STUDIO_DECOR, STUDIO_PARTS, STUDIO_SLOTS,
  STUDIO_ART_SHEET, STUDIO_LAYOUT_LIMIT, STUDIO_PROJECT_URL_LIMIT, studioVolume, validStudioProjectUrl,
  STUDIO_CAR_RECIPE, STUDIO_CRAFT_PARTS, STUDIO_MATERIAL_PRICE, STUDIO_VEHICLE_RECIPES,
  type StudioClientMessage, type StudioDecor, type StudioPart, type StudioRoom, type StudioServerMessage,
  type StudioCraftPart, type StudioSlot, type StudioVehicleCategory, type StudioView, type StudioWorkspace,
  type StudioIntegration, type StudioProposal,
} from '../shared/vibe-studio.ts';
import { districtDollars } from './district-insights.ts';
import { gameUrl } from './game-origin.ts';
import { roomPalette, refreshFurnitureSlot, selectFurnitureSlot } from './room-palette.ts';
import { RoomChatInput } from './room-chat-input.ts';

export const roomProfileLink = (house: string) => '/profile.html?room=' + encodeURIComponent(house);
type Command = Exclude<StudioClientMessage, { action: 'state' }>;
type Result = Extract<StudioServerMessage, { type: 'studio-result' }>;
type Generation = 'generate' | 'generate-part';
type ChatMessage = { speaker: 'resident' | 'studio'; text: string };
type ConnectionPanel = 'chat' | 'agent';
export type DraftPreview = { house: string; proposal: StudioProposal };
const label = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ');
const providerKeys = {
  openai: { name: 'OpenAI', url: 'https://platform.openai.com/api-keys', link: 'Get an OpenAI API key ↗' },
  gemini: { name: 'Gemini', url: 'https://aistudio.google.com/app/apikey', link: 'Get a Gemini API key ↗' },
};

export class RoomStudio {
  view?: StudioView;
  private readonly keys = new Map<string, string>();
  private readonly conversations = new Map<string, ChatMessage[]>();
  private readonly chatInput = new RoomChatInput();
  private ai?: StudioIntegration;
  private connectionPanel: ConnectionPanel = 'chat';
  private previewHouse?: string;
  private comparePublished?: { house: string; draft: string };
  private selectedSlot: StudioSlot = 'front-left';
  private selectedWorkspace?: string;
  private generating?: Generation;
  private status = '';
  private result?: Result['app'];
  private category: StudioVehicleCategory = 'car';
  private studioPanel?: HTMLElement;
  private readonly sections = new Map<string, { element: HTMLElement; markup: string }>();
  private readonly escape: (value: unknown) => string;
  send: (message: StudioClientMessage) => boolean = () => false;
  sessionToken: () => string | undefined = () => undefined;
  drive: (id: string) => void = () => {};
  applyPreview: (draft?: DraftPreview) => void = () => {};
  enterPreview: (name: string, house: string) => void = () => {};

  private get workspace() {
    return this.view?.showcase?.find(({ house }) => house === this.selectedWorkspace)
      ?? this.view?.owned ?? this.view?.showcase?.[0];
  }

  private get key() {
    const house = this.workspace?.house;
    return house ? this.keys.get(house) : undefined;
  }

  private roomWorkspace(house: string) {
    return this.view?.owned?.house === house ? this.view.owned : this.view?.showcase?.find((entry) => entry.house === house);
  }

  private refreshPreview(): void {
    const room = this.workspace;
    if (!room?.draft || room.status === 'approved' ||
        (this.comparePublished?.house === room.house && this.comparePublished.draft === JSON.stringify(room.draft))) {
      if (this.previewHouse) this.clearPreview();
      return;
    }
    this.comparePublished = undefined;
    this.previewHouse = room.house;
    this.applyPreview({ house: room.house, proposal: room.draft });
  }

  private clearPreview(): void {
    this.previewHouse = undefined;
    this.applyPreview();
  }

  selectHouse(house: string): void {
    if (this.generating && this.workspace?.house !== house) return;
    this.selectedWorkspace = house;
    this.status = '';
    this.result = undefined;
    this.refreshPreview();
    this.render();
  }

  private addChat(house: string, message: ChatMessage): void {
    const messages = this.conversations.get(house) ?? [];
    messages.push(message);
    this.conversations.set(house, messages.slice(-24));
  }

  constructor(private readonly root: HTMLElement, escape: (value: unknown) => string) {
    this.escape = escape;
    root.addEventListener('submit', (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.dataset.studioForm) return;
      event.preventDefault();
      if (form.reportValidity()) void this.submit(form);
    });
    root.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-studio-action]');
      if (button && !button.disabled) void this.click(button);
    });
    root.addEventListener('input', (event) => {
      const input = event.target;
      const house = this.workspace?.house;
      if (house && input instanceof HTMLTextAreaElement && input.form?.dataset.studioForm === 'chat')
        this.chatInput.edit(house, input.value);
    });
    root.addEventListener('change', (event) => {
      const select = event.target;
      if (!(select instanceof HTMLSelectElement)) return;
      if (select.matches('[data-studio-workspace]')) {
        if (this.generating) {
          select.value = this.workspace?.house ?? '';
          return;
        }
        this.selectHouse(select.value);
        return;
      }
      if (select.matches('[data-furniture-select], [data-furniture-finish], [data-furniture-app]') && select.form) {
        const slot = select.closest<HTMLElement>('[data-studio-slot]')?.dataset.studioSlot as StudioSlot;
        refreshFurnitureSlot(select.form, slot);
        return;
      }
      if (!select.matches('[data-studio-provider]') || !select.form) return;
      const remote = select.value === 'mcp';
      const panel = select.form.querySelector<HTMLElement>('[data-mcp-field]')!;
      const endpoint = panel.querySelector('input')!;
      const key = select.form.querySelector<HTMLInputElement>('input[name="key"]')!;
      panel.hidden = !remote;
      endpoint.required = remote;
      endpoint.disabled = !remote;
      key.required = !remote;
      key.value = '';
      const provider = providerKeys[select.value === 'gemini' ? 'gemini' : 'openai'];
      key.placeholder = remote ? 'Paste token if required' : 'Paste your API key';
      select.form.querySelector('[data-provider-label]')!.textContent = remote
        ? 'MCP Bearer token (optional)' : provider.name + ' API key';
      const link = select.form.querySelector<HTMLAnchorElement>('[data-provider-key-link]')!;
      link.hidden = remote;
      link.href = provider.url;
      link.textContent = provider.link;
    });
    root.addEventListener('invalid', (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) || !input.form?.matches('[data-studio-form="draft"]')) return;
      const slot = input.closest<HTMLElement>('[data-studio-slot]')?.dataset.studioSlot as StudioSlot | undefined;
      if (slot) { this.selectedSlot = slot; selectFurnitureSlot(input.form, slot); }
      const details = input.closest('details');
      if (details) details.open = true;
    }, true);
  }

  receive(message: StudioServerMessage): void {
    if (message.type === 'studio-state') {
      if (JSON.stringify(this.view) === JSON.stringify(message.studio)) return;
      const previous = this.workspace;
      this.view = message.studio;
      const current = this.workspace;
      if (previous?.house === current?.house && previous?.status === 'submitted' && current) {
        if (current.status === 'approved') this.status = 'Your room is live. Visitors can see the approved design.';
        if (current.status === 'returned') this.status = 'Your room was returned for changes. Check the review note below.';
      }
      const validKeys = new Set([this.view.owned, ...(this.view.showcase ?? [])]
        .filter((workspace) => workspace?.hasApiKey).map((workspace) => workspace!.house));
      for (const house of this.keys.keys()) if (!validKeys.has(house)) this.keys.delete(house);
      if (!this.workspace) {
        this.clearProviderInputs();
        this.ai = undefined;
        this.conversations.clear();
        this.chatInput.clear();
      }
      this.refreshPreview();
      this.render();
      return;
    }
    const house = message.house ?? this.workspace?.house;
    if (house && message.apiKey) this.keys.set(house, message.apiKey);
    if (house && message.ok && message.action === 'revoke-key') this.keys.delete(house);
    const chatRoom = message.action === 'generate' ? this.chatInput.finish(message.ok, house) : undefined;
    if (this.generating === message.action && (message.action !== 'generate' || !this.chatInput.pending))
      this.generating = undefined;
    if (house && message.action === 'save-draft' && message.ok) {
      this.comparePublished = undefined;
      this.refreshPreview();
    }
    if (chatRoom) {
      const edited = this.roomWorkspace(chatRoom);
      const description = message.ok ? edited?.draft?.description : undefined;
      this.addChat(chatRoom, { speaker: 'studio', text: [message.message, description].filter(Boolean).join(' ') });
      if (message.ok && edited?.draft && edited.status !== 'approved') {
        this.comparePublished = undefined;
        this.refreshPreview();
      }
    }
    this.status = message.action === 'save-draft' && message.ok
      ? 'Saved to your house. You can see the changes now; submit for review to share them with visitors.'
      : message.message;
    this.result = message.app;
    if (message.apiKey || message.action === 'revoke-key') this.render();
    this.renderFeedback();
    if (message.ok && this.connectionPanel === 'agent' && house === this.workspace?.house) {
      if (message.apiKey) this.focusRoomKey();
      if (message.action === 'revoke-key')
        this.root.querySelector<HTMLButtonElement>('[data-studio-action="issue-key"]')?.focus();
    }
  }

  reset(): void {
    this.clearProviderInputs();
    this.view = undefined;
    this.keys.clear();
    this.ai = undefined;
    this.connectionPanel = 'chat';
    this.conversations.clear();
    this.chatInput.clear();
    this.comparePublished = undefined;
    this.selectedSlot = 'front-left';
    this.clearPreview();
    this.selectedWorkspace = undefined;
    this.generating = undefined;
    this.result = undefined;
    this.status = '';
    this.studioPanel = undefined;
    this.sections.clear();
    this.render();
  }

  clearProviderInputs(): void {
    for (const input of this.root.querySelectorAll<HTMLInputElement>('form[data-studio-form] input[type="password"]'))
      input.value = '';
  }

  reconnected(generating: boolean): void {
    if (!this.generating || generating) return;
    this.generating = undefined;
    this.status = 'Connection restored. Check your draft before starting another generation.';
    const chatRoom = this.chatInput.finish(false);
    if (chatRoom) this.addChat(chatRoom, { speaker: 'studio', text: this.status });
    this.renderFeedback();
  }

  private post(message: Command): boolean {
    if (this.send(message)) return true;
    this.status = 'The district connection is unavailable. Reconnect and try again.';
    this.result = undefined;
    this.renderFeedback();
    return false;
  }

  private focusRoomKey(): void {
    this.root.querySelector<HTMLButtonElement>('[data-studio-action="copy-connection"][data-target="Room key"]')?.focus();
  }

  private async click(button: HTMLButtonElement): Promise<void> {
    const { studioAction, target, value } = button.dataset;
    const house = studioAction === 'craft-part' ? this.view?.owned?.house : this.workspace?.house;
    if (studioAction === 'choose-slot' && button.form && STUDIO_SLOTS.some((slot) => slot === target)) {
      this.selectedSlot = target as StudioSlot;
      selectFurnitureSlot(button.form, this.selectedSlot);
      return;
    }
    if (studioAction === 'connection-panel' && (target === 'chat' || target === 'agent')) {
      this.connectionPanel = target;
      this.renderFeedback();
      return;
    }
    if (studioAction === 'disconnect-ai' && !this.generating) {
      this.ai = undefined;
      this.status = '';
      this.render();
      this.root.querySelector<HTMLInputElement>('form[data-studio-form="connect-ai"] input[name="key"]')?.focus();
      return;
    }
    if (studioAction === 'see-draft' && this.workspace?.draft && this.workspace.status !== 'approved') {
      this.comparePublished = undefined;
      this.refreshPreview();
      this.enterPreview(this.workspace.houseName, this.workspace.house);
      return;
    }
    if (studioAction === 'clear-preview') {
      if (this.workspace?.draft) this.comparePublished = { house: this.workspace.house, draft: JSON.stringify(this.workspace.draft) };
      this.clearPreview();
      this.renderFeedback();
      return;
    }
    if (studioAction === 'drive' && target) this.drive(target);
    if (studioAction === 'category' && target && Object.hasOwn(STUDIO_VEHICLE_RECIPES, target)) {
      this.category = target as StudioVehicleCategory;
      this.render();
    }
    if (studioAction === 'buy-guide' && target) this.post({ type: 'studio', action: 'buy-guide', part: target as StudioCraftPart });
    if (studioAction === 'craft-part' && target && house) this.post({ type: 'studio', action: 'craft-part', house, designId: target });
    if (studioAction === 'copy-connection') {
      const field = button.parentElement?.querySelector('input');
      const feedback = button.closest('section')?.querySelector<HTMLElement>('[data-connection-status]');
      if (!field || !feedback) return;
      try {
        await navigator.clipboard.writeText(field.value);
        feedback.textContent = target + ' copied.';
      } catch {
        field.type = 'text';
        field.focus();
        field.select();
        feedback.textContent = 'Text selected. Use your device’s Copy command.';
      }
      return;
    }
    if (studioAction === 'download-brief' && this.key) {
      try {
        const response = await fetch(gameUrl(STUDIO_ART_SHEET), { headers: { Authorization: 'Bearer ' + this.key } });
        if (!response.ok || response.headers.get('Content-Type') !== 'application/pdf') throw new Error();
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = 'vibe-tribe-room-template.pdf';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        this.status = 'Art brief downloaded.';
      } catch {
        this.status = 'The art brief could not be downloaded. Check your room key and try again.';
      }
      this.renderFeedback();
    }
    if (studioAction === 'private-image' && target) {
      const token = this.sessionToken();
      const preview = button.parentElement?.querySelector<HTMLImageElement>('[data-private-preview]');
      if (!token || !preview) return;
      try {
        const response = await fetch(gameUrl('/api/studio/image/' + encodeURIComponent(target)), { headers: { Authorization: 'Bearer ' + token } });
        if (!response.ok) throw new Error('Preview unavailable.');
        const url = URL.createObjectURL(await response.blob());
        preview.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
        preview.addEventListener('error', () => URL.revokeObjectURL(url), { once: true });
        preview.src = url;
        preview.hidden = false;
      } catch {
        this.status = 'The private image could not be opened.';
        this.renderFeedback();
      }
    }
    if (house && (studioAction === 'issue-key' || studioAction === 'revoke-key' || studioAction === 'submit'))
      this.post({ type: 'studio', action: studioAction, house });
    if (target && (studioAction === 'buy-listing' || studioAction === 'cancel-listing'))
      this.post({ type: 'studio', action: studioAction, listing: target });
    if (target && value && studioAction === 'run-app')
      this.post({ type: 'studio', action: 'run-app', house: target, prop: value as StudioSlot });
  }

  private async submit(form: HTMLFormElement): Promise<void> {
    const values = new FormData(form);
    const string = (name: string) => String(values.get(name) ?? '').trim();
    const number = (name: string) => Number(string(name));
    const workshop = ['generate-part', 'craft', 'rent'].includes(form.dataset.studioForm ?? '');
    const house = (workshop ? this.view?.owned : this.workspace)?.house;
    switch (form.dataset.studioForm) {
      case 'draft': {
        if (!house) return;
        const projectUrl = string('projectUrl');
        if (projectUrl && !validStudioProjectUrl(projectUrl)) {
          this.status = 'Enter a complete HTTPS project link.';
          this.renderFeedback();
          return;
        }
        let layout: unknown;
        try {
          layout = JSON.parse(string('layout') || '[]');
          if (!Array.isArray(layout)) throw new Error('Expected an array.');
        } catch {
          this.status = 'Enter the 3D layout as a JSON array of blocks.';
          this.renderFeedback();
          return;
        }
        const decor: StudioDecor[] = [];
        for (const slot of STUDIO_SLOTS) {
          const kind = string(slot) as StudioDecor['kind'];
          if (!STUDIO_DECOR.includes(kind)) continue;
          const item: StudioDecor = { slot, kind, color: string(slot + '-color'), label: string(slot + '-label') };
          const app = string(slot + '-app');
          const text = string(slot + '-text');
          if (kind === 'terminal' && (app === 'note' || app === 'counter')) item.app = { kind: app, text };
          if (kind === 'terminal' && app === 'poll') item.app = { kind: app, text, options: [string(slot + '-a'), string(slot + '-b')] };
          decor.push(item);
        }
        const title = string('title') || this.workspace!.houseName.slice(0, 48);
        this.post({ type: 'studio', action: 'save-draft', house, proposal: { title, description: string('description'), decor, layout, ...(projectUrl && { projectUrl }) } });
        break;
      }
      case 'chat': {
        const prompt = string('prompt');
        if (!house || !this.ai || this.generating || !prompt) return;
        if (!this.post({ type: 'studio', action: 'generate', house, prompt, integration: this.ai })) return;
        this.chatInput.sent(house, prompt);
        this.generating = 'generate';
        this.addChat(house, { speaker: 'resident', text: prompt });
        this.status = '';
        this.result = undefined;
        this.renderFeedback();
        break;
      }
      case 'connect-ai':
      case 'generate-part': {
        if (!house || this.generating) return;
        const target = string('provider');
        const password = form.elements.namedItem('key') as HTMLInputElement;
        const apiKey = password.value.trim();
        const integration: StudioIntegration = target === 'mcp'
          ? { kind: 'mcp' as const, url: string('endpoint'), apiKey: apiKey || undefined }
          : { kind: target === 'gemini' ? 'gemini' as const : 'openai' as const, apiKey };
        const prompt = string('prompt');
        if ((target === 'mcp' && !string('endpoint')) || (target !== 'mcp' && !apiKey)) {
          this.status = 'Enter your provider credential or a district MCP address.';
          this.result = undefined;
          this.renderFeedback();
          return;
        }
        if (form.dataset.studioForm === 'connect-ai') {
          password.value = '';
          this.ai = integration;
          this.status = '';
          this.result = undefined;
          this.render();
          this.root.querySelector<HTMLTextAreaElement>('form[data-studio-form="chat"] textarea')?.focus();
          return;
        }
        if (!prompt) return;
        const posted = this.post({ type: 'studio', action: 'generate-part', house, category: this.category, part: string('part') as StudioCraftPart, prompt, integration });
        if (posted) {
          password.value = '';
          this.generating = 'generate-part';
          this.status = 'Generating a private draft…';
          this.result = undefined;
          this.renderFeedback();
        }
        break;
      }
      case 'use-room-key': {
        if (!house || this.key || !this.workspace?.hasApiKey) return;
        const key = string('roomKey').replace(/^Bearer\s+/i, '');
        const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        if (submit.disabled) return;
        const feedback = form.querySelector<HTMLElement>('[role="status"]')!;
        submit.disabled = true;
        feedback.textContent = 'Checking room key…';
        try {
          const response = await fetch(gameUrl('/api/studio'), {
            headers: { Authorization: 'Bearer ' + key },
            signal: AbortSignal.timeout(8000),
          });
          const room: { house?: string } = response.ok ? await response.json() : {};
          if (!form.isConnected || this.workspace?.house !== house || !this.workspace.hasApiKey || this.key) return;
          if (room.house === house) {
            this.keys.set(house, key);
            this.status = 'Room key ready for this session.';
            this.result = undefined;
            this.render();
            this.focusRoomKey();
          } else {
            feedback.textContent = response.ok || response.status === 401
              ? 'Enter an active key for this room.' : 'The room key could not be checked. Try again.';
          }
        } catch {
          feedback.textContent = 'The room key could not be checked. Try again.';
        } finally {
          submit.disabled = false;
        }
        break;
      }
      case 'upload': {
        const file = values.get('png');
        if (!this.key || !(file instanceof File) || !file.size) return;
        try {
          const r = await fetch(gameUrl('/api/studio/image'), {
            method: 'POST', headers: { 'Content-Type': 'image/png', Authorization: 'Bearer ' + this.key }, body: file,
          });
          const result = await r.json().catch(() => null) as { error?: string } | null;
          this.status = r.ok ? 'Artwork saved privately and sent for administrator review.' : result?.error ?? 'The PNG could not be uploaded.';
          if (r.ok) this.send({ type: 'studio', action: 'state' });
        } catch { this.status = 'The upload failed. Check your connection and retry.'; }
        this.renderFeedback();
        break;
      }
      case 'review':
        this.post({ type: 'studio', action: 'review', house: string('house'), revision: string('revision'), approve: string('decision') === 'publish', note: string('note') });
        break;
      case 'rent':
        if (house) this.post({ type: 'studio', action: 'list-rental', house, price: number('price'), days: number('days') });
        break;
      case 'parts':
        this.post({ type: 'studio', action: 'buy-parts', part: string('part') as StudioPart, quantity: number('quantity') });
        break;
      case 'materials':
        this.post({ type: 'studio', action: 'buy-material', quantity: number('quantity') });
        break;
      case 'craft':
        if (house) {
          const components = STUDIO_CAR_RECIPE.map((part) => string(part)) as [string, string, string, string];
          this.post({ type: 'studio', action: 'craft-car', house, name: string('name'), category: this.category, components });
        }
        break;
      case 'sell': {
        const car = string('car');
        const component = string('component');
        const item = car ? { kind: 'car' as const, car } : component ? { kind: 'component' as const, component } : { kind: 'part' as const, part: string('part') as StudioPart };
        this.post({ type: 'studio', action: 'list-item', item, price: number('price'), quantity: car || component ? undefined : number('quantity') });
        break;
      }
      case 'app':
        this.post({ type: 'studio', action: 'run-app', house: string('house'), prop: string('slot') as StudioSlot, input: number('choice') });
        break;
    }
  }

  private renderFeedback(): void {
    const furnitureForm = this.root.querySelector<HTMLFormElement>('[data-studio-form="draft"]');
    if (furnitureForm) selectFurnitureSlot(furnitureForm, this.selectedSlot);
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-studio-action="connection-panel"]'))
      button.setAttribute('aria-pressed', String(button.dataset.target === this.connectionPanel));
    for (const panel of this.root.querySelectorAll<HTMLElement>('[data-studio-connection]'))
      panel.hidden = panel.dataset.studioConnection !== this.connectionPanel;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-generate-submit]')) {
      button.disabled = this.generating !== undefined;
      button.textContent = (button.form?.dataset.studioForm === this.generating ||
        (button.form?.dataset.studioForm === 'chat' && this.generating === 'generate'))
        ? 'Generating…' : button.dataset.generateSubmit!;
    }
    const house = this.workspace?.house;
    const prompt = this.root.querySelector<HTMLTextAreaElement>('[data-studio-form="chat"] textarea');
    const draft = this.chatInput.value(house);
    if (prompt && prompt.value !== draft) prompt.value = draft;
    const disconnect = this.root.querySelector<HTMLButtonElement>('[data-studio-action="disconnect-ai"]');
    if (disconnect) disconnect.disabled = Boolean(this.generating);
    const log = this.root.querySelector<HTMLElement>('[data-studio-chat-log]');
    if (log && house) {
      const messages = this.conversations.get(house) ?? [];
      const markup = messages.map(({ speaker, text }) => `<li data-speaker="${speaker}"><strong>${speaker === 'resident' ? 'You' : 'Studio'}</strong><p>${this.escape(text)}</p></li>`).join('');
      if (log.innerHTML !== markup) {
        log.innerHTML = markup;
        log.scrollTop = log.scrollHeight;
      }
    }
    const preview = this.root.querySelector<HTMLButtonElement>('[data-studio-action="see-draft"]');
    if (preview) preview.hidden = !this.workspace?.draft || this.workspace.status === 'approved';
    const clear = this.root.querySelector<HTMLButtonElement>('[data-studio-action="clear-preview"]');
    if (clear) clear.hidden = this.previewHouse !== house;
    const output = this.root.querySelector('[data-studio-status]');
    if (!output) return;
    if (!this.result) { output.textContent = this.status; return; }
    const app = this.result;
    output.textContent = app.kind === 'note' ? app.text : app.kind === 'counter' ? `${app.text} · ${app.count}`
      : `${app.text} · ${app.options[0]} (${app.votes[0]}) · ${app.options[1]} (${app.votes[1]})`;
  }

  render(): void {
    const panel = this.root.querySelector<HTMLElement>('[data-studio-page]');
    if (!panel) return;
    const active = document.activeElement;
    const focused = panel.dataset.studioPage === 'studio' && active instanceof HTMLElement && panel.contains(active)
      ? active : undefined;
    if (!this.view) panel.innerHTML = '<p>Loading district records…</p>';
    else if (panel.dataset.studioPage === 'market') panel.innerHTML = this.market(this.view);
    else this.updateStudio(panel, this.studio(this.view));
    this.renderFeedback();
    if (focused && document.activeElement !== focused && panel.getClientRects().length) {
      const target = panel.contains(focused) && focused.getClientRects().length
        ? focused : panel.closest<HTMLElement>('[tabindex]');
      target?.focus({ preventScroll: true });
    }
  }

  private updateStudio(panel: HTMLElement, html: string): void {
    if (panel !== this.studioPanel) {
      this.studioPanel = panel;
      this.sections.clear();
      panel.replaceChildren();
    }
    const draft = document.createElement('template');
    draft.innerHTML = html;
    for (const next of Array.from(draft.content.children) as HTMLElement[]) {
      const key = next.dataset.studioSection!;
      const old = this.sections.get(key);
      const markup = next.outerHTML;
      if (old?.markup === markup) continue;
      if (old) {
        const sameRoom = !!next.dataset.room && next.dataset.room === old.element.dataset.room;
        // A workspace change or a new provider option must not replace the focused selector.
        const picker = key === 'title' ? '[data-studio-workspace]'
          : key === 'provider' && sameRoom ? '[data-studio-provider]' : undefined;
        if (picker) {
          const current = old.element.querySelector<HTMLSelectElement>(picker);
          const incoming = next.querySelector<HTMLSelectElement>(picker);
          const value = key === 'title' ? incoming?.value : current?.value;
          if (current && incoming && value !== undefined && [...incoming.options].some((option) => option.value === value)) {
            current.replaceChildren(...incoming.options);
            current.value = value;
            this.sections.set(key, { element: old.element, markup });
            continue;
          }
        }
        if (old.element instanceof HTMLDetailsElement && next instanceof HTMLDetailsElement)
          next.open = old.element.open;
        const expanded = new Set([...old.element.querySelectorAll<HTMLDetailsElement>('details[open][data-editor]')]
          .map((detail) => detail.dataset.editor));
        for (const detail of next.querySelectorAll<HTMLDetailsElement>('details[data-editor]'))
          detail.open = expanded.has(detail.dataset.editor);
        // Keep connection inputs during same-room updates such as fresh artwork.
        if (key === 'agent' && sameRoom) {
          for (const selector of ['details[data-editor="saved-key"]',
            ':scope > .studio-copy:has(> [data-target="MCP server URL"])',
            ':scope > .studio-copy:has(> [data-target="REST API URL"])']) {
            const previous = old.element.querySelector(selector);
            if (previous) next.querySelector(selector)?.replaceWith(previous);
          }
        }
        old.element.replaceWith(next);
      } else panel.append(next);
      this.sections.set(key, { element: next, markup });
    }
  }

  room(room: StudioRoom): string {
    const e = this.escape;
    const projectUrl = room.proposal.projectUrl;
    return `<div class="studio-box"><h3>${e(room.proposal.title)}</h3><p>${e(room.proposal.description)}</p>
      ${room.imageUrl ? `<img class="studio-preview" src="${e(room.imageUrl)}" alt="${e(room.proposal.title)} room artwork">` : ''}
      ${validStudioProjectUrl(projectUrl) ? `<a class="studio-link" href="${e(projectUrl)}" target="_blank" rel="noopener noreferrer">Visit project ↗</a>` : ''}
      <a class="studio-link" href="${roomProfileLink(room.house)}" target="_blank" rel="noopener">Open public profile ↗</a>
      ${room.proposal.decor.filter(({ app }) => app).map(({ slot, label: name, app }) => app?.kind === 'poll'
        ? `<form class="studio-actions" data-studio-form="app"><input type="hidden" name="house" value="${e(room.house)}"><input type="hidden" name="slot" value="${slot}"><label>${e(name)}<select name="choice"><option value="0">${e(app.options[0])}</option><option value="1">${e(app.options[1])}</option></select></label><button>Vote</button></form>`
        : `<button data-studio-action="run-app" data-target="${e(room.house)}" data-value="${slot}">${e(name || label(app!.kind))}</button>`).join('')}
      <p data-studio-status role="status"></p></div>`;
  }

  private connectionFields(configured: boolean): string {
    return `<label>AI provider<select name="provider" data-studio-provider>
      <option value="openai">OpenAI</option><option value="gemini">Gemini</option>${configured ? '<option value="mcp">MCP server</option>' : ''}
    </select></label>
    <div data-mcp-field hidden>
      <label>MCP server URL<input type="url" name="endpoint" placeholder="https://your-server.example/mcp" maxlength="240" autocomplete="off" autocapitalize="none" spellcheck="false" disabled></label>
      <p class="studio-help">Use an MCP server configured for this district.</p>
    </div>
    <label><span data-provider-label>OpenAI API key</span><input type="password" name="key" placeholder="Paste your API key" minlength="8" maxlength="512" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
    <a class="studio-link studio-help" data-provider-key-link href="${providerKeys.openai.url}" target="_blank" rel="noopener noreferrer">${providerKeys.openai.link}</a>`;
  }

  private copyConnection(name: string, value: string, secret = false): string {
    return `<div class="studio-copy"><label>${this.escape(name)}<input type="${secret ? 'password' : 'text'}" readonly autocomplete="off" spellcheck="false" value="${this.escape(value)}"></label>
      <button type="button" data-studio-action="copy-connection" data-target="${this.escape(name)}" aria-label="Copy ${this.escape(name)}">Copy</button></div>`;
  }

  private agentConnection(workspace: StudioWorkspace): string {
    const roomKey = this.key;
    const mcpUrl = gameUrl('/api/studio/mcp');
    const apiUrl = gameUrl('/api/studio');
    return `<section id="room-studio-agent" data-studio-section="agent" data-studio-connection="agent" data-room="${this.escape(workspace.house)}" class="studio-box studio-agent" hidden>
      <h3>Connect an external agent</h3>
      <p class="studio-help">One room key works with MCP and the REST API. It allows read-only source access and private drafts for this room. The district admin approves what visitors see.</p>
      <div class="studio-form studio-agent-key">
        ${roomKey ? this.copyConnection('Room key', roomKey, true) : workspace.hasApiKey
          ? `<details data-editor="saved-key"><summary>Use a saved room key</summary>
            <form data-studio-form="use-room-key" class="studio-form">
              <label>Saved room key<input name="roomKey" type="password" placeholder="Paste your room key" maxlength="87" required autocomplete="off" autocapitalize="none" spellcheck="false"></label>
              <button type="submit" class="primary">Use room key</button>
              <p class="studio-help studio-copy-status" role="status"></p>
            </form></details>` : ''}
        <div class="studio-actions">
          ${roomKey ? '' : `<button type="button" ${workspace.hasApiKey ? '' : 'class="primary"'} data-studio-action="issue-key">${workspace.hasApiKey ? 'Replace room key' : 'Create room key'}</button>`}
          ${workspace.hasApiKey ? '<button type="button" data-studio-action="revoke-key">Revoke room key</button>' : ''}
        </div>
        ${!roomKey && workspace.hasApiKey ? '<p class="studio-help">Replacing or revoking a key disconnects apps using it.</p>' : ''}
      </div>
      ${this.copyConnection('MCP server URL', mcpUrl)}
      ${this.copyConnection('REST API URL', apiUrl)}
      <p class="studio-help studio-copy-status" data-connection-status role="status"></p>
      <details data-editor="setup"><summary>Setup instructions</summary>
        <div class="studio-form">
          <p><strong>MCP.</strong> Choose Streamable HTTP and paste the server URL and room key into your client’s URL and Bearer token fields. Run <code>room_template</code> to get the room details.</p>
          <p class="studio-help">With Codex CLI, set <code>VIBE_ROOM_KEY</code> to your room key in the terminal environment and run this command.</p>
          ${this.copyConnection('Codex command', `codex mcp add vibe-tribe --url "${mcpUrl}" --bearer-token-env-var VIBE_ROOM_KEY`)}
          <p><strong>REST API.</strong> Replace <code>YOUR_ROOM_KEY</code> in this example with your room key to fetch the room template and draft.</p>
          ${this.copyConnection('REST example', `curl -H "Authorization: Bearer YOUR_ROOM_KEY" "${apiUrl}"`)}
        </div>
      </details>
      <details data-editor="artwork"><summary>PDF art brief and PNG upload</summary>
        <div class="studio-form">${roomKey ? `<button type="button" data-studio-action="download-brief">Download the PDF art brief</button>
          <form data-studio-form="upload" class="studio-form"><label>Transparent PNG, up to 512 × 512<input name="png" type="file" accept="image/png" required></label><button type="submit">Upload and request review</button></form>`
          : '<p class="studio-help">Create a room key or use your saved key to download the brief and upload artwork.</p>'}
          ${workspace.hasImage ? `<div><button type="button" data-studio-action="private-image" data-target="${this.escape(workspace.house)}">Preview room artwork</button><img class="studio-preview" alt="Private room artwork" data-private-preview hidden></div>` : ''}
        </div>
      </details>
    </section>`;
  }

  private studio(view: StudioView): string {
    const e = this.escape;
    const workspace = this.workspace;
    const proposal = workspace?.draft;
    const previewControls = `<button type="button" data-studio-action="see-draft" hidden>View draft in house</button>
      <button type="button" data-studio-action="clear-preview" hidden>Show published room</button>`;
    const volume = workspace && studioVolume(workspace.house);
    const editor = workspace ? `<section data-studio-section="editor" data-room="${e(workspace.house)}" class="studio-box studio-furnish"><h3>Decorate your room</h3>
      <p class="studio-help">Choose a spot on the floor plan, pick furniture and a finish, then save to see it in your house.</p>
      <form data-studio-form="draft" class="studio-form">
        ${roomPalette(proposal?.decor ?? [], 'front-left', e)}
        <button class="primary" type="submit">Save furniture to my house</button>
        <details data-editor="profile"><summary>Room profile &amp; project</summary><div class="studio-form">
          <label>Room title<input name="title" maxlength="48" value="${e(proposal?.title ?? workspace.houseName.slice(0, 48))}"></label>
          <label>About the room<textarea name="description" maxlength="240">${e(proposal?.description)}</textarea></label>
          <label>Project website<input type="url" name="projectUrl" maxlength="${STUDIO_PROJECT_URL_LIMIT}" placeholder="https://your-project.example" value="${e(proposal?.projectUrl)}"></label>
        </div></details>
        <details data-editor="layout"><summary>Advanced: custom 3D layout</summary><div class="studio-form">
          ${volume ? `<p>${volume.width.toFixed(1)} × ${volume.depth.toFixed(1)} m inside, ${(volume.roof.eave + volume.roof.rise - volume.floor).toFixed(1)} m high.</p>` : ''}
          <p>For custom architecture, place up to ${STUDIO_LAYOUT_LIMIT} blocks. Use local metres for the centre (x, y, z) and size (w, h, d). The entrance is on +z.</p>
          <label>Layout JSON<textarea name="layout" rows="6" spellcheck="false">${e(JSON.stringify(proposal?.layout ?? [], undefined, 2))}</textarea></label>
          <p>Example <code>{"x":-3,"y":0.58,"z":0,"w":4,"h":1,"d":2,"color":"#735842"}</code></p>
        </div></details>
      </form></section>` : '<section data-studio-section="editor" hidden></section>';
    const publish = workspace ? `<section data-studio-section="review-status" class="studio-review-status">
      <span>Room status <strong class="studio-pill">${label(workspace.status)}</strong></span>
      ${workspace.note ? `<p>${e(workspace.note)}</p>` : ''}
      ${proposal && workspace.status !== 'submitted' && workspace.status !== 'approved' ? '<button type="button" data-studio-action="submit">Submit for review</button>' : ''}
      ${previewControls}</section>`
      : '<section data-studio-section="review-status" hidden></section>';
    const connections = workspace ? `<div data-studio-section="connections" class="studio-connection-tabs" role="group" aria-label="Room Studio connections">
      <button type="button" data-studio-action="connection-panel" data-target="chat" aria-controls="room-studio-chat" aria-pressed="true">AI chat</button>
      <button type="button" data-studio-action="connection-panel" data-target="agent" aria-controls="room-studio-agent" aria-pressed="false">API &amp; MCP</button>
    </div>` : '<div data-studio-section="connections" hidden></div>';
    const provider = workspace ? `<section id="room-studio-chat" data-studio-section="provider" data-studio-connection="chat" data-room="${e(workspace.house)}" class="studio-box studio-build"><h3>Design with AI</h3>
      ${this.ai ? `<div class="studio-chat-bar"><p>AI chat · ${this.ai.kind === 'openai' ? 'OpenAI' : this.ai.kind === 'gemini' ? 'Gemini' : 'MCP'}</p><button type="button" data-studio-action="disconnect-ai">Disconnect AI</button></div>
        <ol class="studio-chat-log" data-studio-chat-log role="log" aria-label="Room design messages" aria-live="polite"></ol>
        <form class="studio-form" data-studio-form="chat">
          <label>Describe a change<textarea name="prompt" rows="2" required maxlength="1000" placeholder="Add a walnut desk and a warm lamp by the window."></textarea></label>
          <button type="submit" class="primary" data-generate-submit="Send">Send</button>
        </form>
        <p class="studio-help">AI edits your private draft. The district admin approves changes before visitors see them.</p>`
        : `<p class="studio-help">Paste a provider API key to start designing your room in chat.</p>
        <form class="studio-form" data-studio-form="connect-ai">
          ${this.connectionFields(view.mcpConfigured)}
          <button type="submit" class="primary">Open AI chat</button>
        </form>`}</section>`
      : '<section data-studio-section="provider" class="studio-box"><p>Occupy a house to start building and connect an AI agent.</p></section>';
    const agent = workspace ? this.agentConnection(workspace) : '<section data-studio-section="agent" hidden></section>';
    const review = view.review.length ? `<section data-studio-section="review" class="studio-box"><h3>Approval queue</h3>${view.review.map((room) => `<article>
      <h4>${e(room.proposal.title)} · ${e(room.houseName)}</h4><p>${e(room.proposal.description)}</p><p>${room.proposal.decor.map((item) => `${label(item.slot)} / ${label(item.kind)} ${e(item.label)}`).join(' · ')}</p>
      ${room.proposal.projectUrl ? `<p>Project website <a class="studio-link" href="${e(room.proposal.projectUrl)}" target="_blank" rel="noopener noreferrer">${e(room.proposal.projectUrl)}</a></p>` : ''}
      ${room.hasImage ? `<div><button data-studio-action="private-image" data-target="${e(room.house)}">Preview artwork</button><img class="studio-preview" alt="Submitted room artwork" data-private-preview hidden></div>` : ''}
      <form data-studio-form="review" class="studio-actions"><input type="hidden" name="house" value="${e(room.house)}"><input type="hidden" name="revision" value="${room.revision}">
      <label>Decision<select name="decision"><option value="publish">Approve</option><option value="return">Return for changes</option></select></label>
      <label>Review note<input name="note" maxlength="180"></label><button>Save decision</button></form></article>`).join('')}</section>` : '<section data-studio-section="review" hidden></section>';
    const workspaces = view.showcase?.length
      ? `<label>Room workspace<select data-studio-workspace>${[...(view.owned ? [view.owned] : []), ...view.showcase]
        .map((room) => `<option value="${e(room.house)}"${room.house === workspace?.house ? ' selected' : ''}>${e(room.houseName)}</option>`).join('')}</select></label>`
      : workspace ? `<p>${e(workspace.houseName)}</p>` : '';
    return `<header data-studio-section="title" class="studio-heading"><h2>Room Studio</h2>${workspaces}</header>
      <p data-studio-section="feedback" data-studio-status role="status"></p>${publish}${editor}${connections}${provider}${agent}${review}
      <details data-studio-section="published" class="studio-box studio-disclosure"${view.rooms.length ? '' : ' hidden'}><summary>Published rooms</summary>
      ${view.rooms.map((room) => `<a class="studio-link" href="${roomProfileLink(room.house)}" target="_blank" rel="noopener">${e(room.proposal.title)} · ${e(room.houseName)} ↗</a>`).join('')}</details>`;
  }

  private market(view: StudioView): string {
    const e = this.escape;
    const parts = Object.entries(STUDIO_PARTS).map(([id, part]) => `<option value="${id}">${part.name} · ${districtDollars(part.price)}</option>`).join('');
    const cars = view.inventory.cars;
    const listings = view.listings.map((item) => `<li><div><strong>${e(item.kind === 'rental' ? item.houseName + ' · ' + item.days + ' day lease' : item.kind === 'car' ? item.car.name + ' · ' + label(item.car.category ?? 'car') : item.kind === 'component' ? item.component.label + ' · ' + item.component.variant : STUDIO_PARTS[item.part].name + ' × ' + item.quantity)}</strong>
      <p>${e(item.shopName ?? item.sellerName)} · ${districtDollars(item.price)}</p></div>
      <button data-studio-action="${item.own ? 'cancel-listing' : 'buy-listing'}" data-target="${e(item.id)}">${item.own ? 'Cancel listing' : item.kind === 'rental' ? 'Rent' : 'Buy'}</button></li>`).join('');
    return `<p data-studio-status role="status">${e(this.status)}</p>
      <section class="studio-box"><h3>Resident listings</h3>${listings ? `<ul class="studio-list">${listings}</ul>` : '<p>No active listings.</p>'}</section>
      ${this.workshop(view)}
      <section class="studio-box"><h3>Garage and stock</h3>${cars.length ? `<ul class="studio-list">${cars.map((car) => `<li>${e(car.name)} · ${label(car.category ?? 'car')}${car.category === 'shuttle' ? '<span>Use your home launch pad</span>' : `<button data-studio-action="drive" data-target="${e(car.id)}">Drive</button>`}</li>`).join('')}</ul>` : '<p>No vehicles owned.</p>'}
      <form class="studio-actions" data-studio-form="sell"><label>Finished vehicle<select name="car"><option value="">None</option>${cars.map((car) => `<option value="${e(car.id)}">${e(car.name)}</option>`).join('')}</select></label><label>Crafted component<select name="component"><option value="">None</option>${view.inventory.workshop.components.map((item) => `<option value="${e(item.id)}">${e(item.label)} · ${e(item.variant)}</option>`).join('')}</select></label><label>Stock part<select name="part">${parts}</select></label><label>Stock quantity<input type="number" name="quantity" min="1" value="1" required></label><label>Asking price ($)<input type="number" name="price" min="1" required></label><button>List for sale</button></form></section>
      <section class="studio-box"><h3>House leases</h3>${view.rentals.length ? `<ul class="studio-list">${view.rentals.map((rental) => `<li>${e(rental.houseName)}<span>${e(rental.renterName)} · ends ${e(new Date(rental.expires).toLocaleString())}</span></li>`).join('')}</ul>` : '<p>No active leases.</p>'}
      ${view.owned ? '<form class="studio-actions" data-studio-form="rent"><label>Lease price ($)<input type="number" name="price" min="1" required></label><label>Days<input type="number" name="days" min="1" max="30" value="1" required></label><button>List my house for rent</button></form>' : ''}</section>`;
  }

  private workshop(view: StudioView): string {
    const e = this.escape;
    const { guides, material, components } = view.inventory.workshop;
    const recipe = STUDIO_VEHICLE_RECIPES[this.category];
    const slots = STUDIO_CAR_RECIPE.map((part) => {
      const item = recipe.parts[part];
      const cost = STUDIO_CRAFT_PARTS[part];
      const guide = guides.includes(part);
      const draft = view.owned?.partDrafts.find((design) => design.part === part && (design.category ?? 'car') === this.category);
      const variantList = item.variants.join(', ');
      return `<details><summary>${e(item.name)}${draft ? ' · ' + e(draft.variant) : ''}</summary><div class="studio-form">
        ${guide ? `<p>Guidebook · ${e(variantList)} · ${cost.materialCost} material units for each component</p>`
        : `<button data-studio-action="buy-guide" data-target="${part}">Buy guidebook · ${districtDollars(cost.guidePrice)}</button>`}
        ${guide && view.owned ? `<form class="studio-form" data-studio-form="generate-part"><input type="hidden" name="part" value="${part}">
          ${this.connectionFields(view.mcpConfigured)}
          <label>Design this component<textarea name="prompt" maxlength="1000" required></textarea></label><button type="submit" data-generate-submit="Generate component design">Generate component design</button></form>` : ''}
        ${draft ? `<p>${e(draft.label)} · ${e(draft.variant)}</p><button data-studio-action="craft-part" data-target="${e(draft.id)}"${material < cost.materialCost ? ' disabled' : ''}>Craft this component</button>` : ''}</div></details>`;
    }).join('');
    return `<section class="studio-box"><h3>Vehicle workshop</h3>
      <div class="studio-actions">${Object.entries(STUDIO_VEHICLE_RECIPES).map(([id, info]) => `<button data-studio-action="category" data-target="${id}" aria-pressed="${id === this.category}">${e(info.name)}</button>`).join('')}</div>
      <p>${material} material units · ${components.length} crafted components</p><form class="studio-actions" data-studio-form="materials"><label>Material units<input type="number" name="quantity" min="1" max="20" value="1" required></label><button>Buy materials · ${districtDollars(STUDIO_MATERIAL_PRICE)} each</button></form>
      ${slots}${view.owned ? `<form class="studio-form" data-studio-form="craft"><label>Vehicle name<input name="name" required maxlength="44"></label><div class="studio-form-grid">${STUDIO_CAR_RECIPE.map((part) => `<label>${e(recipe.parts[part].name)}<select name="${part}" required><option value="">Choose crafted component</option>${components.filter((item) => item.part === part && (item.category ?? 'car') === this.category).map((item) => `<option value="${e(item.id)}">${e(item.label)} · ${e(item.variant)}</option>`).join('')}</select></label>`).join('')}</div><button class="primary">Assemble ${e(recipe.name.toLowerCase())}</button></form>` : '<p>Occupy a house to generate designs, craft components and assemble vehicles.</p>'}</section>`;
  }
}
