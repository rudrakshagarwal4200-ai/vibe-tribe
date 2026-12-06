import * as THREE from 'three';
import { BUILDINGS, toWorld } from '../shared/map.ts';
import { rayBox } from '../shared/movement.ts';
import type { Vec3 } from '../shared/types.ts';

export const TOWN_DEVICES = [
  { id: 'city-computer', name: 'City Hall computer', building: 'police', x: -5.6, z: 5.25, kind: 'computer' },
  { id: 'garden-tv', name: 'Restaurant television', building: 'sky-restaurant', x: 1.8, z: -4.9, kind: 'television' },
].map((item) => {
  const building = BUILDINGS.find(({ id }) => item.building === id)!;
  return { ...item, position: toWorld(building, item.x, 0, item.z), rotation: building.rotation };
});

export function addTownDevices(scene: THREE.Scene): void {
  const wood = new THREE.MeshStandardMaterial({ color: '#735d3f', roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: '#26352f', roughness: 0.62 });
  const screen = new THREE.MeshStandardMaterial({ color: '#53897f', emissive: '#365f50', emissiveIntensity: 0.6 });
  for (const item of TOWN_DEVICES) {
    const { x, y, z } = item.position;
    const group = new THREE.Group();
    group.name = item.name;
    group.position.set(x, y, z);
    group.rotation.y = item.rotation;
    const box = (w: number, h: number, d: number, atX: number, atY: number, atZ: number, material: THREE.Material) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      part.position.set(atX, atY, atZ);
      group.add(part);
    };
    const tv = item.kind === 'television';
    const width = tv ? 1.88 : 0.87;
    box(width + 0.35, 0.10, 0.62, 0, 0.72, 0, wood);
    for (const side of [-1, 1]) box(0.09, 0.73, 0.51, side * (width / 2 + 0.03), 0.36, 0, wood);
    box(0.22, 0.18, 0.22, 0, 0.86, -0.055, metal);
    box(width, tv ? 0.99 : 0.56, 0.11, 0, tv ? 1.43 : 1.20, -0.08, metal);
    box(width - 0.085, tv ? 0.88 : 0.47, 0.012, 0, tv ? 1.44 : 1.205, -0.015, screen);
    if (!tv) {
      box(0.47, 0.028, 0.14, -0.065, 0.79, 0.19, metal);
      box(0.075, 0.045, 0.105, 0.25, 0.79, 0.20, metal);
    }
    scene.add(group);
  }
}

export function aimedTownDevice(origin: Vec3, dir: Vec3, distance: number) {
  return TOWN_DEVICES.map((item) => ({ item, hit: rayBox(origin, dir, {
    ...item.position, y: item.kind === 'television' ? 1.43 : 1.21,
    w: item.kind === 'television' ? 1.95 : 1.05, h: item.kind === 'television' ? 1.02 : 0.65, d: item.kind === 'television' ? 1.95 : 1.05,
  }, distance) })).filter((candidate) => candidate.hit !== null)
    .sort((a, b) => a.hit! - b.hit!)[0]?.item;
}

export class TownMediaBrowser {
  title = 'District terminal';

  constructor(private readonly root: HTMLElement) {
    root.addEventListener('submit', (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.hasAttribute('data-media-form')) return;
      event.preventDefault();
      if (form.reportValidity()) this.navigate(String(new FormData(form).get('address') ?? ''));
    });
  }

  render(): string {
    return `<section class="studio-box town-media"><h2 id="device-title"></h2>
      <form class="studio-actions" data-media-form><label>Web address or YouTube search<input name="address" required maxlength="300" placeholder="youtube.com" autocomplete="url"></label><button class="primary">Go</button></form>
      <div id="media-display" aria-live="polite"></div></section>`;
  }

  updateTitle(): void {
    const heading = this.root.querySelector('#device-title');
    if (heading) heading.textContent = this.title;
  }

  private navigate(query: string): void {
    const viewport = this.root.querySelector('#media-display');
    const entered = query.trim();
    if (!viewport || !entered) return;
    viewport.replaceChildren();
    const notice = document.createElement('p');
    viewport.append(notice);
    const linkTo = (url: string, text: string) => {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'studio-link';
      link.textContent = text;
      viewport.append(link);
    };
    let url: URL | undefined;
    if (/^[a-z][\w+.-]*:/i.test(entered) || /^\S+\.\S/.test(entered)) {
      try { url = new URL(entered.includes('://') || entered.startsWith('javascript:') ? entered : 'https://' + entered); }
      catch { notice.textContent = 'Enter a valid HTTPS address.'; return; }
    }
    if (url && (url.protocol !== 'https:' || url.username || url.password)) {
      notice.textContent = 'Enter a public HTTPS address.';
      return;
    }
    const youtube = url && ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname) ? url : undefined;
    const id = youtube ? youtube.hostname === 'youtu.be' ? youtube.pathname.slice(1)
      : youtube.pathname === '/watch' ? youtube.searchParams.get('v')
        : /^\/(?:shorts|live|embed)\/([\w-]+)/.exec(youtube.pathname)?.[1] : undefined;
    if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
      notice.remove();
      const player = document.createElement('iframe');
      player.title = 'YouTube video';
      player.src = 'https://www.youtube-nocookie.com/embed/' + id;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      player.allow = 'encrypted-media; picture-in-picture; fullscreen';
      player.allowFullscreen = true;
      viewport.append(player);
      linkTo('https://www.youtube.com/watch?v=' + id, 'Open video on YouTube ↗');
    } else if (youtube) {
      notice.textContent = 'Open YouTube to browse, then paste a video link here to watch it in the district.';
      linkTo('https://www.youtube.com/', 'Browse YouTube ↗');
    } else if (url) {
      notice.textContent = url.hostname;
      linkTo(url.href, 'Open website ↗');
    } else {
      notice.textContent = 'Open your search, then paste a YouTube video link here.';
      linkTo('https://www.youtube.com/results?search_query=' + encodeURIComponent(entered), 'Search on YouTube ↗');
    }
  }
}
