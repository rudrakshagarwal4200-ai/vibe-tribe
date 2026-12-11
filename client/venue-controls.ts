import * as THREE from 'three';
import {
  BRAND_ROOMS,
  MEETUP,
  MEETUP_STALLS,
  BAZAAR_SHOPS,
  SHOWCASE,
  validSlide,
  type IslandClientMessage,
  type IslandServerMessage,
  type MeetupGroup,
  type ShowcaseSlide,
} from '../shared/island-venues.ts';
import type { Vec3 } from '../shared/types.ts';
import type { EconomyProductView } from '../shared/vibe-economy.ts';

type State = Extract<IslandServerMessage, { type: 'island-state' }>;

export function renderBazaarShop(
  shop: (typeof BAZAAR_SHOPS)[number],
  product: EconomyProductView | undefined,
  safe: (value: unknown) => string,
): string {
  const canBuy = product && !product.owned && product.remaining > 0;
  const label = !product ? 'Checking stock…' : product.owned ? 'In your collection'
    : product.remaining > 0 ? `Buy · $${product.price}` : 'Sold out this week';
  return `<section class="studio-box"><h2>${safe(shop.name)}</h2><p>${safe(shop.category)}</p>
    <h3><span class="venue-swatch" style="--swatch:${shop.color}"></span>${safe(shop.item)}</h3>
    ${shop.id === 'threads' || shop.id === 'accessories' ? `<button data-venue="try-on" data-value="${shop.id}">Try on</button><img class="wardrobe-preview" data-wardrobe-preview alt="Your avatar wearing the item" hidden>` : ''}
    <button data-venue="purchase" data-value="${shop.id}"${canBuy ? '' : ' disabled'}>${label}</button>
    ${product?.owned && shop.id === 'housewares' ? '<button data-venue="add-decor">Add to my room draft</button>' : ''}</section>`;
}

export class VenueControls {
  site = '';
  send: (message: IslandClientMessage) => void = () => {};
  buy: (id: string) => void = () => {};
  tryOn: (id: string) => string | undefined = () => undefined;
  notice: (message: string) => void = () => {};
  state?: State;
  private readonly billboard = document.createElement('canvas');
  private readonly texture = new THREE.CanvasTexture(this.billboard);
  private readonly context = this.billboard.getContext('2d')!;
  private slideKey = '';
  private nextPaint = 0;
  private image?: HTMLImageElement;
  private media?: HTMLMediaElement;
  private allowMedia = false;
  private stall = -1;
  private draftName = '';

  constructor(
    private readonly root: HTMLElement,
    private readonly escape: (value: unknown) => string,
  ) {
    this.billboard.width = 768;
    this.billboard.height = 384;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    root.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-venue]');
      if (!button) return;
      const { venue, value } = button.dataset;
      if (venue === 'media') {
        this.allowMedia = !this.allowMedia;
        if (!this.allowMedia) this.stopMedia();
        this.slideKey = '';
        button.setAttribute('aria-pressed', String(this.allowMedia));
        button.textContent = this.allowMedia ? 'Stop playlist for me' : 'Play shared playlist';
      } else if (venue === 'stall') this.selectStall(Number(value));
      else if (venue === 'release') this.send({ type: 'island', action: 'release', stall: Number(value) });
      else if (venue === 'purchase' && value) this.buy(value);
      else if (venue === 'try-on' && value) {
        const src = this.tryOn(value);
        const preview = this.root.querySelector<HTMLImageElement>('[data-wardrobe-preview]');
        if (src && preview) {
          preview.src = src;
          preview.hidden = false;
        }
      } else if (venue === 'add-decor') this.send({ type: 'island', action: 'add-decor' });
    });
    root.addEventListener('submit', (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.dataset.venueForm) return;
      event.preventDefault();
      const fields = new FormData(form);
      if (form.dataset.venueForm === 'claim') {
        this.draftName = String(fields.get('name') ?? '').trim();
        if (this.stall < 0 || !this.draftName)
          return this.notice('Choose an available stall and name your meetup.');
        this.send({ type: 'island', action: 'claim', stall: this.stall, name: this.draftName });
      } else if (form.dataset.venueForm === 'playlist') {
        const slides = String(fields.get('slides') ?? '')
          .trim()
          .split('\n')
          .filter((line) => line.trim())
          .map((line) => {
            const match = /^\s*(image|video|audio)\s+(\d+)\s+(\S+)\s*$/.exec(line);
            return match && { kind: match[1], seconds: Number(match[2]), url: match[3] };
          });
        if (slides.length > 12 || !slides.every(validSlide))
          return this.notice('Use up to 12 lines, for example image 10 https://your-site.com/poster.png.');
        this.send({ type: 'island', action: 'playlist', slides });
      }
    });
  }

  attach(scene: THREE.Scene) {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 4.25),
      new THREE.MeshBasicMaterial({ map: this.texture, color: '#fff6e5' }),
    );
    panel.position.set(SHOWCASE.x + 2.75, SHOWCASE.y + 2.52, SHOWCASE.z);
    panel.rotation.y = -Math.PI / 2;
    scene.add(panel);
    this.paint(BRAND_ROOMS[0]);
  }

  update(now: number, eye: Vec3) {
    const near = (eye.x - SHOWCASE.x) ** 2 + (eye.z - SHOWCASE.z) ** 2 < 46 ** 2 && Math.abs(eye.y - SHOWCASE.y) < 28;
    if (!near && this.slideKey) {
      this.stopMedia();
      this.slideKey = '';
    }
    if (!near || now < this.nextPaint) return;
    this.nextPaint = now + 60;
    const list = this.state?.slides ?? [];
    let elapsed = Math.max(0, (now - (this.state?.starts ?? 0)) / 1000);
    let index = 0;
    let slide: ShowcaseSlide | undefined;
    const total = list.reduce((duration, item) => duration + item.seconds, 0);
    const loop = total ? Math.floor(elapsed / total) : 0;
    if (total) {
      elapsed %= total;
      for (const [position, item] of list.entries()) {
        if (elapsed < item.seconds) {
          slide = item;
          index = position;
          break;
        }
        elapsed -= item.seconds;
      }
    }
    const brand = BRAND_ROOMS[Math.floor(now / 6000) % BRAND_ROOMS.length];
    const key = slide && this.allowMedia ? `${this.state?.starts}/${loop}/${index}` : brand.id;
    if (key !== this.slideKey) {
      this.slideKey = key;
      this.stopMedia();
      this.paint(brand);
      if (slide && this.allowMedia) this.startMedia(slide, elapsed);
    }
    if (this.media instanceof HTMLVideoElement && this.media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA)
      this.paintMedia(this.media, this.media.videoWidth, this.media.videoHeight);
  }

  reset() {
    this.stopMedia();
    this.state = undefined;
    this.allowMedia = false;
    this.slideKey = '';
    this.stall = -1;
    this.draftName = '';
  }

  render(admin: boolean, id: string | undefined, product?: EconomyProductView): string {
    const safe = this.escape;
    const brand = BRAND_ROOMS.find(({ id }) => id === this.site);
    if (brand)
      return `<section class="studio-box"><h2>${safe(brand.name)}</h2><p>${safe(brand.description)}</p>
      <a class="studio-link" href="${safe(brand.url)}" target="_blank" rel="noopener noreferrer">Open ${safe(brand.name)} ↗</a>
      <a class="studio-link" href="/profile.html?room=${encodeURIComponent(brand.id)}" target="_blank" rel="noopener">Room profile ↗</a></section>`;
    const shop = BAZAAR_SHOPS.find(({ id }) => id === this.site);
    if (shop) return renderBazaarShop(shop, product, safe);
    if (this.site === SHOWCASE.id)
      return `<section class="studio-box"><h2>Brand Showcase</h2>
      <p>The plaza screen rotates through the ten brand rooms. Shared playlists run on the same schedule for visitors.</p>
      <button type="button" data-venue="media" aria-pressed="${this.allowMedia}">${this.allowMedia ? 'Stop playlist for me' : 'Play shared playlist'}</button>
      ${
        admin
          ? `<form data-venue-form="playlist" class="studio-form"><label>Showcase playlist<textarea name="slides" maxlength="4500" rows="6"
      placeholder="video 20 https://your-site.com/intro.mp4&#10;audio 10 https://your-site.com/theme.ogg&#10;image 12 https://your-site.com/poster.png">${safe(this.state?.slides.map(({ kind, seconds, url }) => `${kind} ${seconds} ${url}`).join('\n'))}</textarea></label>
      <p>One media type, duration in seconds and direct HTTPS URL per line. Image and video hosts must allow cross-origin playback. Clear the list to restore the brand slides.</p><button>Publish playlist</button></form>`
          : ''
      }</section>`;
    if (this.site === MEETUP.id) {
      const groups = this.state?.groups ?? [];
      const own = groups.find(({ host }) => host === id);
      return `<section class="studio-box"><h2>Meetup Commons</h2>
        <p>Draw around an open stall to claim it, or select one with the keyboard. Walk into a claimed stall to join its text and push-to-talk voice channel.</p>
        <div class="venue-stalls" aria-label="Meetup stalls">${MEETUP_STALLS.map((_, number) => {
          const group = groups.find(({ stall }) => stall === number);
          return `<button type="button" data-venue="stall" data-value="${number}" aria-pressed="${number === this.stall}"${group ? ' disabled' : ''}>${safe(group?.name ?? `Stall ${number + 1}`)}</button>`;
        }).join('')}<canvas aria-hidden="true"></canvas></div>
        ${own ? `<button data-venue="release" data-value="${own.stall}">Release ${safe(own.name)}</button>` : `<form data-venue-form="claim" class="studio-actions"><label>Group name<input required maxlength="38" name="name" value="${safe(this.draftName)}"></label><button>Claim selected stall</button></form>`}</section>`;
    }
    return '';
  }

  bindPen() {
    const board = this.root.querySelector<HTMLElement>('.venue-stalls');
    if (!board) return;
    const canvas = board.querySelector('canvas')!;
    const ctx = canvas.getContext('2d')!;
    canvas.width = board.clientWidth;
    canvas.height = board.clientHeight;
    let trace: [number, number][] = [];
    const point = (event: PointerEvent): [number, number] => {
      const rect = board.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    };
    board.addEventListener('pointerdown', (event) => {
      if (event.button === 0) trace = [point(event)];
    });
    board.addEventListener('pointermove', (event) => {
      if (!trace.length || !(event.buttons & 1)) return;
      const next = point(event);
      const prev = trace[trace.length - 1];
      if (Math.hypot(next[0] - prev[0], next[1] - prev[1]) < 4) return;
      if (trace.length === 1) board.setPointerCapture(event.pointerId);
      trace.push(next);
      ctx.strokeStyle = '#f2bd7e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(...prev);
      ctx.lineTo(...next);
      ctx.stroke();
    });
    board.addEventListener('pointerup', () => {
      if (trace.length > 2) {
        const x = trace.map(([x]) => x),
          y = trace.map(([, y]) => y);
        const middleX = (Math.min(...x) + Math.max(...x)) / 2;
        const middleY = (Math.min(...y) + Math.max(...y)) / 2;
        const box = board.getBoundingClientRect();
        const button = document
          .elementFromPoint(box.left + middleX, box.top + middleY)
          ?.closest<HTMLButtonElement>('[data-venue="stall"]');
        if (button && !button.disabled && board.contains(button))
          this.selectStall(Number(button.dataset.value));
      }
      trace = [];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    });
    board.addEventListener('pointercancel', () => {
      trace = [];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    });
  }

  private selectStall(stall: number) {
    if (!MEETUP_STALLS[stall] || this.state?.groups.some((group: MeetupGroup) => group.stall === stall))
      return;
    this.stall = stall;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('button[data-venue="stall"]'))
      button.setAttribute('aria-pressed', String(Number(button.dataset.value) === stall));
  }

  private stopMedia() {
    if (this.media) {
      this.media.pause();
      this.media.removeAttribute('src');
      this.media.load();
    }
    this.media = undefined;
    this.image = undefined;
  }

  private startMedia(slide: ShowcaseSlide, elapsed: number) {
    if (slide.kind === 'image') {
      const image = (this.image = new Image());
      image.crossOrigin = 'anonymous';
      image.referrerPolicy = 'no-referrer';
      image.onload = () => {
        if (this.image === image) this.paintMedia(image, image.naturalWidth, image.naturalHeight);
      };
      image.src = slide.url;
      return;
    }
    const media = (this.media = document.createElement(slide.kind));
    media.crossOrigin = 'anonymous';
    if (media instanceof HTMLVideoElement) media.playsInline = true;
    media.volume = 0.35;
    media.onloadedmetadata = () => {
      if (this.media !== media) return;
      if (Number.isFinite(media.duration)) {
        media.currentTime = Math.min(elapsed, media.duration);
        if (elapsed >= media.duration) return;
      }
      void media.play().catch(() => {
        if (this.media !== media) return;
        this.notice('Media playback is unavailable. Check the link or browser playback permission.');
      });
    };
    media.src = slide.url;
  }

  private paint(brand: (typeof BRAND_ROOMS)[number]) {
    const { context: ctx, billboard } = this;
    ctx.fillStyle = brand.color;
    ctx.fillRect(0, 0, billboard.width, billboard.height);
    ctx.fillStyle = '#fff4da';
    ctx.fillRect(36, 54, 50, 7);
    ctx.font = '600 20px sans-serif';
    ctx.fillText('VIBE TRIBE  /  BRAND SHOWCASE', 36, 102);
    ctx.font = '700 67px sans-serif';
    ctx.fillText(brand.name, 34, 203, 700);
    ctx.font = '400 25px sans-serif';
    ctx.fillText(brand.description, 36, 251, 700);
    ctx.fillText(new URL(brand.url).hostname, 36, 312);
    this.texture.needsUpdate = true;
  }

  private paintMedia(media: CanvasImageSource, width: number, height: number) {
    if (!width || !height) return;
    const scale = Math.min(this.billboard.width / width, this.billboard.height / height);
    const w = width * scale,
      h = height * scale;
    this.context.fillStyle = '#121622';
    this.context.fillRect(0, 0, this.billboard.width, this.billboard.height);
    this.context.drawImage(media, (this.billboard.width - w) / 2, (this.billboard.height - h) / 2, w, h);
    this.texture.needsUpdate = true;
  }
}
