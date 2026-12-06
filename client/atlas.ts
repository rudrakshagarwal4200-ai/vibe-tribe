import {
  BUILDINGS,
  FLOOR_HEIGHT,
  ROOMS,
  buildingDisplayName,
  districtAt,
  houseFor,
  type Building,
} from '../shared/map.ts';
import { RUNWAYS, SKY_GARDENS } from '../shared/sky-district.ts';
import { THEATER_SITE } from '../shared/theater.ts';
import { BRAND_ROOMS, ISLAND_VENUES, BAZAAR_SHOPS } from '../shared/island-venues.ts';
import type { Player } from '../shared/types.ts';
import { MAP_ASPECT, MAP_RADIUS, mapHeading, mapPosition } from './district-map.ts';

const places = [
  ...BUILDINGS.map((building) => ({ ...building, name: buildingDisplayName(building) })),
  { id: 'union-square', name: 'Union Square', x: 0, z: 10, use: 'landmark' },
  { id: 'mission-control', name: 'Mission Control', x: 0, z: 0, use: 'landmark' },
  { id: 'union-cinema', name: 'Union Cinema', x: THEATER_SITE.x, z: THEATER_SITE.z, use: 'landmark' },
  { id: 'sky-gardens', name: 'Sky Gardens', ...SKY_GARDENS, use: 'landmark' },
  { id: 'union-airfield', name: RUNWAYS[0].name, x: RUNWAYS[0].x, z: RUNWAYS[0].z, use: 'landmark' },
  ...ISLAND_VENUES.map((venue) => ({ ...venue, use: 'landmark' as const })),
  ...ROOMS.filter(room => room.name === 'Dental Clinic').map(room => ({
    id: 'dental-clinic', name: room.name, x: room.box.x, z: room.box.z, use: 'landmark',
  })),
];
type Place = Pick<Building, 'id' | 'name' | 'x' | 'z' | 'use'> & { floors?: number };
const pinPosition = (place: Place) => mapPosition(place.x, place.z, (place.floors ?? 0) * FLOOR_HEIGHT);
const category = (place: Place) => {
  if (houseFor(place.id)) return 'Residences';
  if (BRAND_ROOMS.some(({ id }) => id === place.id)) return 'Brand rooms';
  if (BAZAAR_SHOPS.some(({ id }) => id === place.id)) return 'Shops';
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
  private readonly pins = new Map<string, HTMLButtonElement>();
  private readonly rows = new Map<string, HTMLButtonElement>();
  private player?: Player;
  private selected?: Place;
  private zoom = 1;
  private x = 0;
  private y = 0;

  constructor(root: HTMLElement, image?: HTMLCanvasElement) {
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
    const canvas = this.layer.querySelector('canvas')!;
    this.layer.style.setProperty('--atlas-aspect', String(MAP_ASPECT));
    if (image) {
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d')!.drawImage(image, 0, 0);
    }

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
    zoomIn.addEventListener('click', () => this.setZoom(this.zoom * 1.28));
    zoomOut.addEventListener('click', () => this.setZoom(this.zoom / 1.28));
    fit.addEventListener('click', () => this.setZoom(1));
    tools.append(zoomIn, zoomOut, fit);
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
        this.x += offset[0];
        this.y += offset[1];
        this.paint();
      } else if (['+', '=', '-', '0'].includes(event.key)) {
        event.preventDefault();
        this.setZoom(event.key === '0' ? 1 : this.zoom * (event.key === '-' ? 0.8 : 1.25));
      }
    });
    this.enableDrag();
    this.paint();
  }

  update(player: Player): void {
    this.player = player;
    this.marker.hidden = false;
    const position = mapPosition(player.x, player.z);
    this.marker.style.left = position.x * 100 + '%';
    this.marker.style.top = position.y * 100 + '%';
    this.marker.style.setProperty('--heading', mapHeading(player.yaw) + 'rad');
    this.positionLabel.textContent = districtAt(player.x, player.z, player.y);
    this.updateDetail();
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
      const width = this.layer.offsetWidth * this.zoom;
      const point = pinPosition(place);
      this.x = (0.5 - point.x) * width;
      this.y = (0.5 - point.y) * this.layer.offsetHeight * this.zoom;
      this.paint();
    }
    this.updateDetail();
  }

  private updateDetail(): void {
    if (!this.selected) return;
    const range = this.player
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
    this.x = zoom === 1 ? 0 : cursorX - (cursorX - this.x) * ratio;
    this.y = zoom === 1 ? 0 : cursorY - (cursorY - this.y) * ratio;
    this.zoom = zoom;
    this.paint();
  }

  private paint(): void {
    const width = this.layer.offsetWidth;
    const limit = ((this.zoom - 1) * width) / 2;
    this.x = Math.max(-limit, Math.min(limit, this.x));
    const verticalLimit = ((this.zoom - 1) * this.layer.offsetHeight) / 2;
    this.y = Math.max(-verticalLimit, Math.min(verticalLimit, this.y));
    this.layer.style.transform = 'translate3d(' + this.x + 'px,' + this.y + 'px,0) scale(' + this.zoom + ')';
    this.layer.style.setProperty('--pin-zoom', String(1 / this.zoom));
    this.panel.dataset.zoomed = String(this.zoom > 1);
    const metres = this.zoom >= 2 ? 25 : 50;
    this.scaleLabel.style.width = ((metres / (2 * MAP_RADIUS)) * width * this.zoom) + 'px';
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
      this.x += event.clientX - drag.x;
      this.y += event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      this.paint();
    });
    this.panel.addEventListener('lostpointercapture', () => {
      drag = undefined;
    });
  }
}
