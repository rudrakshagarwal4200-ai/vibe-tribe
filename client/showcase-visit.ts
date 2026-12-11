import type * as THREE from 'three';
import { atVenue } from '../shared/island-venues.ts';
import { rayBox } from '../shared/movement.ts';
import { BRAND_ROOMS } from '../shared/showcase.ts';
import { SHOWCASE_EXHIBITS } from '../shared/showcase-exhibits.ts';
import { showcaseKit, SHOWCASE_STARTER_REVISION } from '../shared/showcase-interiors.ts';
import type { Box, Vec3 } from '../shared/types.ts';
import { studioProposalColliders, type StudioRoom } from '../shared/vibe-studio.ts';
import { gameUrl } from './game-origin.ts';
import { addShowcaseExhibitDisplays, showcaseDisplayFace } from './showcase-exhibit-displays.ts';
import { createShowcaseExhibitProps } from './showcase-exhibit-props.ts';
import { chooseExhibitWall, type ExhibitWall } from './showcase-mount.ts';
import type { AimTarget } from './ui.ts';

type Room = (typeof BRAND_ROOMS)[number];
type Preview = Pick<StudioRoom, 'house' | 'proposal'>;
type Page = { type: 'native' | 'publication'; index: number };
type Entry = {
  room: Room;
  props: THREE.Group;
  published?: StudioRoom;
  artwork?: HTMLImageElement;
  native: boolean;
  pages: number;
  page: Page;
  wall: ExhibitWall;
};

const reach = 4.6;
const isStarter = (revision: string) =>
  revision === SHOWCASE_STARTER_REVISION || revision === 'showcase-starter-2';

/** The reticle follows the render camera, but reach and line of sight belong to the visitor.
 * This matters with the over-the-shoulder camera, which can be several metres behind them. */
export function showcaseDisplayHit(
  room: Room,
  feet: Vec3,
  eye: Vec3,
  lens: Vec3,
  dir: Vec3,
  solids: readonly Box[],
  wall: ExhibitWall = 'rear',
) {
  if (!atVenue(feet, room, -0.16)) return;
  const face = showcaseDisplayFace(room, wall);
  const facing = dir.x * face.nx + dir.z * face.front;
  if (facing >= -0.05 || (eye.x - face.x) * face.nx + (eye.z - face.z) * face.front <= 0) return;
  const t = ((face.x - lens.x) * face.nx + (face.z - lens.z) * face.front) / facing;
  if (t <= 0) return;
  const x = lens.x + dir.x * t,
    y = lens.y + dir.y * t,
    z = lens.z + dir.z * t;
  const along = (x - face.x) * face.front - (z - face.z) * face.nx;
  if (Math.abs(along) > face.width / 2 || Math.abs(y - face.y) > face.height / 2) return;
  const dx = x - eye.x,
    dy = y - eye.y,
    dz = z - eye.z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance > reach || distance < 0.01) return;
  const toFace = { x: dx / distance, y: dy / distance, z: dz / distance };
  if (
    solids.some(
      (box) =>
        rayBox(eye, toFace, box, distance - 0.02) !== null || rayBox(lens, dir, box, t - 0.02) !== null,
    )
  )
    return;
  return { u: 0.5 + along / face.width, v: 0.5 - (y - face.y) / face.height };
}

export class ShowcaseVisit {
  private readonly walls;
  private readonly entries = new Map<string, Entry>();
  private preview?: Preview;

  constructor(scene: THREE.Scene) {
    this.walls = addShowcaseExhibitDisplays(scene);
    for (const room of BRAND_ROOMS) {
      const props = createShowcaseExhibitProps(room);
      scene.add(props);
      this.entries.set(room.id, {
        room,
        props,
        wall: 'rear',
        pages: 0,
        native: true,
        page: { type: 'native', index: 0 },
      });
    }
  }

  setRooms(rooms: readonly StudioRoom[]) {
    const next = new Map(rooms.map((room) => [room.house, room]));
    for (const [id, entry] of this.entries) {
      const room = next.get(id);
      if (entry.published?.revision === room?.revision) continue;
      entry.published = room;
      entry.artwork = undefined;
      this.refresh(entry);
      // Only this house's public, approved artwork endpoint can become a wall texture.
      // Including the revision also prevents an old image surviving a curator's replacement.
      const path = '/api/studio/profiles/' + id + '/image';
      if (room?.imageUrl === path) {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.decoding = 'async';
        image.onload = () => {
          if (entry.published !== room) return;
          entry.artwork = image;
          if (this.preview?.house !== id) this.refresh(entry, true);
        };
        image.src = gameUrl(path + '?revision=' + encodeURIComponent(room.revision));
      }
    }
  }

  setPreview(preview?: Preview) {
    const prev = this.preview?.house;
    this.preview = preview;
    for (const id of new Set([prev, preview?.house])) {
      const entry = id && this.entries.get(id);
      if (entry) this.refresh(entry);
    }
  }

  resetSession() {
    this.setPreview();
    this.setRooms([]);
    this.walls.resetSession();
    for (const entry of this.entries.values()) this.refresh(entry);
  }

  private refresh(entry: Entry, preservePage = false) {
    const { room, published } = entry;
    const preview = this.preview?.house === room.id ? this.preview : undefined;
    const proposal = preview?.proposal ?? published?.proposal;
    const fixtures = proposal ? showcaseKit(room.id, proposal.layout)!.fixtures : [0, 1, 2];
    for (const object of entry.props.children)
      object.visible = fixtures.includes(object.userData.exhibitFixture);
    const curated = preview || (published && !isStarter(published.revision));
    entry.wall =
      curated && proposal ? chooseExhibitWall(room, studioProposalColliders(room.id, proposal)) : 'rear';
    this.walls.setWall(room.id, entry.wall);
    entry.native = !curated || fixtures.length > 0;
    entry.pages = this.walls.setPublished(
      room.id,
      curated && proposal
        ? {
            title: proposal.title,
            description: proposal.description,
            art: preview ? undefined : entry.artwork,
          }
        : null,
    );
    if (!preservePage) entry.page = { type: entry.pages ? 'publication' : 'native', index: 0 };
    this.paint(entry);
  }

  private paint(entry: Entry) {
    if (entry.page.type === 'publication') this.walls.setPublishedPage(entry.room.id, entry.page.index);
    else this.walls.setSample(entry.room.id, entry.page.index);
  }

  private next(entry: Entry): Page {
    const { page, pages, native, room } = entry;
    if (page.type === 'publication') {
      if (page.index + 1 < pages) return { type: 'publication', index: page.index + 1 };
      return { type: native ? 'native' : 'publication', index: 0 };
    }
    if (page.index + 1 < SHOWCASE_EXHIBITS[room.id].states.length)
      return { type: 'native', index: page.index + 1 };
    return { type: pages ? 'publication' : 'native', index: 0 };
  }

  target(
    room: Room,
    feet: Vec3,
    eye: Vec3,
    lens: Vec3,
    dir: Vec3,
    solids: readonly Box[],
  ): AimTarget | undefined {
    const entry = this.entries.get(room.id)!;
    const hit = showcaseDisplayHit(room, feet, eye, lens, dir, solids, entry.wall);
    if (!hit) return;
    if (!entry.native && entry.pages < 2) return; // A single static label is already readable on the wall.
    const sample = SHOWCASE_EXHIBITS[room.id].states;
    const title =
      entry.page.type === 'native'
        ? sample[entry.page.index].title
        : ((this.preview?.house === room.id
            ? this.preview.proposal.title
            : entry.published?.proposal.title) ?? room.name);
    const next = this.next(entry);
    const caption = next.type === 'native' ? sample[next.index].label : 'Project notes ' + (next.index + 1);
    const native = entry.page.type === 'native';
    const action = native ? this.walls.sampleActionLabel(room.id) : undefined;
    const tab = native && hit.v >= 300 / 352 ? (Math.min(2, Math.floor(hit.u * 3)) as 0 | 1 | 2) : undefined;
    const illustration =
      action && hit.u >= 446 / 768 && hit.u <= 745 / 768 && hit.v >= 79 / 352 && hit.v <= 282 / 352;
    const hint =
      tab !== undefined
        ? 'Click · ' + sample[tab].label + '     E · ' + caption
        : illustration
          ? 'Click · ' + action + '     E · ' + caption
          : 'E or click · ' + caption + (action ? '     Shift+E · ' + action : '');
    return {
      kind: 'exhibit',
      id: room.id,
      title,
      detail: '',
      hint,
      exhibitPart: tab ?? (illustration ? 'illustration' : undefined),
    };
  }

  activate(target: AimTarget, click: boolean, alternate: boolean) {
    const entry = this.entries.get(target.id);
    if (!entry) return;
    if (
      entry.page.type === 'native' &&
      (alternate || (click && target.exhibitPart === 'illustration')) &&
      this.walls.sampleActionLabel(entry.room.id)
    ) {
      this.walls.trySample(entry.room.id);
      return;
    }
    entry.page =
      click && typeof target.exhibitPart === 'number'
        ? { type: 'native', index: target.exhibitPart }
        : this.next(entry);
    this.paint(entry);
  }
}
