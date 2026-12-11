import { billboardDirectory } from './billboard-directory.ts';
import type { BillboardCampaign } from '../shared/billboards.ts';
import { browserStorage } from './storage.ts';
import { graphicsMode, graphicsModes, type GraphicsMode } from './render-budget.ts';
import { ACCOUNT_USERNAME_MAX, ACCOUNT_USERNAME_MIN } from '../shared/account-name.ts';
import { ACCOUNT_PASSWORD_MIN } from '../shared/catalog.ts';
import { canEnterHouse } from '../shared/map.ts';
import { houseDoorGuidance } from './house-access.ts';
import { peopleHtml, vibePresence } from './people.ts';
import { MAP_ASPECT, MAP_RADIUS, SHOWCASE_MAP_RADIUS, mapHeading, mapPosition, playerMapPose, type MapPose } from './district-map.ts';
import { onShowcaseLevel } from '../shared/showcase.ts';
import { DistrictAtlas } from './atlas.ts';
import { districtDollars, insightsFrame, updateDistrictInsights } from './district-insights.ts';
import type { StudioView } from '../shared/vibe-studio.ts';
import { RoomStudio } from './room-studio.ts';
import { DistrictServices } from './district-services.ts';
import { TownMediaBrowser } from './town-media.ts';
import { VenueControls } from './venue-controls.ts';
import type { MeetupGroup } from '../shared/island-venues.ts';
import { ARENA } from '../shared/island-venues.ts';
import './room-studio.css';
import {
  CHAT_RANGES,
  GIVE_RANGE,
  GOVERNMENT,
  JOBS,
  MAX_PROPS,
  MAX_TRANSFER,
  POCKET_CAPACITY,
  POLICE,
  PROPS,
  SHOP,
  VERSION,
  WEAPONS,
} from '../shared/catalog.ts';
import { BUILDINGS, districtAt } from '../shared/map.ts';
import { distance, eyes } from '../shared/movement.ts';
import type { Door, GameEvent, HouseRequestView, JobId, Player, Snapshot } from '../shared/types.ts';
import type { VoiceStatus } from './voice.ts';
import { guideHtml } from './guide.ts';

export const escape = (text: unknown): string =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const snapshotMenus = new Set(['build', 'context', 'contracts', 'jobs', 'laws', 'players', 'pocket', 'shop']);

const money = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;
export interface AimTarget {
  kind: 'door' | 'entrance' | 'entity' | 'player' | 'mainframe' | 'npc' | 'media' | 'theater' | 'mission' | 'island' | 'bike' | 'exhibit' | 'showcase-terminal';
  id: string;
  title: string;
  detail: string;
  hint: string;
  exhibitPart?: 0 | 1 | 2 | 'illustration';
}
export interface Settings {
  volume: number;
  voiceVolume: number;
  sensitivity: number;
  fov: number;
  thirdFov: number;
  quality: GraphicsMode;
}
export class UI {
  root: HTMLElement;
  menu = '';
  contracts: Extract<GameEvent, { type: 'contract-state' }>['entries'] = [];
  state?: Snapshot;
  player?: Player;
  selectedJob: JobId = 'citizen';
  aim?: AimTarget;
  contextTarget?: AimTarget;
  weaponInspection?: Extract<GameEvent, { type: 'weapon-inspection' }>;
  playing = false;
  chatOpen = false;
  settings: Settings;
  private sceneResolution = '';
  setSceneResolution(width: number, height: number): void {
    this.sceneResolution = 'Current 3D resolution: ' + width + ' × ' + height;
    const value = document.getElementById('scene-resolution');
    if (value) value.textContent = this.sceneResolution;
  }
  serverName = 'Vibe Tribe | Union District';
  lastMenuKey = '';
  username?: string;
  isAdmin = false;
  private billboardCampaigns?: BillboardCampaign[];
  accountBusy = false;
  voice: VoiceStatus = {
    connected: false,
    microphone: 'off',
    talking: false,
    deafened: false,
    level: 0,
    speakers: [],
    muted: new Set(),
  };
  private lastVoiceKey = '';
  private atlas?: HTMLCanvasElement;
  private showcaseMap?: HTMLCanvasElement;
  private atlasView?: DistrictAtlas;
  private mapPose?: MapPose;
  private houseId?: string;
  private houseSignature?: string;
  private roomId?: string;
  private studioView?: StudioView;
  readonly studio: RoomStudio;
  readonly services: DistrictServices;
  readonly media: TownMediaBrowser;
  readonly venues: VenueControls;
  meetupGroup: MeetupGroup | null = null;
  renderTournament = (): string => '';
  houseRequests: HouseRequestView[] = [];
  private townDialog?: Extract<GameEvent, { type: 'town-dialog' }>;
  onPhone: () => void = () => {};
  onFieldBook: () => void = () => {};
  onDroneView: () => void = () => {};
  private droneAvailable = false;
  private lastMinimap = '';
  onMapImage?: (upper?: boolean) => HTMLCanvasElement;
  private menuOpener?: HTMLElement;
  onVoice: (command: 'mic' | 'deafen' | 'mute', id?: string) => void = () => {};
  onConnect: (name: string, password: string, account?: boolean) => void = () => {};
  onAccount: (action: 'login' | 'register', username: string, password: string) => void = () => {};
  onSignOut: () => void = () => {};
  onAction: (action: string, target?: string, value?: string | number | boolean) => void = () => {};
  onChat: (text: string) => void = () => {};
  onResume: () => void = () => {};
  onMenu: () => void = () => {};
  onSettings: () => void = () => {};
  constructor() {
    // Permanent sign-in credentials live in this tab. Discard old remembered sessions.
    browserStorage.remove('account');
    browserStorage.remove('account-token');
    try {
      this.settings = {
        volume: 0.45,
        voiceVolume: 0.8,
        sensitivity: 1,
        fov: 80,
        thirdFov: 72,
        quality: 'auto',
        ...JSON.parse(browserStorage.get('settings') ?? '{}'),
      };
    } catch {
      this.settings = {
        volume: 0.45,
        voiceVolume: 0.8,
        sensitivity: 1,
        fov: 80,
        thirdFov: 72,
        quality: 'auto',
      };
    }
    this.settings.quality = graphicsMode(this.settings.quality);
    this.root = document.getElementById('app')!;
    this.studio = new RoomStudio(this.root, escape);
    this.services = new DistrictServices(this.root, escape);
    this.media = new TownMediaBrowser(this.root);
    this.venues = new VenueControls(this.root, escape);
    this.root.innerHTML = `
      <div id="viewport" aria-label="Vibe Tribe 3D district"></div>
      <div class="film-grain" aria-hidden="true"></div>
      <section id="entry" class="entry">
        <header class="entry-header"><span class="coast-entry-brand"><i aria-hidden="true"></i> VIBE TRIBE</span><div class="version">COAST EDITION <span> / </span> ${VERSION}</div></header>
        <div class="entry-heading"><p class="coast-kicker"><span></span> UNION DISTRICT / COASTAL SYSTEM</p><h1>VIBE <span>TRIBE<span class="brand-period">.</span></span></h1><p class="entry-tagline">Life on the coast.</p><p class="coast-entry-sub">A shared world across six islands.</p></div>
        <div class="entry-panel">
          <div class="coast-entry-intro"><span class="coast-kicker">01 / DISTRICT ACCESS</span><h2>Make yourself<br>at home.</h2></div>
          <div class="entry-tabs" role="group" aria-label="How to join"><button data-action="entry-login" aria-pressed="true">Sign in</button><button data-action="entry-register" aria-pressed="false">Create account</button><button data-action="entry-guest" aria-pressed="false">Guest</button></div><div id="password-row" hidden><label class="field-label" for="server-password">SERVER PASSWORD</label><input id="server-password" type="password" autocomplete="current-password"></div><div id="account-content">${this.accountForm('login', 'entry')}</div><form id="join-form" hidden><label class="field-label" for="player-name">DISPLAY NAME</label><input id="player-name" name="name" minlength="2" maxlength="24" required autocomplete="nickname" placeholder="Choose a name" value="${escape(browserStorage.get('name') ?? '')}"><button id="join-button" class="primary join-button" type="submit"><span>Enter as guest</span><span>↗</span></button><p class="account-help">Create an account later to keep this guest's belongings across browsers.</p></form>
          <p class="entry-consent">By joining, follow the <a href="/rules.html" target="_blank" rel="noopener">community rules</a>. Text chat is logged. <a href="/rules.html#privacy" target="_blank" rel="noopener">Privacy</a> · <a href="https://github.com/rudrakshagarwal4200-ai/vibe-tribe" target="_blank" rel="noopener">Source</a></p><p id="join-status" class="entry-status" role="status">Connecting to the district…</p><div class="entry-options"><button data-menu="help">How to play <span aria-hidden="true">↗</span></button><button data-menu="settings">Settings <span aria-hidden="true">⚙</span></button></div>
        </div>
      </section>
      <div id="hud" hidden>
        <div class="hud-top"><div class="district-label"><span class="coast-hud-mark" aria-hidden="true"></span><div><small>VIBE COAST</small><span id="district">Union Square</span></div></div><div class="district-top-actions"><span id="meme-wallet" class="meme-wallet" aria-label="0 Meme Coins"><img src="/meme-coin.png" alt="" width="22" height="22"><b>0</b></span><button data-menu="market">Market</button><button data-menu="billboards">Billboards</button><div id="admin-hud"></div><div class="server-chip"><span id="online">ONLINE</span><i></i><span id="ping">— ms</span></div></div></div>
        <div id="voice-hud" class="voice-hud"><button id="voice-hud-mic" data-action="voice-mic" aria-label="Enable microphone" disabled><kbd>V</kbd><span id="voice-hint">Enable microphone</span><span class="voice-meter"><i id="voice-level"></i></span></button><div id="voice-speakers" hidden></div></div>
        <div id="lockdown" hidden>⚠ CITY LOCKDOWN <span>Return to your property. Follow Civil Protection instructions.</span></div>
        <div id="vote-banner" hidden></div>
        <div id="crosshair"><i></i><i></i><i></i><i></i><b></b></div><div id="hitmarker" hidden>×</div>
        <div id="target" hidden><div id="target-title"></div><div id="target-detail"></div><div id="target-hint"></div></div>
        <div id="progress" hidden><span></span><progress max="1" value="0"></progress></div>
        <div class="hud-bottom"><section class="vitals"><div class="identity"><span id="job-marker"></span><span id="hud-name">Resident</span><span id="district-coins" class="district-coins"></span><small id="hud-job">Citizen</small></div><div class="wallet"><span id="money">$1,500</span><div><span id="salary">+$45</span><small id="payday">PAYDAY IN 60s</small></div></div><div class="bars"><div class="bar-item"><span>+</span><div><i id="health-bar"></i></div><b id="health">100</b></div><div class="bar-item armor"><span>◇</span><div><i id="armor-bar"></i></div><b id="armor">0</b></div><div class="bar-item hunger"><span>◒</span><div><i id="hunger-bar"></i></div><b id="hunger">100</b></div></div><div id="status-flags"></div></section>
          <nav class="quick-keys" aria-label="District shortcuts">
            <button class="quick-map" data-menu="map"><kbd>M</kbd> Map</button>
            <button id="hud-drone-view" type="button" data-action="drone-view" aria-keyshortcuts="K" hidden><kbd aria-hidden="true">K</kbd> Drone view</button>
            <button data-menu="fov" aria-label="Adjust field of view"><kbd>F2</kbd> FOV</button>
            <button data-menu="pause"><kbd>Esc</kbd> Menu</button>
          </nav>
          <section class="weapon-hud"><div id="weapon-name">KEYS</div><div id="ammo"></div><small id="weapon-tip">LMB use · RMB lock</small></section>
        </div>
        <button id="phone-launcher" class="phone-launcher" data-action="phone-open" aria-label="Open phone" title="Open phone">
          <span class="phone-launcher__icon" aria-hidden="true"></span><span class="coast-phone-label">Phone</span><span id="phone-unread" hidden></span>
        </button>
        <button class="minimap-wrap" data-menu="map" aria-label="Open district map (M)" title="Open district map (M)"><span class="coast-radar-label">RADAR</span><canvas id="minimap" width="288" height="288" aria-hidden="true"></canvas><span class="coast-north">N</span><kbd>M</kbd></button>
        <div id="weapon-strip"></div><div id="chat" class="chat"><div id="chat-lines" aria-live="polite"></div><form id="chat-form" hidden><span id="chat-channel">LOCAL</span><input id="chat-input" maxlength="240" autocomplete="off" aria-label="Chat message" placeholder="Message nearby players, or /ooc for everyone"><button type="submit" aria-label="Send message">Send <kbd aria-hidden="true">↵</kbd></button></form></div>
        <div id="death" hidden></div><div id="damage" aria-hidden="true"></div>
      </div>
      <div id="overlay" class="overlay" hidden>
        <section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <header class="modal-top"><strong id="modal-title">District menu</strong><button id="map-drone-view" type="button" data-action="drone-view" aria-keyshortcuts="K" hidden>Drone view</button><button id="close-menu" class="close-button" aria-label="Close menu">✕ <kbd aria-hidden="true">Esc</kbd></button></header>
          <div class="modal-body"><nav id="menu-nav" aria-label="District menu"></nav><main id="menu-content" tabindex="0" aria-label="Menu content"></main></div>
          <div id="menu-notice-slot"></div><footer id="menu-footer" class="modal-footer" hidden></footer>
        </section>
      </div>
      <div class="hud-feed">
        <button id="contract-hud" class="contract-hud" data-menu="contracts" hidden aria-label="Open active contract"><span class="eyebrow">ACTIVE CONTRACT</span><strong id="contract-hud-target"></strong><span id="contract-hud-detail"></span><small>F4 → Contracts for details</small></button>
        <div id="notices" aria-live="polite"></div>
      </div>`;
    this.root.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>(
        'button[data-menu], button[data-action], button[data-job]',
      );
      if (!button || button.disabled) return;
      if (button.dataset.menu) {
        if (button.dataset.menu === 'studio' && button.dataset.room) this.studio.selectHouse(button.dataset.room);
        this.open(button.dataset.menu);
      }
      if (button.dataset.job) {
        this.selectedJob = button.dataset.job as JobId;
        this.renderMenu();
      }
      if (button.dataset.action)
        this.clickAction(button.dataset.action, button.dataset.target ?? '', button.dataset.value);
    });
    this.el('close-menu').addEventListener('click', () => this.close());
    this.el('overlay').addEventListener('keydown', (event) => {
      // Keep Studio keystrokes in the dialog, including when a button has focus.
      if (this.menu === 'studio' && event.key !== 'Escape') event.stopPropagation();
      if (event.key !== 'Tab') return;
      // Tab navigates the dialog; it must not trigger the in-game player-list shortcut.
      event.stopPropagation();
      const controls = this.menuControls();
      const index = controls.indexOf(document.activeElement as HTMLElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
      }
    });
    this.root.addEventListener('submit', (event) => {
      const form = event.target;
      if (form instanceof HTMLFormElement && form.dataset.contractRequest !== undefined) {
        if (!form.reportValidity()) return;
        const fields = new FormData(form);
        this.onAction(
          'contract-request',
          String(fields.get('hitman')),
          JSON.stringify({ target: fields.get('target'), price: Number(fields.get('price')) }),
        );
        return;
      }
      if (form instanceof HTMLFormElement && form.dataset.billboardCampaign) {
        event.preventDefault();
        if (!this.isAdmin || !form.reportValidity()) return;
        const data = new FormData(form);
        this.onAction('billboard-publish', form.dataset.billboardCampaign, JSON.stringify({
          brand: data.get('brand'), line: data.get('line'), theme: data.get('theme'), days: Number(data.get('days')),
        }));
        return;
      }
      if (!(form instanceof HTMLFormElement) || !form.dataset.account) return;
      event.preventDefault();
      if (this.accountBusy || !form.reportValidity()) return;
      const username = (form.elements.namedItem('username') as HTMLInputElement).value;
      const password = form.elements.namedItem('password') as HTMLInputElement;
      this.onAccount(form.dataset.account as 'login' | 'register', username, password.value);
      password.value = '';
    });
    this.el('join-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const name = this.input('player-name').value.trim();
      if (name.length < 2) return;
      this.onConnect(name, this.input('server-password').value);
    });
    this.input('chat-input').addEventListener('input', () => this.updateChatChannel());
    this.el('chat-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = this.input('chat-input');
      if (input.value.trim()) this.onChat(input.value.trim());
      input.value = '';
      this.closeChat();
    });
    this.el('menu-content').addEventListener('input', (event) => {
      const input = event.target as HTMLInputElement;
      const key = input.dataset.setting as keyof Settings | undefined;
      if (!key) return;
      if (key === 'quality') this.settings.quality = graphicsMode(input.value);
      else this.settings[key] = Number(input.value);
      browserStorage.set('settings', JSON.stringify(this.settings));
      this.onSettings();
      const out = input.parentElement?.querySelector('output');
      if (out)
        out.textContent =
          key === 'volume' || key === 'voiceVolume'
            ? `${Math.round(this.settings[key] * 100)}%`
            : String(this.settings[key]);
    });
    this.el('menu-content').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.target;
      if (form instanceof HTMLFormElement && form.dataset.tipjar) {
        if (!form.reportValidity()) return;
        const input = form.querySelector<HTMLInputElement>('input')!;
        this.onAction('tip', form.dataset.tipjar, Number(input.value));
        input.value = '';
        return;
      }
      if (!(form instanceof HTMLFormElement) || !form.dataset.residentAction) return;
      const target = this.state?.players.find((p) => p.id === form.dataset.target);
      if (!target || !this.player || this.player.deadUntil || this.player.arrestedUntil) {
        this.notice('This resident action is no longer available.', 'error');
        this.renderMenu();
        return;
      }
      if (!form.reportValidity()) return;
      const input = form.querySelector<HTMLInputElement>('input')!;
      const action = form.dataset.residentAction;
      this.onAction(action, target.id, action === 'give' ? Number(input.value) : input.value.trim());
    });
  }
  el(id: string): HTMLElement {
    return document.getElementById(id)!;
  }
  accountForm(action: 'login' | 'register', scope: string): string {
    const register = action === 'register';
    const id = `account-${scope}`;
    return `<form class="account-form" data-account="${action}">
      <label class="field-label" for="${id}-username">Username</label>
      <input id="${id}-username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false"
        minlength="${ACCOUNT_USERNAME_MIN}" maxlength="${ACCOUNT_USERNAME_MAX}" required placeholder="Your username"${register ? ` aria-describedby="${id}-username-help"` : ''}>
      ${register ? `<p id="${id}-username-help" class="account-help">${ACCOUNT_USERNAME_MIN}–${ACCOUNT_USERNAME_MAX} characters. Letters, numbers, spaces, dots, underscores and hyphens.</p>` : ''}
      <label class="field-label" for="${id}-password">Password</label>
      <input id="${id}-password" name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}"
        minlength="${ACCOUNT_PASSWORD_MIN}" maxlength="128" required placeholder="${register ? 'At least ' + ACCOUNT_PASSWORD_MIN + ' characters' : 'Your password'}">
      <button class="primary join-button" type="submit" ${this.accountBusy ? 'disabled' : ''}>${register ? 'Create account & enter' : 'Sign in'} <span aria-hidden="true">↗</span></button>
    </form>`;
  }
  entryMode(mode: 'login' | 'register' | 'guest'): void {
    this.el('join-form').hidden = mode !== 'guest';
    this.el('account-content').hidden = mode === 'guest';
    if (mode !== 'guest') this.el('account-content').innerHTML = this.accountForm(mode, 'entry');
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('.entry-tabs button'))
      button.setAttribute('aria-pressed', String(button.dataset.action === `entry-${mode}`));
  }
  setAccountBusy(busy: boolean): void {
    this.accountBusy = busy;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '.account-form button, .entry-tabs button',
    ))
      button.disabled = busy;
  }
  input(id: string): HTMLInputElement {
    return document.getElementById(id) as HTMLInputElement;
  }
  text(id: string, value: string): void {
    this.el(id).textContent = value;
  }
  status(text: string, busy = false): void {
    this.text('join-status', text);
    (this.el('join-button') as HTMLButtonElement).disabled = busy;
    this.setAccountBusy(busy);
  }
  connected(): void {
    this.playing = true;
    this.el('entry').hidden = true;
    this.el('hud').hidden = false;
    document.body.classList.add('playing');
    this.close(false);
  }
  setDroneAvailable(available: boolean): void {
    if (this.droneAvailable === available) return;
    this.droneAvailable = available;
    this.el('hud-drone-view').hidden = !available;
    this.el('map-drone-view').hidden = !available;
  }

  setAdmin(admin: boolean): void {
    this.isAdmin = admin;
    this.el('admin-hud').innerHTML = admin
      ? '<button type="button" data-menu="admin" aria-keyshortcuts="F3">Admin panel <span data-studio-review-count hidden></span> <kbd>F3</kbd></button>'
      : '';
  }
  clearSession(): void {
    this.setAdmin(false);
    this.setDroneAvailable(false);
    this.studio.reset();
    this.closeChat(false);
    this.input('chat-input').value = '';
    this.el('chat-lines').replaceChildren();
    this.el('notices').replaceChildren();
    this.el('menu-content').replaceChildren();
    this.contracts = [];
    this.billboardCampaigns = undefined;
    this.weaponInspection = undefined;
    this.contextTarget = undefined;
    this.aim = undefined;
    this.state = undefined;
    this.player = undefined;
    this.mapPose = undefined;
    this.username = undefined;
    this.lastMenuKey = '';
    this.el('contract-hud').hidden = true;
    this.text('contract-hud-target', '');
    this.text('contract-hud-detail', '');
  }
  disconnected(reason: string): void {
    this.playing = false;
    this.clearSession();
    this.el('entry').hidden = false;
    this.el('hud').hidden = true;
    document.body.classList.remove('playing');
    this.close(false);
    this.status(reason);
  }
  showTownDialog(message: Extract<GameEvent, { type: 'town-dialog' }>): void {
    this.townDialog = message;
    this.open('town-dialog');
  }

  setPhoneUnread(count: number): void {
    const badge = this.el('phone-unread');
    badge.hidden = count === 0;
    badge.textContent = count > 99 ? '99+' : String(count);
    this.el('phone-launcher').setAttribute('aria-label', count ? 'Open phone · ' + count + ' unread' : 'Open phone');
  }

  receiveBillboards(campaigns: BillboardCampaign[]): void {
    this.billboardCampaigns = campaigns;
    if (this.menu === 'billboards') this.renderMenu();
  }

  setMemeCoins(count: number): void {
    const wallet = this.el('meme-wallet');
    wallet.querySelector('b')!.textContent = String(count);
    wallet.setAttribute('aria-label', count + ' Meme Coins');
    wallet.title = count + ' Meme Coins';
  }

  setHouseRequests(requests: HouseRequestView[]): void {
    this.houseRequests = requests;
    if (this.menu) this.renderNavigation();
    if (this.menu === 'house' || this.menu === 'players') this.renderMenu();
  }

  showRoom(id: string): void {
    this.roomId = id;
    this.open('room');
  }

  showHouse(id: string): void {
    this.houseId = id;
    this.open('house');
  }

  open(menu: string, target?: AimTarget): void {
    if (menu === 'admin' && !this.isAdmin) return;
    if (this.menu === menu && !target && menu !== 'house' && menu !== 'room' && menu !== 'town-dialog') return;
    this.closeChat(false);
    const opening = !this.menu;
    const changingPage = this.menu !== menu;
    if (opening) {
      this.menuOpener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
      this.el('menu-notice-slot').append(this.el('notices'));
    }
    this.menu = menu;
    this.el('overlay').dataset.page = menu;
    if (menu === 'context') this.contextTarget = target ?? this.aim;
    this.el('overlay').hidden = false;
    this.onMenu();
    this.renderMenu();
    if (changingPage) this.el('menu-content').scrollTop = 0;
    for (const id of ['entry', 'hud', 'viewport', 'contract-hud']) this.el(id).inert = true;
    if (opening || !this.el('overlay').contains(document.activeElement))
      this.el('close-menu').focus({ preventScroll: true });
  }
  close(resume = true): void {
    const wasOpen = !!this.menu;
    this.menu = '';
    delete this.el('overlay').dataset.page;
    this.atlasView?.dispose();
    this.atlasView = undefined;
    this.houseId = this.houseSignature = this.roomId = undefined;
    this.townDialog = undefined;
    this.studioView = undefined;
    this.studio.clearProviderInputs();
    this.services.reset();
    this.el('overlay').hidden = true;
    if (wasOpen) this.root.querySelector('.hud-feed')!.append(this.el('notices'));
    for (const id of ['entry', 'hud', 'viewport', 'contract-hud']) this.el(id).inert = false;
    if (wasOpen && this.menuOpener?.isConnected && this.menuOpener.getClientRects().length)
      this.menuOpener.focus({ preventScroll: true });
    this.menuOpener = undefined;
    if (resume && this.playing) this.onResume();
  }
  private menuControls(): HTMLElement[] {
    return [
      ...this.el('overlay').querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, summary, [tabindex]',
      ),
    ].filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length > 0);
  }
  private restoreMenuFocus(focused?: HTMLElement, fallback?: HTMLElement | null): void {
    if (!focused || focused.isConnected) return;
    const replacement = this.menuControls().find((control) => {
      if (focused.id) return control.id === focused.id;
      const key = ['menu', 'action', 'job', 'setting'].find((key) => focused.dataset[key]);
      return !!key && control.dataset[key] === focused.dataset[key] &&
        control.dataset.room === focused.dataset.room && control.dataset.target === focused.dataset.target &&
        control.dataset.value === focused.dataset.value;
    });
    (replacement ?? fallback ?? this.el('close-menu')).focus({ preventScroll: true });
  }
  openChat(): void {
    if (!this.playing || this.menu) return;
    this.chatOpen = true;
    this.updateChatChannel();
    this.el('chat-form').hidden = false;
    this.el('chat').classList.add('active');
    this.onMenu();
    setTimeout(() => this.input('chat-input').focus(), 0);
  }
  updateChatChannel(): void {
    const directId = /^\/pm\s+(\S+)\s/i.exec(this.input('chat-input').value)?.[1];
    const directRecipient = this.state?.players.find((p) => p.id === directId);
    const command = this.input('chat-input').value.trim().split(/\s+/)[0].toLowerCase();
    const labels: Record<string, string> = {
      '/w': `WHISPER · ${CHAT_RANGES.whisper}m`,
      '/whisper': `WHISPER · ${CHAT_RANGES.whisper}m`,
      '/y': `YELL · ${CHAT_RANGES.yell}m`,
      '/yell': `YELL · ${CHAT_RANGES.yell}m`,
      '/pm': directRecipient ? `TO ${directRecipient.name} · LOGGED` : 'DIRECT MESSAGE · LOGGED',
      '/radio': 'TEXT RADIO · TUNED LISTENERS',
      '/broadcast': 'MAYOR BROADCAST · SERVER',
      '/ooc': 'OOC',
      '//': 'OOC',
      '/g': 'GROUP',
      '/ad': 'AD · $50',
      '/advert': 'AD · $50',
      '/me': `ACTION · ${CHAT_RANGES.local}m`,
    };
    const channel = command === '/pm' ? labels[command] : this.meetupGroup?.name ?? labels[command];
    this.text('chat-channel', channel ?? (command.startsWith('/') ? 'COMMAND' : `LOCAL · ${CHAT_RANGES.local}m`));
  }
  closeChat(resume = true): void {
    this.chatOpen = false;
    this.el('chat-form').hidden = true;
    this.el('chat').classList.remove('active');
    this.input('chat-input').blur();
    if (resume && this.playing && !this.menu) this.onResume();
  }
  notice(text: string, tone = 'info'): void {
    const item = document.createElement('div');
    item.className = `notice ${tone}`;
    item.textContent = text;
    this.el('notices').appendChild(item);
    while (this.el('notices').children.length > 5) this.el('notices').firstChild?.remove();
    setTimeout(() => item.remove(), 6000);
  }
  chat(event: Extract<GameEvent, { type: 'chat' }>): void {
    const line = document.createElement('div');
    line.className = `chat-line ${event.channel}`;
    const name = document.createElement('strong');
    name.textContent = `${event.channel === 'pm' ? `[PM → ${event.recipientName ?? '?'}] ` : event.channel === 'radio' ? `[RADIO ${event.radioChannel ?? '?'}] ` : event.channel === 'broadcast' ? '[MAYOR BROADCAST] ' : event.channel === 'whisper' ? '[WHISPER] ' : event.channel === 'yell' ? '[YELL] ' : event.channel === 'ooc' ? '[OOC] ' : event.channel === 'advert' ? '[AD] ' : event.channel === 'group' ? '[GROUP] ' : event.channel === 'me' ? '* ' : ''}${event.name}${event.channel === 'me' ? ' ' : ': '}`;
    if (event.color && /^#[a-fA-F0-9]{6}$/.test(event.color)) name.style.color = event.color;
    line.append(name, document.createTextNode(event.text));
    this.el('chat-lines').append(line);
    while (this.el('chat-lines').children.length > 60) this.el('chat-lines').firstChild?.remove();
    this.el('chat-lines').scrollTop = 100000;
    setTimeout(() => line.classList.add('old'), 18000);
  }
  update(state: Snapshot, p: Player, ping: number, roadHeading = p.vehicle?.heading): void {
    this.state = state;
    this.player = p;
    this.mapPose = playerMapPose(p, roadHeading);
    const assignment = this.contracts.find((c) => c.hitman === p.id && c.status === 'active');
    this.el('contract-hud').hidden = !assignment;
    if (assignment) {
      this.text('contract-hud-target', assignment.targetName);
      const seconds = Math.max(0, Math.ceil((assignment.expires - state.time) / 1000));
      this.text(
        'contract-hud-detail',
        `${money(assignment.price)} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} remaining`,
      );
    }

    const job = JOBS[p.job];
    this.text('district', districtAt(p.x, p.z, p.y));
    this.text('online', `${state.players.length} ONLINE`);
    this.text('ping', `${ping} ms`);
    this.text('hud-name', p.name);
    this.text('district-coins', districtDollars(p.money));
    this.text('hud-job', p.jobTitle ?? job.name);
    this.el('hud-job').title = job.name;
    this.el('job-marker').style.background = job.color;
    this.text('money', money(p.money));
    this.text('salary', `+${money(job.salary)}`);
    this.text('payday', `PAYDAY IN ${Math.max(0, Math.ceil((state.nextSalary - state.time) / 1000))}s`);
    for (const field of ['health', 'armor', 'hunger'] as const) {
      this.text(field, String(Math.ceil(p[field])));
      this.el(`${field}-bar`).style.width = `${p[field]}%`;
    }
    this.text('weapon-name', WEAPONS[p.weapon].name.toUpperCase());
    this.el('ammo').innerHTML = WEAPONS[p.weapon].magazine
      ? `${p.ammo[p.weapon] ?? 0}<span>/ ${p.reserve[p.weapon] ?? 0}</span>`
      : '';
    this.text(
      'weapon-tip',
      p.reloadUntil
        ? 'RELOADING…'
        : p.holding
          ? 'RMB freeze · Scroll distance · R rotate'
          : p.weapon === 'scanner'
            ? 'LMB inspect · RMB confiscate · R return'
            : p.weapon === 'keys'
              ? 'LMB use · RMB lock'
              : p.weapon === 'physgun'
                ? 'Hold LMB grab · RMB freeze'
                : p.weapon === 'medkit'
                  ? 'LMB heal others · RMB heal self'
                  : p.weapon === 'toolgun'
                    ? 'Choose a tool in Q · LMB apply'
                    : WEAPONS[p.weapon].magazine
                      ? 'LMB fire · R reload'
                      : 'LMB use',
    );
    this.el('lockdown').hidden = !state.lockdown;
    this.el('status-flags').innerHTML =
      `${p.wantedUntil > state.time ? `<span class="flag danger" title="${escape(p.wantedReason)}">WANTED · ${Math.ceil((p.wantedUntil - state.time) / 1000)}s</span>` : ''}${p.warrantUntil > state.time ? `<span class="flag danger">SEARCH WARRANT · ${Math.ceil((p.warrantUntil - state.time) / 1000)}s</span>` : ''}${p.arrestedUntil ? `<span class="flag">IN CUSTODY · ${Math.max(0, Math.ceil((p.arrestedUntil - state.time) / 1000))}s</span>` : ''}${p.license ? '<span class="flag">GUN LICENSE</span>' : ''}`;
    this.el('death').hidden = !p.deadUntil;
    if (p.deadUntil)
      this.el('death').innerHTML =
        `<div class="eyebrow">YOUR STORY CONTINUES</div><strong>You died.</strong><span>Returning to Union Square in ${Math.max(0, Math.ceil((p.deadUntil - state.time) / 1000))} seconds</span>`;
    const v = state.vote;
    this.el('vote-banner').hidden = !v;
    if (v)
      this.text(
        'vote-banner',
        `VOTE: ${v.kind === 'demote' ? 'Demote ' : ''}${v.candidateName} ${v.kind === 'demote' ? 'from' : 'for'} ${JOBS[v.job].name} · F4 to vote · ${Math.max(0, Math.ceil((v.end - state.time) / 1000))}s`,
      );
    for (const countdown of document.querySelectorAll('[data-vote-countdown]'))
      countdown.textContent = `${Math.max(0, Math.ceil(((v?.end ?? state.time) - state.time) / 1000))}s left`;
    const strip = p.weapons
      .map(
        (w, i) =>
          `<span class="${w === p.weapon ? 'selected' : ''}"><kbd>${i + 1}</kbd>${WEAPONS[w].short}</span>`,
      )
      .join('');
    if (this.el('weapon-strip').innerHTML !== strip) this.el('weapon-strip').innerHTML = strip;
    const residentMenu = this.menu === 'context' && this.contextTarget?.kind === 'player';
    const resident = residentMenu ? state.players.find((v) => v.id === this.contextTarget?.id) : undefined;
    const contextDoor = this.menu === 'context' && this.contextTarget?.kind === 'door'
      ? state.doors.find((v) => v.id === this.contextTarget?.id)
      : undefined;
    const giveNearby = resident && distance(eyes(p), eyes(resident)) <= GIVE_RANGE;
    this.root.querySelectorAll<HTMLElement>('[data-contract-end]').forEach((el) => {
      el.textContent = `${Math.max(0, Math.ceil((Number(el.dataset.contractEnd) - state.time) / 1000))}s`;
    });
    if (snapshotMenus.has(this.menu)) {
      const menuKey = JSON.stringify([
        p.job,
        p.jobTitle,
        p.money,
        p.weapon,
        p.pocket,
        p.evidence,
        p.weapons,
        giveNearby,
        resident && distance(eyes(p), eyes(resident)) <= 3,
        resident?.evidence?.length,
        contextDoor && houseDoorGuidance(p, p, contextDoor, state.time),
        state.players.map((v) =>
          this.menu === 'players' && state.districtClock
            ? [v.id, v.name, ...vibePresence(state, v)]
            : [v.id, v.name, v.job, v.jobTitle, v.deadUntil, v.arrestedUntil, v.wantedUntil,
               v.wantedReason, v.warrantUntil, v.license],
        ),
        state.vote,
        state.entities.length,
        state.doors,
        state.laws,
        state.lockdown,
      ]);
      if (
        this.lastMenuKey !== menuKey &&
        (residentMenu ||
          this.menu === 'contracts' ||
          !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? ''))
      ) {
        this.lastMenuKey = menuKey;
        // Keep resident details and permissions live without discarding a typed amount or reason.
        const focused = document.activeElement;
        const fields = residentMenu
          ? [...this.el('menu-content').querySelectorAll('input')].map((input) => ({
              id: input.id,
              value: input.value,
              start: input.selectionStart,
              end: input.selectionEnd,
            }))
          : [];
        this.renderMenu();
        for (const field of fields) {
          const input = document.getElementById(field.id) as HTMLInputElement | null;
          if (!input) continue;
          input.value = field.value;
          if (focused?.id === field.id && !input.disabled) {
            input.focus({ preventScroll: true });
            if (field.start !== null && field.end !== null) input.setSelectionRange(field.start, field.end);
          }
        }
      }
    }
    if (this.menu === 'house') {
      const door = state.doors.find((candidate) => candidate.id === this.houseId);
      if (door && this.houseSignature !== this.houseMenuSignature(door, canEnterHouse(p, door, state.time)))
        this.renderHouse();
    }
    if (this.menu === 'insights') this.updateInsights();
    this.drawMap();
  }
  target(target?: AimTarget): void {
    this.aim = target;
    this.el('target').hidden = !target || !!this.menu;
    if (!target) return;
    this.el('target').classList.toggle('exhibit-prompt', target.kind === 'exhibit' || target.kind === 'showcase-terminal');
    this.text('target-title', target.title);
    this.text('target-detail', target.detail);
    this.text('target-hint', target.hint);
  }
  updateVoice(voice: VoiceStatus): void {
    this.voice = voice;
    const key = `${this.playing}:${voice.connected}:${voice.microphone}:${voice.talking}:${voice.deafened}:${voice.speakers.map((p) => p.id + p.name).join(',')}:${[...voice.muted].join(',')}`;
    const meter = document.getElementById('voice-level');
    if (meter) meter.style.transform = `scaleX(${voice.level})`;
    if (key === this.lastVoiceKey) return;
    this.lastVoiceKey = key;
    this.refreshVoiceControls();
  }
  private refreshVoiceControls(): void {
    const v = this.voice;
    const hint = !v.connected
      ? 'Voice connecting…'
      : v.deafened
        ? 'Voice muted'
        : v.talking
          ? 'Talking to nearby players'
          : v.microphone === 'ready'
            ? 'Hold V to talk'
            : v.microphone === 'requesting'
              ? 'Allow microphone in browser'
              : v.microphone === 'unsupported'
                ? 'Voice needs HTTPS'
                : 'Enable microphone';
    const label = !this.playing
      ? 'Join to enable microphone'
      : v.microphone === 'ready'
        ? 'Turn microphone off'
        : v.microphone === 'requesting'
          ? 'Cancel microphone request'
          : v.microphone === 'blocked'
            ? 'Retry microphone'
            : 'Enable microphone';
    if (document.getElementById('voice-hint')) this.text('voice-hint', hint);
    document.getElementById('voice-hud')?.classList.toggle('transmitting', v.talking);
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action="voice-mic"]')) {
      if (button.id === 'voice-hud-mic') button.setAttribute('aria-label', label);
      else button.textContent = label;
      button.disabled = !this.playing || !v.connected || v.microphone === 'unsupported';
      button.setAttribute('aria-pressed', String(v.microphone === 'ready'));
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action="voice-deafen"]')) {
      button.textContent = v.deafened ? 'Unmute all voice' : 'Mute all voice';
      button.disabled = !this.playing;
      button.setAttribute('aria-pressed', String(v.deafened));
    }
    const speakers = document.getElementById('voice-speakers');
    if (speakers) {
      speakers.hidden = !v.speakers.length;
      speakers.innerHTML =
        v.speakers
          .slice(0, 4)
          .map(
            (p) =>
              `<button data-action="voice-mute" data-target="${p.id}" aria-label="Mute ${escape(p.name)}"><span class="voice-wave">ııı</span>${escape(p.name)}<small>MUTE</small></button>`,
          )
          .join('') +
        (v.speakers.length > 4
          ? `<small>+${v.speakers.length - 4} nearby speakers · Tab for players</small>`
          : '');
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '#menu-content [data-action="voice-mute"]',
    )) {
      const id = button.dataset.target!;
      const name = this.state?.players.find((p) => p.id === id)?.name ?? 'resident';
      button.textContent = v.muted.has(id) ? 'Unmute' : 'Mute';
      button.setAttribute('aria-label', `${v.muted.has(id) ? 'Unmute' : 'Mute'} ${name}`);
      button.setAttribute('aria-pressed', String(v.muted.has(id)));
    }
    for (const indicator of this.root.querySelectorAll<HTMLElement>('[data-voice-speaker]')) {
      const id = indicator.dataset.voiceSpeaker!;
      const talking = id === this.player?.id ? v.talking : v.speakers.some((p) => p.id === id);
      indicator.textContent = v.muted.has(id) ? 'Voice muted' : talking ? 'Speaking nearby' : '';
    }
  }
  private voiceControls(): string {
    return `<section class="voice-settings"><h3>Proximity voice</h3><p>Enable your microphone, return to the streets, then <kbd>hold V</kbd> to talk. Players within 28 metres can hear you. Release V to stop. Sound follows their position and fades with distance.</p><div class="voice-actions"><button data-action="voice-mic">Enable microphone</button><button data-action="voice-deafen">Mute all voice</button></div><p class="muted">Your mic starts off. Menus, chat, losing focus and respawning stop transmission. Mute individual players in Tab. Headphones help prevent echo.</p></section>`;
  }
  private renderNavigation(): void {
    const nav = this.el('menu-nav');
    nav.hidden = ['map', 'house', 'room', 'fov', 'media', 'island', 'town-dialog', 'billboards'].includes(this.menu);
    if (nav.hidden) return;
    const controlsOnly = this.menu === 'settings' || this.menu === 'help';
    const districtNavigation = this.playing && !controlsOnly;
    const mode = districtNavigation ? (this.isAdmin ? 'admin' : 'playing') : 'controls';
    if (nav.dataset.mode !== mode) {
      const groups: [string, string][][] = districtNavigation
        ? [
            [['map', 'Map'], ['players', 'People'], ['insights', 'Insights']],
            [['studio', 'Room Studio'], ['market', 'Market'], ['bank', 'Bank']],
            [['account', 'Account'], ...(this.isAdmin ? [['admin', 'Admin panel'] as [string, string]] : [])],
            [['help', 'Controls'], ['settings', 'Settings']],
          ]
        : [[['help', 'Controls'], ['settings', 'Settings']]];
      nav.dataset.mode = mode;
      nav.innerHTML = groups.map((pages) => '<div class="menu-nav-group">' +
        pages.map(([page, label]) => '<button type="button" data-menu="' + page + '">' + label +
          '</button>').join('') + '</div>').join('');
    }
    for (const button of nav.querySelectorAll<HTMLButtonElement>('button[data-menu]')) {
      if (button.dataset.menu === this.menu) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
      if (button.dataset.menu === 'players') {
        const pending = this.houseRequests.length;
        const label = pending ? 'People (' + pending + ')' : 'People';
        if (button.textContent !== label) button.textContent = label;
      }
    }
  }

  renderMenu(): void {
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const hadFocus = !!focused && this.el('overlay').contains(focused);
    this.renderNavigation();
    this.el('menu-footer').hidden = this.menu !== 'map';
    this.text('modal-title', this.playing ? 'District menu' : 'Vibe Tribe');
    if (this.menu === 'map') {
      this.renderDistrictMap();
      return;
    }
    this.atlasView?.dispose();
    this.atlasView = undefined;
    if (this.menu === 'house') {
      this.renderHouse();
      return;
    }
    if (this.menu === 'room') {
      this.renderRoom();
      return;
    }
    // Private contract events and public snapshots can both replace an unfinished offer.
    const contractDraft =
      this.menu === 'contracts'
        ? [
            ...this.el('menu-content').querySelectorAll<HTMLInputElement | HTMLSelectElement>(
              '[data-contract-request] input, [data-contract-request] select',
            ),
          ].map((field) => ({ id: field.id, value: field.value }))
        : [];
    const p = this.player,
      s = this.state;
    let html = '';
    if (this.menu === 'contracts' && p && s) {
      const options = (players: Player[]) =>
        players
          .map((v) => `<option value="${v.id}">${escape(v.name)} · ${JOBS[v.job].name}</option>`)
          .join('');
      const hitmen = s.players.filter(
        (v) => v.id !== p.id && v.job === 'hitman' && !v.deadUntil && !v.arrestedUntil,
      );
      html = `<div class="section-heading"><span class="eyebrow">UNDERWORLD WORK</span><h2>Contracts.</h2><p>Fund an offer while standing within 3 metres of a hitman with a clear view. Offers expire after 30 seconds; accepted contracts last ten minutes. City laws still apply.</p></div><h3>Your offers and assignments</h3>${this.contracts.length ? this.contracts.map((c) => `<article class="catalog-card pocket-card"><h3>${escape(c.targetName)}</h3><p>Customer: ${escape(c.customerName)}<br>Hitman: ${escape(c.hitmanName)}</p><p>${money(c.price)} reserved · ${c.status === 'offered' ? 'Awaiting acceptance' : c.status === 'active' ? 'Active assignment' : c.status === 'refund' ? 'Refund waiting for wallet space' : 'Payout waiting for wallet space'}${['offered', 'active'].includes(c.status) ? ` · <span data-contract-end="${c.expires}">${Math.max(0, Math.ceil((c.expires - s.time) / 1000))}s</span>` : ''}</p><div class="context-actions">${c.hitman === p.id && c.status === 'offered' ? `<button data-action="contract-accept" data-target="${c.id}">Accept contract</button>` : ''}${['offered', 'active'].includes(c.status) ? `<button data-action="contract-cancel" data-target="${c.id}">Cancel and refund</button>` : ''}</div></article>`).join('') : '<p>No offers or assignments. Completed payments leave this list.</p>'}<section class="evidence-section"><h3>Request a contract</h3><p>Payment is reserved immediately. Cancellation, expiry or participant departure refunds the customer. Only the assigned hitman’s kill earns payment. Customer requests have a five-minute cooldown.</p>${hitmen.length ? `<form data-contract-request><label class="field-label" for="contract-hitman">HITMAN</label><select id="contract-hitman" name="hitman" required><option value="" disabled selected>Choose a hitman</option>${options(hitmen)}</select><label class="field-label" for="contract-target">TARGET</label><select id="contract-target" name="target" required><option value="" disabled selected>Choose a resident</option>${options(s.players.filter((v) => v.id !== p.id && !v.deadUntil && !v.arrestedUntil))}</select><label class="field-label" for="contract-price">PAYMENT IN DOLLARS</label><input id="contract-price" name="price" type="number" min="250" max="${Math.min(50000, p.money)}" value="${Math.min(500, p.money)}" step="1" required><p class="muted">The customer, hitman and target must be different residents.</p><button id="contract-submit" type="submit" ${p.deadUntil || p.arrestedUntil || p.money < 250 ? 'disabled' : ''}>Fund offer</button></form>` : '<p>No available hitmen. A resident can choose Hitman in Jobs.</p>'}</section>`;
    }
    if (this.menu === 'pause')
      html = `<section class="pause-panel"><h2>Explore Vibe Tribe</h2><div class="pause-actions"><button class="primary" data-action="resume">Enter district <span aria-hidden="true">↗</span></button></div><p class="muted">Invite friends with this server address <code>${escape(location.origin)}</code></p></section>`;
    if (this.menu === 'jobs' && p && s) {
      const job = JOBS[this.selectedJob],
        count = s.players.filter((v) => v.job === this.selectedJob).length;
      const full = job.max > 0 && count >= job.max,
        current = p.job === this.selectedJob;
      html = `<div class="section-heading"><span class="eyebrow">MAKE A LIVING</span><h2>Find your place.</h2><p>A uniform opens doors. What you do with it is up to you.</p></div>${this.voteHtml()}<div class="jobs-layout"><div class="job-list">${Object.entries(
        JOBS,
      )
        .map(
          ([id, j]) =>
            `<button class="job-row ${id === this.selectedJob ? 'selected' : ''}" data-job="${id}"><span class="job-swatch" style="--job:${j.color}">${j.name
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(
                0,
                2,
              )}</span><span><b>${j.name}</b><small>${j.category}</small></span><em>${s.players.filter((v) => v.job === id).length}/${j.max || '∞'}</em></button>`,
        )
        .join(
          '',
        )}</div><div class="job-detail" style="--job:${job.color}"><div class="job-insignia">${job.name
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(
          0,
          2,
        )}</div><span class="eyebrow">${job.category}</span><h3>${job.name}</h3><p>${job.description}</p><div class="job-facts"><div><span>SALARY</span><b>${money(job.salary)}<small> / payday</small></b></div><div><span>POSITIONS</span><b>${count} / ${job.max || 'Unlimited'}</b></div></div><div class="loadout"><span class="field-label">ISSUED EQUIPMENT</span><p>${job.loadout.length ? job.loadout.map((w) => WEAPONS[w].name).join(' · ') : 'Keys · Physics Gun · Tool Gun'}</p></div><button class="primary" data-action="job" data-target="${this.selectedJob}" ${current || full ? 'disabled' : ''}>${current ? 'Your current job' : full ? 'All positions filled' : job.vote && s.players.length > 1 ? 'Start a public vote ↗' : 'Take this job ↗'}</button>${job.vote ? '<small class="muted">Public vote when other players are online.</small>' : ''}</div></div>`;
    }
    if (this.menu === 'jobs' && p)
      html += `<section class="job-title-editor"><h3>Your roleplay title</h3><p class="muted">Name your business or specialty. Your actual role remains ${JOBS[p.job].name}, with the same salary and permissions. Changing jobs resets the title.</p><div class="command-field"><input id="job-title" maxlength="32" value="${escape(p.jobTitle ?? '')}" placeholder="${escape(JOBS[p.job].name)}" aria-label="Roleplay job title"><button data-action="job-title" ${p.deadUntil || p.arrestedUntil ? 'disabled' : ''}>Save title</button><button data-action="job-title-reset" ${p.deadUntil || p.arrestedUntil ? 'disabled' : ''}>Reset</button></div></section>`;
    if (this.menu === 'pocket' && p) {
      const items = p.pocket ?? [];
      html = `<div class="section-heading"><span class="eyebrow">CARRIED OBJECTS</span><h2>Your pocket.</h2><p>Aim at an object and press C to store it. Your props still count toward the build limit. Businesses stay in the world.</p><b class="balance">${items.length} / ${POCKET_CAPACITY} objects</b></div><p class="muted pocket-note">Contents survive job changes, death and reconnects. Storage and placement are unavailable while dead or in custody.</p><div class="catalog-grid">${items
        .map((e) => {
          const name =
            e.kind === 'weapon' && e.item
              ? WEAPONS[e.item].name
              : (PROPS.find((v) => v.id === e.kind)?.name ?? (e.kind === 'money' ? 'Cash bundle' : 'Food'));
          const detail =
            e.kind === 'weapon'
              ? `${e.loadedAmmo} loaded · ${e.reserveAmmo} reserve`
              : e.kind === 'money'
                ? money(e.cash)
                : `${Math.ceil(e.health)} health`;
          return `<article class="catalog-card pocket-card"><h3>${escape(name)}</h3><p>${detail}</p><button data-action="pocket-drop" data-target="${e.id}" ${p.deadUntil || p.arrestedUntil ? 'disabled' : ''}>Place in front of me</button></article>`;
        })
        .join(
          '',
        )}</div>${items.length ? '' : '<p>Your pocket is empty. Store loose firearms, cash, food or your own unfrozen building props.</p>'}`;
    }
    if (this.menu === 'pocket' && p) {
      const evidence = p.evidence ?? [];
      html += `<section class="evidence-section"><div class="section-heading"><span class="eyebrow">POLICE PROPERTY STORAGE</span><h2>Your evidence.</h2><p>${evidence.length ? 'These firearms belong to you and are held by police. Ask a Police officer or Chief nearby to return them after you leave custody.' : 'No firearms are held in evidence.'}</p>${evidence.length ? `<b>${evidence.length} firearms held · ${POCKET_CAPACITY - (p.pocket?.length ?? 0)} free pocket slots</b>` : ''}</div>${evidence.length ? `<p class="muted">Returns go into your pocket with the ammunition shown below. Make space by placing pocket objects. Anything that does not fit stays in evidence. Held items survive reconnects and job changes.</p><div class="catalog-grid">${evidence.map((item, index) => `<article class="catalog-card pocket-card"><span class="eyebrow">HELD ITEM ${index + 1}</span><h3>${escape(item.item ? WEAPONS[item.item].name : 'Firearm')}</h3><p>${item.loadedAmmo ?? 0} loaded · ${item.reserveAmmo ?? 0} reserve</p><small>Police return required</small></article>`).join('')}</div>` : ''}</section>`;
    }
    if (this.menu === 'shop' && p && s)
      html = `<div class="section-heading"><span class="eyebrow">DISTRICT CATALOG</span><h2>Set up shop.</h2><p>Purchased entities appear in front of you. Leave some clear space.</p><b class="balance">${money(p.money)} available</b></div>${WEAPONS[p.weapon].damage ? `<div class="command-field"><span>${WEAPONS[p.weapon].name} · ${p.ammo[p.weapon] ?? 0} loaded / ${p.reserve[p.weapon] ?? 0} reserve</span><button data-action="drop-weapon" ${JOBS[p.job].loadout.includes(p.weapon) ? 'disabled' : ''}>${JOBS[p.job].loadout.includes(p.weapon) ? 'Job-issued equipment' : 'Drop firearm'}</button></div><p class="muted">Dropped firearms keep their ammunition. Anyone nearby can pick them up.</p>` : ''}<div class="catalog-grid">${SHOP.map(
        (item) => {
          const allowed =
            (!item.jobs || item.jobs.includes(p.job)) &&
            !(item.id === 'printer' && GOVERNMENT.includes(p.job));
          const count = s.entities.filter((e) => e.owner === p.id && e.kind === item.kind).length;
          const atLimit = !!item.limit && count >= item.limit;
          return `<article class="catalog-card"><div class="item-sketch ${item.kind ?? item.id}"><span>${{ tipjar: '◉', printer: '▤', microwave: '▣', shipment: '▰', ammo: '▥', armor: '◇', meal: '◒' }[item.kind ?? item.id] ?? '▣'}</span><small>${item.jobs ? item.jobs.map((j) => JOBS[j].name).join(' / ') : item.id === 'printer' ? 'ILLEGAL ENTITY' : 'SUPPLIES'}</small></div><h3>${item.name}</h3><p>${item.description}</p><button data-action="buy" data-target="${item.id}" ${!allowed || atLimit || p.money < item.price ? 'disabled' : ''}><span>${!allowed ? 'Job restricted' : atLimit ? 'Limit reached' : 'Purchase'}</span><b>${money(item.price)}</b></button></article>`;
        },
      ).join('')}</div>`;
    if (this.menu === 'build' && p && s)
      html = `<div class="section-heading"><span class="eyebrow">SANDBOX</span><h2>Make yourself at home.</h2><p>Spawn a prop. Equip your Physics Gun to move it. Right click to freeze.</p><b class="balance">${s.entities.filter((e) => e.owner === p.id && PROPS.some((pr) => pr.id === e.kind)).length + (p.pocket ?? []).filter((e) => PROPS.some((pr) => pr.id === e.kind)).length} / ${MAX_PROPS} props (including pocket)</b></div><div class="prop-grid">${PROPS.map((prop, i) => `<button class="prop-card" data-action="spawn" data-target="${prop.id}"><div class="prop-icon prop-${prop.id}"><span>${['▧', '◉', '▤', '▥', '▰', '⊓', '▥'][i]}</span></div><b>${prop.name}</b><small>FREE · PHYSICS PROP</small></button>`).join('')}</div><div class="tools-heading"><h3>Tool Gun</h3><span>Choose a mode, then left click your prop.</span></div><div class="tool-buttons">${['freeze', 'remove', 'paint', 'fading'].map((tool) => `<button data-action="tool" data-target="${tool}">${{ freeze: '❄ Freeze / unfreeze', remove: '× Remove', paint: '◐ Paint', fading: '◇ Fading door' }[tool]}</button>`).join('')}</div><p class="muted">F opens your fading doors for 6 seconds. Z undoes the last prop. While holding: scroll adjusts distance; R rotates.</p><button class="subtle" data-action="cleanup">Remove all my building props</button>`;
    if (this.menu === 'laws' && s && p)
      html = `<div class="section-heading"><span class="eyebrow">MUNICIPAL NOTICEBOARD</span><h2>The law of the district.</h2><p>Mayor: ${escape(s.players.find((v) => v.job === 'mayor')?.name ?? 'Office vacant')}</p></div><div class="laws-list">${s.laws.map((law, i) => `<div><span>${String(i + 1).padStart(2, '0')}</span><p>${escape(law)}</p></div>`).join('')}</div><p class="muted">${s.lockdown ? 'A citywide lockdown is in effect.' : 'The district is open. No lockdown is in effect.'}</p>${p.job === 'mayor' ? '<div class="command-field"><input id="new-law" maxlength="120" placeholder="Write a new city law" aria-label="New city law"><button data-action="add-law">Add law</button></div><div class="tool-buttons"><button data-action="lockdown">Toggle lockdown</button><button data-action="reset-laws">Restore default laws</button></div>' : ''}${this.voteHtml()}`;
    if (this.menu === 'players' && s) html = peopleHtml(s, p?.id, this.serverName, escape);
    if (this.menu === 'players') {
      html += '<section class="resident-tools"><div><h3>House access requests</h3>' +
        this.renderRequests(this.houseRequests) +
        '</div><div><h3>Emotes</h3><div class="house-actions">' +
        '<button data-action="emote" data-target="wave">Wave</button>' +
        '<button data-action="emote" data-target="cheer">Cheer</button>' +
        '<button data-action="emote" data-target="salute">Salute</button></div></div></section>';
    }
    if (this.menu === 'context') html = this.contextHtml();
    if (this.menu === 'admin' && this.isAdmin)
      html =
        '<div class="section-heading"><h2>Admin panel</h2></div>' +
        '<section class="studio-box"><h3>Day &amp; night</h3><p>Daylight lasts 20 minutes. The sun sets gradually.</p>' +
        '<div class="house-actions"><button data-action="district-clock" data-target="day">Start sunrise</button>' +
        '<button data-action="district-clock" data-target="night">Start sunset</button></div></section>' +
        '<div class="house-actions"><button data-menu="studio">Room reviews</button><button data-menu="bank">Bank grants</button><button data-menu="billboards">Ad placements</button></div>';
    if (this.menu === 'town-dialog' && this.townDialog)
      html =
        '<div class="section-heading"><p class="eyebrow">' +
        escape(this.townDialog.role) +
        '</p><h2>' +
        escape(this.townDialog.name) +
        '</h2></div><p>' +
        escape(this.townDialog.text) +
        '</p>' +
        (this.townDialog.reward
          ? '<p class="house-badge">+' + districtDollars(this.townDialog.reward) + '</p>'
          : '') +
        (this.townDialog.memeReward
          ? '<p class="meme-wallet meme-wallet--reward"><img src="/meme-coin.png" alt="" width="28" height="28"><b>+' + this.townDialog.memeReward + ' Meme Coins</b></p>'
          : '') +
        (this.townDialog.name === 'Mayor Sable' ? this.services.mayor() : '') +
        '<div class="house-actions"><button class="primary" data-action="resume">Continue</button></div>';
    if (this.menu === 'billboards') {
      this.text('modal-title', 'Outdoor media');
      html = billboardDirectory(this.billboardCampaigns, this.isAdmin, escape, s?.time ?? Date.now());
    }
    if (this.menu === 'insights') html = insightsFrame;
    if (this.menu === 'studio' || this.menu === 'market')
      html = (this.menu === 'market' ? '<div class="studio-workspace" data-economy-market></div>' : '') +
        '<div class="studio-workspace" data-studio-page="' + this.menu + '"></div>';
    if (this.menu === 'bank') html = '<div class="studio-workspace" data-economy-bank></div>';
    if (this.menu === 'media') html = this.media.render();
    if (this.menu === 'island') html = this.venues.site === ARENA.id ? this.renderTournament() : this.venues.render(
      Boolean(p?.admin), p?.id,
      this.services.view?.products.find((product) => product.id === this.venues.site),
    );
    if (this.menu === 'fov') html = `<section class="studio-box"><h2>Field of view</h2><div class="settings-list">
      <label>First person<output>${this.settings.fov}</output><input aria-label="First-person field of view" data-setting="fov" type="range" min="65" max="105" step="1" value="${this.settings.fov}"></label>
      <label>Third person<output>${this.settings.thirdFov}</output><input aria-label="Third-person field of view" data-setting="thirdFov" type="range" min="50" max="105" step="1" value="${this.settings.thirdFov}"></label></div><p>Press B to switch camera.</p></section>`;
    if (this.menu === 'account')
      html = this.username
        ? `<div class="section-heading"><span class="eyebrow">YOUR ACCOUNT</span><h2>${escape(this.username)}</h2><p>Your inventory, props and property belong to this account. Sign in with this username and password on another browser to continue.</p></div><button data-action="account-signout">Sign out</button>`
        : `<div class="section-heading"><span class="eyebrow">SAVE YOUR RESIDENT</span><h2>Make yourself at home.</h2><p>Create an account to keep this guest’s inventory, props and property across browsers.</p></div>${this.accountForm('register', 'menu')}<button class="subtle" data-action="account-signout">Return to sign in</button>`;
    if (this.menu === 'help')
      html = guideHtml() + '<button type="button" class="primary" data-action="field-book">Open resident handbook</button>';
    if (this.menu === 'settings')
      html = `<div class="section-heading"><span class="eyebrow">MAKE IT YOURS</span><h2>Settings.</h2><p>Saved on this browser.</p></div><div class="settings-list"><label>Sound volume<output>${Math.round(this.settings.volume * 100)}%</output><input aria-label="Sound volume" data-setting="volume" type="range" min="0" max="1" step="0.05" value="${this.settings.volume}"></label><label>Voice volume<output>${Math.round(this.settings.voiceVolume * 100)}%</output><input aria-label="Voice volume" data-setting="voiceVolume" type="range" min="0" max="1" step="0.05" value="${this.settings.voiceVolume}"></label><label>Mouse sensitivity<output>${this.settings.sensitivity}</output><input aria-label="Mouse sensitivity" data-setting="sensitivity" type="range" min="0.2" max="2.5" step="0.1" value="${this.settings.sensitivity}"></label><label>Field of view<output>${this.settings.fov}</output><input aria-label="Field of view" data-setting="fov" type="range" min="65" max="105" step="1" value="${this.settings.fov}"></label><label>Third-person field of view<output>${this.settings.thirdFov}</output><input aria-label="Third-person field of view" data-setting="thirdFov" type="range" min="50" max="105" step="1" value="${this.settings.thirdFov}"></label><label>Graphics quality<select aria-label="Graphics quality" data-setting="quality">${Object.entries(graphicsModes).map(([value, label]) => `<option value="${value}" ${this.settings.quality === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div><p id="scene-resolution" class="muted">${this.sceneResolution}</p><p class="muted">Adaptive adjusts the 3D scene to keep movement smooth. The interface stays at your display resolution.</p>${this.voiceControls()}`;
    const content = this.el('menu-content');
    // Keep the live Studio mount when menu metadata or account state changes.
    if (this.menu !== 'studio' || !content.querySelector(':scope > [data-studio-page="studio"]'))
      content.innerHTML = html;
    this.studio.render();
    this.services.render();
    if (this.menu === 'media') this.media.updateTitle();
    if (this.menu === 'island') this.venues.bindPen();
    if (this.menu === 'insights') this.updateInsights();
    for (const draft of contractDraft) {
      const field = document.getElementById(draft.id);
      if (field instanceof HTMLSelectElement)
        field.value = [...field.options].some((option) => option.value === draft.value) ? draft.value : '';
      else if (field instanceof HTMLInputElement) field.value = draft.value;
    }
    this.refreshVoiceControls();
    // Live snapshots replace menu nodes. Keep keyboard users on the same surviving action.
    if (hadFocus) this.restoreMenuFocus(focused);
  }
  voteHtml(): string {
    const v = this.state?.vote;
    if (!v) return '';
    const playerId = this.player?.id ?? '';
    const voted = v.voted.includes(playerId);
    const eligible = v.eligible.includes(playerId);
    const required = Math.floor(v.eligible.length / 2) + 1;
    return `<div class="vote-card ${v.kind === 'demote' ? 'demotion-vote' : ''}"><div><span class="eyebrow">${v.kind === 'demote' ? 'PUBLIC DEMOTION' : 'JOB ELECTION'}</span><b>${v.kind === 'demote' ? 'Remove ' : ''}${escape(v.candidateName)} ${v.kind === 'demote' ? 'from' : 'as'} ${JOBS[v.job].name}?</b>${v.reason ? `<p class="vote-reason">${escape(v.reason)}</p>` : ''}<span>${v.yes} yes · ${v.no} no · ${required} yes votes required · <span data-vote-countdown>${Math.max(0, Math.ceil((v.end - this.state!.time) / 1000))}s left</span></span><div class="vote-meter" role="meter" aria-label="Yes votes" aria-valuemin="0" aria-valuemax="${required}" aria-valuenow="${Math.min(v.yes, required)}"><i style="width:${Math.min(100, (v.yes / required) * 100)}%"></i></div>${v.kind === 'demote' ? '<span>Passed: return to Citizen; former role blocked for five minutes.</span>' : ''}</div>${!eligible ? '<span class="muted">JOINED AFTER VOTE STARTED</span>' : voted ? '<span class="muted">VOTE RECORDED</span>' : '<button data-action="vote" data-value="yes">Yes</button><button data-action="vote" data-value="no">No</button>'}</div>`;
  }

  contextHtml(): string {
    const target = this.contextTarget;
    if (target?.kind === 'player') return this.residentHtml(target.id);
    const { state, player } = this;
    const door = state?.doors.find((item) => item.id === target?.id);
    if (!door || !player || !state) return '<p>Look at a door or person to see available actions.</p>';
    const heading = '<div class="section-heading"><h2>' + escape(door.name) + '</h2></div>';
    const guidance = houseDoorGuidance(player, player, door, state.time);
    if (guidance) return heading + '<p>' + escape(guidance) + '</p>';
    const canLock = door.owner === player.id || door.coowners.includes(player.id);
    return (
      heading + '<div class="context-actions">' +
      '<button data-action="interact" data-target="' +
      escape(door.id) +
      '">' +
      (door.open ? 'Close door' : 'Open door') +
      '</button>' +
      (canLock
        ? '<button data-action="door-lock" data-target="' +
          escape(door.id) +
          '">' +
          (door.locked ? 'Unlock door' : 'Lock door') +
          '</button>'
        : '') +
      '</div>'
    );
  }

  showWeaponInspection(report: Extract<GameEvent, { type: 'weapon-inspection' }>): void {
    this.weaponInspection = report;
    this.open('context', { kind: 'player', id: report.target, title: report.name, detail: '', hint: '' });
    this.renderMenu();
  }
  residentHtml(id: string): string {
    const target = this.state?.players.find((player) => player.id === id);
    if (!target) return '<p>This person has left the district.</p>';
    const targetId = escape(id);
    return (
      '<div class="section-heading"><h2>' +
      escape(target.name) +
      '</h2></div><div class="context-actions">' +
      (id !== this.player?.id
        ? '<button data-action="direct-message" data-target="' + targetId + '">Message</button>'
        : '') +
      '<button class="voice-mute" data-action="voice-mute" data-target="' +
      targetId +
      '">Mute</button>' +
      '</div>'
    );
  }

  locatePlace(id: string): void {
    this.open('map');
    this.atlasView?.locate(id);
  }

  clickAction(action: string, target: string, value?: string): void {
    if (action === 'billboard-map') {
      this.locatePlace(target);
      return;
    }
    if (action === 'field-book') {
      this.onFieldBook();
      return;
    }
    if (action === 'drone-view') {
      this.onDroneView();
      return;
    }
    if (action === 'phone-open') {
      this.onPhone();
      return;
    }
    if (action === 'emote') {
      this.onAction('emote', target);
      this.close();
      return;
    }
    if (action === 'entry-login' || action === 'entry-register' || action === 'entry-guest') {
      this.entryMode(action.slice(6) as 'login' | 'register' | 'guest');
      return;
    }
    if (action === 'account-signout') {
      this.onSignOut();
      return;
    }
    if (action === 'job-title' || action === 'job-title-reset') {
      this.onAction(
        'job-title',
        undefined,
        action === 'job-title-reset' ? '' : this.input('job-title').value,
      );
      return;
    }
    if (action === 'direct-message') {
      const resident = this.state?.players.find((p) => p.id === target);
      if (!resident || resident.id === this.player?.id) {
        this.notice('This resident is no longer available.', 'error');
        return;
      }
      this.close(false);
      const draft = this.input('chat-input');
      if (draft.value.trim()) {
        this.openChat();
        this.notice('Your existing draft is still here. Send or clear it before choosing another recipient.');
        return;
      }
      draft.value = `/pm ${resident.id} `;
      this.openChat();
      return;
    }
    if (action === 'resident') {
      const resident = this.state?.players.find((p) => p.id === target);
      if (resident)
        this.open('context', { kind: 'player', id: target, title: resident.name, detail: '', hint: '' });
      return;
    }
    if (action === 'resume') {
      this.close();
      return;
    }
    if (action === 'voice-mic') {
      this.onVoice('mic');
      return;
    }
    if (action === 'voice-deafen') {
      this.onVoice('deafen');
      return;
    }
    if (action === 'voice-mute') {
      this.onVoice('mute', target);
      return;
    }
    if (action === 'vote') this.onAction('vote', undefined, value === 'yes');
    else if (action === 'demotion') this.onAction('demote', target, this.input('demotion-reason').value);
    else if (action === 'house-accept' || action === 'house-decline') this.onAction(action, target, value);
    else if (action === 'title') this.onAction('door-title', target, this.input('door-title').value);
    else if (action === 'coowner') this.onAction('door-coowner', target, value);
    else if (action === 'price') this.onAction('price', target, Number(this.input('entity-price').value));
    else if (action === 'add-law') {
      this.onChat(`/addlaw ${this.input('new-law').value}`);
      this.input('new-law').value = '';
    } else if (action === 'lockdown') this.onChat(this.state?.lockdown ? '/unlockdown' : '/lockdown');
    else if (action === 'reset-laws') this.onChat('/resetlaws');
    else {
      this.onAction(action, target);
      if (
        ['spawn', 'buy', 'job', 'tool', 'interact', 'drop-weapon', 'pocket-store', 'pocket-drop'].includes(
          action,
        )
      )
        this.close();
    }
  }
  setStudioView(studio: StudioView): void {
    const previous = this.studioView;
    this.studioView = studio;
    const pending = this.el('admin-hud').querySelector<HTMLElement>('[data-studio-review-count]');
    if (pending) {
      pending.hidden = studio.review.length === 0;
      pending.textContent = String(studio.review.length);
      pending.setAttribute('aria-label', studio.review.length + ' room drafts awaiting review');
    }
    this.updateInsights();
    if (this.menu === 'room' &&
      previous?.rooms.find((room) => room.house === this.roomId)?.revision !==
      studio.rooms.find((room) => room.house === this.roomId)?.revision)
      this.renderRoom();
  }

  private updateInsights(): void {
    const panel = this.root.querySelector<HTMLElement>('#district-insights');
    if (panel && this.state) updateDistrictInsights(panel, this.state, this.player, this.studioView, escape);
  }

  private renderRoom(): void {
    const room = this.state?.doors.find((door) => door.id === this.roomId);
    if (!room) return;
    this.text('modal-title', 'Room mainframe');
    const occupant = room.owner ? (room.ownerName ?? 'District resident') : undefined;
    this.el('menu-content').innerHTML =
      '<section class="house-sheet"><p class="house-badge' +
      (occupant ? ' occupied' : '') +
      '">' +
      (occupant ? 'Occupied' : 'Available') +
      '</p><h2>' +
      escape(room.name) +
      '</h2><p class="house-description">' +
      (occupant
        ? 'Occupied by ' + escape(occupant)
        : 'This home is available. Use the entrance ring to occupy it.') +
      '</p>' +
      (room.owner && room.owner === this.player?.id
        ? '<div class="house-actions"><button class="primary" data-menu="studio" data-room="' + escape(room.id) + '">Configure room</button></div>'
        : '') +
      (() => {
        const approved = this.studioView?.rooms.find((item) => room.id === item.house);
        return approved ? this.studio.room(approved) : '';
      })() +
      '</section>';
  }

  private renderRequests(requests: HouseRequestView[]): string {
    if (!requests.length) return '<p>No pending access requests.</p>';
    return requests
      .map(
        (request) =>
          '<div class="house-request"><strong>' +
          escape(request.residentName) +
          '</strong><span>' +
          escape(request.houseName) +
          '</span><div class="house-actions">' +
          '<button class="primary" data-action="house-accept" data-target="' +
          escape(request.house) +
          '" data-value="' +
          escape(request.resident) +
          '">Allow entry</button>' +
          '<button data-action="house-decline" data-target="' +
          escape(request.house) +
          '" data-value="' +
          escape(request.resident) +
          '">Decline</button></div></div>',
      )
      .join('');
  }

  private houseMenuSignature(door: Door, canEnter: boolean): string {
    return JSON.stringify([door.owner, door.ownerName, canEnter]);
  }

  private renderHouse(): void {
    const { state, player } = this;
    const door = state?.doors.find((candidate) => candidate.id === this.houseId);
    if (!door || !state || !player) return;
    const visitorCanEnter = canEnterHouse(player, door, state.time);
    this.houseSignature = this.houseMenuSignature(door, visitorCanEnter);
    this.text('modal-title', 'Residence');
    const owner = door.owner === player.id ? 'You' : (door.ownerName ?? 'A district resident');
    const status = door.owner ? 'Occupied' : 'Available to occupy';
    const description = door.owner === player.id ? 'Your home. Step inside or arrange your furniture.'
      : door.owner ? 'Occupied by ' + owner + (visitorCanEnter ? '. You have access.' : '.')
      : 'Occupy this house to move in and decorate.';
    let buttons = visitorCanEnter
      ? '<button class="primary" data-action="house-enter" data-target="' + escape(door.id) + '">Enter house</button>'
      : '';
    buttons += !door.owner
      ? '<button class="primary" data-action="claim-house" data-target="' +
        escape(door.id) +
        '">Occupy house</button>'
      : door.owner === player.id
        ? '<button data-menu="studio" data-room="' + escape(door.id) + '">Configure room</button>'
        : !visitorCanEnter
        ? '<button class="primary" data-action="house-request" data-target="' +
          escape(door.id) +
          '">Request entry</button>'
        : '';
    const pending =
      door.owner === player.id ? this.houseRequests.filter((request) => request.house === door.id) : [];
    const content = this.el('menu-content');
    const active = document.activeElement;
    const focused = active instanceof HTMLElement && content.contains(active) ? active : undefined;
    content.innerHTML =
      '<section class="house-sheet"><p class="house-badge' +
      (door.owner ? ' occupied' : '') +
      '">' +
      status +
      '</p><h2>' +
      escape(door.name) +
      '</h2><p class="house-description">' +
      escape(description) +
      '</p>' +
      (buttons ? '<div class="house-actions">' + buttons + '</div>' : '') +
      (pending.length ? '<h3>Access requests</h3>' + this.renderRequests(pending) : '') +
      '</section>';
    // The owner snapshot replaces Occupy with Configure. Keep the keyboard on that next action.
    this.restoreMenuFocus(focused, focused?.dataset.action === 'claim-house'
      ? content.querySelector<HTMLButtonElement>('button[data-menu="studio"]') : undefined);
  }

  private mapImage(upper = false): HTMLCanvasElement | undefined {
    if (upper) return this.showcaseMap ??= this.onMapImage?.(true);
    this.atlas ??= this.onMapImage?.();
    return this.atlas;
  }

  private renderDistrictMap(): void {
    this.text('modal-title', 'District map');
    this.text('menu-footer', 'M to close · Scroll to zoom');
    this.atlasView ??= new DistrictAtlas(this.el('menu-content'), this.mapImage());
    if (this.mapPose) this.atlasView.update(this.mapPose);
  }

  drawMap(): void {
    const p = this.mapPose;
    if (!p) return;
    this.atlasView?.update(p);
    const upper = onShowcaseLevel(p.x, p.y, p.z);
    const atlas = this.mapImage(upper);
    if (!atlas) return;
    const key = [upper, Math.round(p.x * 4), Math.round(p.z * 4), Math.round(p.yaw * 80)].join(':');
    if (key === this.lastMinimap) return;
    this.lastMinimap = key;
    const canvas = this.el('minimap') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const size = canvas.width;
    const half = size / 2;
    const pixelsPerMetre = size / 66;
    const scaledSize = 2 * (upper ? SHOWCASE_MAP_RADIUS : MAP_RADIUS) * pixelsPerMetre;
    const scaledHeight = scaledSize / MAP_ASPECT;
    const projected = mapPosition(p.x, p.z, 0, upper);
    ctx.fillStyle = '#191a1c';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      atlas,
      half - projected.x * scaledSize,
      half - projected.y * scaledHeight,
      scaledSize,
      scaledHeight,
    );
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(mapHeading(p.yaw));
    ctx.fillStyle = '#eb735b';
    ctx.strokeStyle = '#ffe7df';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(8, 10);
    ctx.lineTo(0, 6);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}
