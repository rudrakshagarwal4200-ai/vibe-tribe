import {
  BUILDINGS,
  FLOOR_HEIGHT,
  ROOMS,
  buildingDisplayName,
  districtAt,
  houseFor,
  type Building,
} from '../shared/map.ts';
import { BILLBOARD_SITES } from '../shared/billboards.ts';
import { RUNWAYS, SKY_GARDENS } from '../shared/sky-district.ts';
import { DISTRICT_EVENTS } from '../shared/district-events.ts';
import { ISLAND_QUESTS, QUEST_ISLAND } from '../shared/quest-island.ts';
import { BICYCLE_STANDS, GAS_STATIONS } from '../shared/roadside.ts';
import { THEATER_SITE } from '../shared/theater.ts';
import { BRAND_ROOMS, ISLAND_VENUES, BAZAAR_SHOPS } from '../shared/island-venues.ts';
import { SHOWCASE_PAD, onShowcaseLevel } from '../shared/showcase.ts';
import { MAP_ASPECT, MAP_RADIUS, SHOWCASE_MAP_RADIUS, createDistrictMap, mapHeading, mapPosition, type MapPose } from './district-map.ts';

const places = [
  ...BUILDINGS.map((building) => ({ ...building, name: buildingDisplayName(building) })),
  { id: 'union-square', name: 'Union Square', x: 0, z: 10, use: 'landmark' },
  { id: 'mission-control', name: 'Mission Control', x: 0, z: 0, use: 'landmark' },
  { id: 'union-cinema', name: 'Union Cinema', x: THEATER_SITE.x, z: THEATER_SITE.z, use: 'landmark' },
  { id: 'sky-gardens', name: 'Sky Gardens', ...SKY_GARDENS, use: 'landmark' },
  { id: 'quest-island', ...QUEST_ISLAND, use: 'quest' },
  ...ISLAND_QUESTS.map(({ giver, title }) => ({ id: giver.id, name: giver.name + ' · ' + title,
    x: giver.route[0][0], z: giver.route[0][1], use: 'quest' })),
  ...DISTRICT_EVENTS.map((event) => ({ ...event, use: 'events' })),
  ...[...GAS_STATIONS, ...BICYCLE_STANDS].map((site) => ({ ...site, use: 'roadside' })),
  { id: 'union-airfield', name: RUNWAYS[0].name, x: RUNWAYS[0].x, z: RUNWAYS[0].z, use: 'landmark' },
  { id: 'showcase-landing', name: 'Showcase shuttle', x: SHOWCASE_PAD.x, z: SHOWCASE_PAD.z, use: 'landmark' },
  { id: 'showcase-upper-landing', name: 'Shuttle to Union District', x: SHOWCASE_PAD.x, z: SHOWCASE_PAD.z, use: 'landmark', upper: true },
  ...BILLBOARD_SITES.map((site) => ({ id: site.id, name: site.name + ' billboard', x: site.x, z: site.z, use: 'landmark', upper: site.base > 0, height: 7 })),
  ...ISLAND_VENUES.map((venue) => ({ ...venue, use: 'landmark' as const })),
  ...ROOMS.filter(room => room.name === 'Dental Clinic').map(room => ({
    id: 'dental-clinic', name: room.name, x: room.box.x, z: room.box.z, use: 'landmark',
  })),
  ...ISLAND_QUESTS.map(({ contact }) => ({
    id: contact.id, name: contact.name + ' · ' + contact.place, x: contact.x, z: contact.z, use: 'quest',
  })),
];
type Place = Pick<Building, 'id' | 'name' | 'x' | 'z' | 'use'> & { floors?: number; upper?: boolean; height?: number; y?: number };
const upstairs = (place: Place) => Boolean(place.upper || place.y);
const pinPosition = (place: Place) => mapPosition(place.x, place.z,
  place.height ?? (place.floors ?? 0) * FLOOR_HEIGHT, upstairs(place));
const category = (place: Place) => {
  if (BILLBOARD_SITES.some(({ id }) => id === place.id)) return 'Billboards';
  if (houseFor(place.id)) return 'Residences';
  if (BRAND_ROOMS.some(({ id }) => id === place.id)) return 'Brand rooms';
  if (BAZAAR_SHOPS.some(({ id }) => id === place.id)) return 'Shops';
  if (place.use === 'quest') return 'Quests';
  if (place.use === 'events') return 'Events';
  if (place.use === 'roadside') return 'Roadside';
  return 'Landmark';
};

function mapButton(text: string, label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.setAttribute('aria-label', label);
  return button;
}

/** A district viewer built from a cached orthographic render and the live world coordinates. */
export class DistrictAtlas {
  private readonly panel: HTMLElement;
  private readonly layer: HTMLElement;
  private readonly marker: HTMLElement;
  private readonly directory: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly positionLabel: HTMLElement;
  private readonly scaleLabel: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly levels: HTMLButtonElement;
  private readonly resizeObserver: ResizeObserver;
  private upperImage?: HTMLCanvasElement;
  private upper = false;
  private playerUpper?: boolean;
  private readonly pins = new Map<string, HTMLButtonElement>();
  private readonly rows = new Map<string, HTMLButtonElement>();
  private player?: MapPose;
  private selected?: Place;
  private zoom = 1;
  // Store pan as fractions of the fitted map size so resizing keeps the same center.
  private x = 0;
  private y = 0;

  constructor(root: HTMLElement, private readonly groundImage?: HTMLCanvasElement) {
    root.innerHTML = [
      '<section class="district-atlas" aria-label="District atlas">',
      '<div class="atlas-viewport" tabindex="0" aria-label="District map. Arrow keys pan. Plus and minus zoom.">',
      '<div class="atlas-layer"><canvas width="1024" height="1024" aria-label="Overhead rendering of the district"></canvas>',
      '<i class="atlas-player" aria-label="Your location" hidden></i></div>',
      '<div class="atlas-compass" aria-label="North">N<span>↑</span></div>',
      '<div class="atlas-scale">25 m</div><div class="atlas-tools" aria-label="Map controls"></div>',
      '</div>',
      '<aside class="atlas-sidebar"><header><h2>Locations</h2><p class="atlas-position"></p></header>',
      '<div class="atlas-directory" aria-label="Locations in the district"></div>',
      '<p class="atlas-selection" aria-live="polite">Choose a location to highlight it on the map.</p></aside>',
      '</section>',
    ].join('');
    this.panel = root.querySelector('.atlas-viewport')!;
    this.layer = root.querySelector('.atlas-layer')!;
    this.marker = root.querySelector('.atlas-player')!;
    this.directory = root.querySelector('.atlas-directory')!;
    this.detail = root.querySelector('.atlas-selection')!;
    this.positionLabel = root.querySelector('.atlas-position')!;
    this.scaleLabel = root.querySelector('.atlas-scale')!;
    this.canvas = this.layer.querySelector('canvas')!;
    this.layer.style.setProperty('--atlas-aspect', String(MAP_ASPECT));

    places.forEach((place, i) => {
      const number = String(i + 1).padStart(2, '0');
      const kind = category(place);
      const pin = mapButton(number, place.name);
      pin.className = 'atlas-pin';
      pin.dataset.kind = kind;
      pin.title = place.name;
      const pinPoint = pinPosition(place);
      pin.style.left = pinPoint.x * 100 + '%';
      pin.style.top = pinPoint.y * 100 + '%';
      const label = document.createElement('span');
      label.textContent = place.name;
      pin.append(label);

      const row = mapButton('', place.name);
      row.className = 'atlas-row';
      row.dataset.kind = kind;
      const id = document.createElement('span');
      id.className = 'atlas-index';
      id.textContent = number;
      const name = document.createElement('strong');
      name.textContent = place.name;
      const type = document.createElement('small');
      type.textContent = kind;
      row.append(id, name, type);

      pin.addEventListener('click', () => this.select(place));
      row.addEventListener('click', () => this.select(place));
      this.pins.set(place.id, pin);
      this.rows.set(place.id, row);
      this.layer.append(pin);
      this.directory.append(row);
    });

    const tools = root.querySelector('.atlas-tools')!;
    const zoomIn = mapButton('+', 'Zoom in');
    const zoomOut = mapButton('−', 'Zoom out');
    const fit = mapButton('Fit', 'Fit entire district');
    this.levels = mapButton('Showcase island', 'Showcase island');
    this.levels.addEventListener('click', () => this.setLevel(!this.upper));
    zoomIn.addEventListener('click', () => this.setZoom(this.zoom * 1.28));
    zoomOut.addEventListener('click', () => this.setZoom(this.zoom / 1.28));
    fit.addEventListener('click', () => this.setZoom(1));
    tools.append(this.levels, zoomIn, zoomOut, fit);
    this.panel.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const bounds = this.panel.getBoundingClientRect();
        const amount = Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * 0.003);
        this.setZoom(
          this.zoom * amount,
          event.clientX - bounds.left - bounds.width / 2,
          event.clientY - bounds.top - bounds.height / 2,
        );
      },
      { passive: false },
    );
    this.panel.addEventListener('keydown', (event) => {
      if (event.target !== this.panel) return;
      const offsets: Record<string, [number, number]> = {
        ArrowLeft: [30, 0],
        ArrowRight: [-30, 0],
        ArrowUp: [0, 30],
        ArrowDown: [0, -30],
      };
      const offset = offsets[event.key];
      if (offset) {
        event.preventDefault();
        this.pan(...offset);
      } else if (['+', '=', '-', '0'].includes(event.key)) {
        event.preventDefault();
        this.setZoom(event.key === '0' ? 1 : this.zoom * (event.key === '-' ? 0.8 : 1.25));
      }
    });
    this.enableDrag();
    this.setLevel(false);
    this.resizeObserver = new ResizeObserver(() => this.paint());
    this.resizeObserver.observe(this.layer);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
  }

  update(player: MapPose): void {
    this.player = player;
    const upper = onShowcaseLevel(player.x, player.y, player.z);
    if (this.playerUpper !== upper) {
      this.playerUpper = upper;
      if (upper !== this.upper) this.setLevel(upper);
    }
    this.updateMarker();
    this.positionLabel.textContent = districtAt(player.x, player.z, player.y);
    this.updateDetail();
  }

  private updateMarker(): void {
    const player = this.player;
    this.marker.hidden = !player || this.playerUpper !== this.upper;
    if (!player) return;
    const position = mapPosition(player.x, player.z, 0, this.upper);
    this.marker.style.left = position.x * 100 + '%';
    this.marker.style.top = position.y * 100 + '%';
    this.marker.style.setProperty('--heading', mapHeading(player.yaw) + 'rad');
  }

  private setLevel(upper: boolean): void {
    this.upper = upper;
    const image = upper ? (this.upperImage ??= createDistrictMap(true)) : this.groundImage;
    if (image) {
      this.canvas.width = image.width;
      this.canvas.height = image.height;
      this.canvas.getContext('2d')!.drawImage(image, 0, 0);
    }
    this.levels.textContent = upper ? 'Mainland map' : 'Showcase island';
    this.levels.setAttribute('aria-label', this.levels.textContent);
    for (const place of places) {
      const display = upstairs(place) === upper ? '' : 'none';
      this.pins.get(place.id)!.style.display = display;
      this.rows.get(place.id)!.style.display = display;
    }
    if (this.selected && upstairs(this.selected) !== upper) {
      this.pins.get(this.selected.id)?.removeAttribute('aria-current');
      this.rows.get(this.selected.id)?.removeAttribute('aria-current');
      this.selected = undefined;
      this.detail.textContent = 'Choose a location to highlight it on the map.';
    }
    this.setZoom(1);
    this.updateMarker();
  }

  locate(id: string): void {
    const place = places.find((entry) => entry.id === id);
    if (!place) return;
    const upper = upstairs(place);
    if (upper !== this.upper) this.setLevel(upper);
    this.select(place);
  }

  private select(place: Place): void {
    const previous = this.selected?.id;
    if (previous) {
      this.pins.get(previous)?.removeAttribute('aria-current');
      this.rows.get(previous)?.removeAttribute('aria-current');
    }
    this.selected = place;
    this.pins.get(place.id)?.setAttribute('aria-current', 'location');
    this.rows.get(place.id)?.setAttribute('aria-current', 'location');
    if (this.zoom > 1) {
      const point = pinPosition(place);
      this.x = (0.5 - point.x) * this.zoom;
      this.y = (0.5 - point.y) * this.zoom;
      this.paint();
    }
    this.updateDetail();
  }

  private updateDetail(): void {
    if (!this.selected) return;
    const range = this.player
      && this.playerUpper === upstairs(this.selected)
      ? Math.round(Math.hypot(this.selected.x - this.player.x, this.selected.z - this.player.z))
      : undefined;
    const description =
      this.selected.name +
      ' · ' +
      category(this.selected) +
      (range === undefined ? '' : ' · ' + range + ' m away');
    if (this.detail.textContent !== description) this.detail.textContent = description;
  }

  private setZoom(value: number, cursorX = 0, cursorY = 0): void {
    const zoom = Math.min(3.5, Math.max(1, value));
    const ratio = zoom / this.zoom;
    this.x = zoom === 1 ? 0 : this.x * ratio + cursorX / Math.max(1, this.layer.offsetWidth) * (1 - ratio);
    this.y = zoom === 1 ? 0 : this.y * ratio + cursorY / Math.max(1, this.layer.offsetHeight) * (1 - ratio);
    this.zoom = zoom;
    this.paint();
  }

  private pan(dx: number, dy: number): void {
    this.x += dx / Math.max(1, this.layer.offsetWidth);
    this.y += dy / Math.max(1, this.layer.offsetHeight);
    this.paint();
  }

  private paint(): void {
    const { offsetWidth: width, offsetHeight: height } = this.layer;
    const limit = (this.zoom - 1) / 2;
    this.x = Math.max(-limit, Math.min(limit, this.x));
    this.y = Math.max(-limit, Math.min(limit, this.y));
    this.layer.style.transform = 'translate3d(' + this.x * width + 'px,' + this.y * height + 'px,0) scale(' + this.zoom + ')';
    this.layer.style.setProperty('--pin-zoom', String(1 / this.zoom));
    this.panel.dataset.zoomed = String(this.zoom > 1);
    const metres = this.upper ? (this.zoom >= 2 ? 5 : 10) : this.zoom >= 2 ? 25 : 50;
    this.scaleLabel.style.width = ((metres / (2 * (this.upper ? SHOWCASE_MAP_RADIUS : MAP_RADIUS))) * width * this.zoom) + 'px';
    this.scaleLabel.textContent = metres + ' m';
  }

  private enableDrag(): void {
    let drag: { pointer: number; x: number; y: number } | undefined;
    this.panel.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || this.zoom === 1 || (event.target as HTMLElement).closest('button')) return;
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
      this.panel.setPointerCapture(event.pointerId);
    });
    this.panel.addEventListener('pointermove', (event) => {
      if (drag?.pointer !== event.pointerId) return;
      this.pan(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    this.panel.addEventListener('lostpointercapture', () => {
      drag = undefined;
    });
  }
}
