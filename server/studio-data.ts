import { houseFor } from '../shared/map.ts';
import {
  STUDIO_COLORS,
  STUDIO_CAR_RECIPE,
  STUDIO_CRAFT_PARTS,
  STUDIO_DECOR,
  STUDIO_PARTS,
  STUDIO_SLOTS,
  STUDIO_LAYOUT_LIMIT,
  studioLayoutFits,
  validStudioProjectUrl,
  STUDIO_VEHICLE_RECIPES,
  type StudioCar,
  type StudioCraftPart,
  type StudioPartDesign,
  type StudioWorkshopInventory,
  type StudioPart,
  type StudioProposal,
  type StudioSlot,
  type StudioVehicleCategory,
} from '../shared/vibe-studio.ts';
import type { Door } from '../shared/types.ts';
import { BRAND_ROOMS, showcaseRoom, type ShowcaseRoomId } from '../shared/showcase.ts';
import { SHOWCASE_INTERIORS, SHOWCASE_STARTER_REVISION } from '../shared/showcase-interiors.ts';

export const PART_CAP = 30;
export const CAR_CAP = 16;
export const DESIGNED_PART_CAP = 32;
export const MATERIAL_CAP = 90;
export const LISTING_CAP = 48;
export const PRICE_CAP = 100_000;
export const IMAGE_BYTES = 160_000;
export const IMAGE_EDGE = 512;
export const VOTE_CAP = 512;
export const RENTAL_DAYS = 30;
export const DAY_MS = 86_400_000;

export interface StudioRevision {
  id: string;
  proposal: StudioProposal;
  image?: string;
}
export interface StudioSaveRoom {
  house: string;
  owner: string;
  status: 'draft' | 'submitted' | 'returned' | 'approved';
  note: string;
  draft?: StudioRevision;
  approved?: StudioRevision;
  keyHash?: string;
  partDrafts?: StudioPartDesign[];
  interactions: { slot: StudioSlot; votes: [string[], string[]] }[];
}
export interface StudioInventory {
  resident: string;
  parts: Record<StudioPart, number>;
  cars: StudioCar[];
  workshop?: StudioWorkshopInventory;
}
export type SavedListing = { id: string; seller: string; price: number } & (
  | { kind: 'part'; part: StudioPart; quantity: number }
  | { kind: 'car'; car: string }
  | { kind: 'component'; component: string }
  | { kind: 'rental'; house: string; days: number }
);
export interface SavedRental {
  house: string;
  owner: string;
  renter: string;
  expires: number;
}
export interface StudioSave {
  rooms: StudioSaveRoom[];
  /** Built-in project houses have no player owner. Their public visitor responses live separately. */
  showcaseResponses?: {
    house: ShowcaseRoomId; revision: string; slot: StudioSlot; votes: [string[],string[]];
  }[];
  inventory: StudioInventory[];
  listings: SavedListing[];
  rentals: SavedRental[];
}

export const emptyParts = () => ({ chassis: 0, engine: 0, transmission: 0, wheels: 0 });
export const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
export const integer = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number =>
  Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max;
export const id = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(value);
const prohibited = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
export const plain = (value: unknown, max: number, min = 0): value is string =>
  typeof value === 'string' && value.length <= max && value.trim().length >= min && !prohibited.test(value);
const unique = (values: unknown[]) => new Set(values).size === values.length;
const only = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every((key) => keys.includes(key));
export const validPart = (part: unknown): part is StudioPart =>
  typeof part === 'string' && Object.hasOwn(STUDIO_PARTS, part);
export const validSlot = (slot: unknown): slot is StudioSlot =>
  STUDIO_SLOTS.some((candidate) => candidate === slot);

export const validCraftPart = (part: unknown): part is StudioCraftPart =>
  typeof part === 'string' && Object.hasOwn(STUDIO_CRAFT_PARTS, part);
export const validVehicleCategory = (value: unknown): value is StudioVehicleCategory =>
  typeof value === 'string' && Object.hasOwn(STUDIO_VEHICLE_RECIPES, value);

export function validPartDesign(
  value: unknown,
  part: StudioCraftPart,
  category: StudioVehicleCategory,
): value is Omit<StudioPartDesign, 'id' | 'part' | 'category'> {
  return (
    record(value) &&
    only(value, ['label', 'variant', 'color']) &&
    plain(value.label, 24, 1) &&
    STUDIO_VEHICLE_RECIPES[category].parts[part].variants.some((variant) => variant === value.variant) &&
    STUDIO_COLORS.some((color) => color === value.color)
  );
}

function savedDesign(value: unknown): value is StudioPartDesign {
  if (!record(value) || !id(value.id) || !validCraftPart(value.part)) return false;
  const { id: _, part, category = 'car', ...design } = value;
  return validVehicleCategory(category) && validPartDesign(design, part, category);
}

export function carComponents(value: unknown, category: StudioVehicleCategory): value is StudioPartDesign[] {
  return (
    Array.isArray(value) &&
    value.length === STUDIO_CAR_RECIPE.length &&
    value.every(
      (part, index) =>
        savedDesign(part) && part.part === STUDIO_CAR_RECIPE[index] && (part.category ?? 'car') === category,
    ) &&
    unique(value.map(({ id }) => id))
  );
}

function validWorkshop(value: unknown): value is StudioWorkshopInventory {
  return (
    record(value) &&
    only(value, ['guides', 'material', 'components']) &&
    Array.isArray(value.guides) &&
    value.guides.every(validCraftPart) &&
    unique(value.guides) &&
    integer(value.material, 0, MATERIAL_CAP) &&
    Array.isArray(value.components) &&
    value.components.length <= DESIGNED_PART_CAP &&
    value.components.every(savedDesign) &&
    unique(value.components.map(({ id }) => id))
  );
}

export function validProposal(value: unknown): value is StudioProposal {
  if (
    !record(value) ||
    !only(value, ['title', 'description', 'projectUrl', 'decor', 'layout']) ||
    !plain(value.title, 48, 1) ||
    !plain(value.description, 240) ||
    (value.projectUrl !== undefined && !validStudioProjectUrl(value.projectUrl)) ||
    !Array.isArray(value.decor) ||
    value.decor.length > STUDIO_SLOTS.length ||
    (value.layout !== undefined &&
      (!Array.isArray(value.layout) || value.layout.length > STUDIO_LAYOUT_LIMIT || !value.layout.every(validLayoutPiece)))
  )
    return false;
  if (
    !value.decor.every((decor) => {
      if (
        !record(decor) ||
        !only(decor, ['slot', 'kind', 'color', 'label', 'app']) ||
        !validSlot(decor.slot) ||
        !STUDIO_DECOR.some((kind) => kind === decor.kind) ||
        !STUDIO_COLORS.some((color) => color === decor.color) ||
        !plain(decor.label, 36)
      )
        return false;
      if (decor.app === undefined) return true;
      const { app } = decor;
      if (decor.kind !== 'terminal' || !record(app) || !plain(app.text, 180, 1)) return false;
      if (app.kind === 'note' || app.kind === 'counter') return only(app, ['kind', 'text']);
      return (
        app.kind === 'poll' &&
        only(app, ['kind', 'text', 'options']) &&
        Array.isArray(app.options) &&
        app.options.length === 2 &&
        app.options.every((option) => plain(option, 30, 1)) &&
        app.options[0].trim().toLowerCase() !== app.options[1].trim().toLowerCase()
      );
    })
  )
    return false;
  return unique(value.decor.map(({ slot }) => slot));
}

function validLayoutPiece(value: unknown): boolean {
  if (!record(value) || !only(value, ['x', 'y', 'z', 'w', 'h', 'd', 'color'])) return false;
  const measured = (n: unknown, min: number) =>
    typeof n === 'number' && Number.isFinite(n) && n >= min && n <= 60 &&
    Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
  return (
    measured(value.x, -60) && measured(value.y, 0) && measured(value.z, -60) &&
    measured(value.w, 0.1) && measured(value.h, 0.1) && measured(value.d, 0.1) &&
    typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color)
  );
}

function validRevision(value: unknown, house: string): value is StudioRevision {
  return (
    record(value) &&
    only(value, ['id', 'proposal', 'image']) &&
    id(value.id) &&
    validProposal(value.proposal) &&
    (!value.proposal.layout || studioLayoutFits(house, value.proposal.layout)) &&
    (value.image === undefined ||
      (typeof value.image === 'string' &&
        value.image.length >= 44 &&
        value.image.length <= Math.ceil(IMAGE_BYTES / 3) * 4 &&
        value.image.startsWith('iVBORw0KGgo') &&
        value.image.length % 4 === 0 &&
        /^[a-zA-Z0-9+/]+={0,2}$/.test(value.image)))
  );
}

export function validStudioSave(
  value: unknown,
  residents: Set<string>,
  doors: Pick<Door, 'id' | 'owner'>[],
): value is StudioSave {
  if (
    !record(value) ||
    !only(value, ['rooms', 'inventory', 'listings', 'rentals', 'showcaseResponses']) ||
    !Array.isArray(value.rooms) ||
    !Array.isArray(value.inventory) ||
    value.inventory.length > residents.size ||
    !Array.isArray(value.listings) ||
    value.listings.length > LISTING_CAP ||
    !Array.isArray(value.rentals)
  )
    return false;
  const ownsHouse = (house: unknown, owner: unknown) =>
    typeof house === 'string' &&
    typeof owner === 'string' &&
    !!houseFor(house) &&
    residents.has(owner) &&
    doors.some((door) => door.id === house && door.owner === owner);
  const known = (candidate: unknown): candidate is string =>
    typeof candidate === 'string' && residents.has(candidate);
  if (value.showcaseResponses !== undefined) {
    const records = value.showcaseResponses;
    if (!Array.isArray(records) || records.length > BRAND_ROOMS.length * STUDIO_SLOTS.length ||
      !records.every((entry) => {
        if (!record(entry) || !only(entry, ['house', 'revision', 'slot', 'votes']) ||
          typeof entry.house !== 'string' || !validSlot(entry.slot) || !id(entry.revision) ||
          !Array.isArray(entry.votes) || entry.votes.length !== 2 ||
          !entry.votes.every((group) => Array.isArray(group) && group.length <= VOTE_CAP && group.every(known))) return false;
        const project = showcaseRoom(entry.house);
        if (!project) return false;
        const voters = entry.votes.flat();
        if (voters.length > VOTE_CAP || !unique(voters)) return false;
        // An older starter revision can be restored and rotated out without invalidating a world save.
        if (entry.revision !== SHOWCASE_STARTER_REVISION) return true;
        const app = SHOWCASE_INTERIORS[project.id].decor.find(({ slot }) => slot === entry.slot)?.app;
        return app?.kind === 'poll' || (app?.kind === 'counter' && entry.votes[1].length === 0);
      }) || !unique(records.map(({house, slot}) => house + ':' + slot))) return false;
  }
  const { rooms, inventory, listings, rentals } = value;
  if (
    !rooms.every((room) => {
      if (
        !record(room) ||
        !only(room, [
          'house',
          'owner',
          'status',
          'note',
          'draft',
          'approved',
          'keyHash',
          'interactions',
          'partDrafts',
        ]) ||
        !(ownsHouse(room.house, room.owner) ||
          (typeof room.house === 'string' && showcaseRoom(room.house) && typeof room.owner === 'string' && residents.has(room.owner))) ||
        typeof room.status !== 'string' ||
        !['draft', 'submitted', 'returned', 'approved'].includes(room.status) ||
        !plain(room.note, 180) ||
        (room.keyHash !== undefined &&
          (typeof room.keyHash !== 'string' || !/^[a-f0-9]{64}$/.test(room.keyHash))) ||
        (room.draft !== undefined && !validRevision(room.draft, room.house as string)) ||
        (room.approved !== undefined && !validRevision(room.approved, room.house as string)) ||
        (room.partDrafts !== undefined &&
          (!Array.isArray(room.partDrafts) ||
            room.partDrafts.length > STUDIO_CAR_RECIPE.length * Object.keys(STUDIO_VEHICLE_RECIPES).length ||
            !room.partDrafts.every(savedDesign) ||
            !unique(room.partDrafts.map(({ category, part }) => `${category ?? 'car'}:${part}`)) ||
            !unique(room.partDrafts.map(({ id }) => id)))) ||
        ((room.status === 'submitted' || room.status === 'returned') && !room.draft) ||
        (room.status === 'approved' && (!room.approved || room.draft)) ||
        !Array.isArray(room.interactions) ||
        room.interactions.length > STUDIO_SLOTS.length
      )
        return false;
      const props = (room.approved as StudioRevision | undefined)?.proposal.decor ?? [];
      return (
        room.interactions.every((entry) => {
          if (
            !record(entry) ||
            !only(entry, ['slot', 'votes']) ||
            !Array.isArray(entry.votes) ||
            entry.votes.length !== 2 ||
            !entry.votes.every((ids) => Array.isArray(ids) && ids.length <= VOTE_CAP && ids.every(known))
          )
            return false;
          const app = props.find(({ slot }) => slot === entry.slot)?.app;
          const visitors = entry.votes.flat();
          return (
            !!app &&
            app.kind !== 'note' &&
            (app.kind === 'poll' || entry.votes[1].length === 0) &&
            visitors.length <= VOTE_CAP &&
            unique(visitors)
          );
        }) && unique(room.interactions.map(({ slot }) => slot))
      );
    }) ||
    !unique(rooms.map(({ house }) => house)) ||
    !unique(rooms.flatMap(({ keyHash }) => (keyHash ? [keyHash] : [])))
  )
    return false;
  if (
    !inventory.every(
      (entry) =>
        record(entry) &&
        only(entry, ['resident', 'parts', 'cars', 'workshop']) &&
        known(entry.resident) &&
        record(entry.parts) &&
        only(entry.parts, Object.keys(STUDIO_PARTS)) &&
        Object.keys(STUDIO_PARTS).every((part) =>
          integer((entry.parts as Record<string, unknown>)[part], 0, PART_CAP),
        ) &&
        Array.isArray(entry.cars) &&
        entry.cars.length <= CAR_CAP &&
        (entry.workshop === undefined || validWorkshop(entry.workshop)) &&
        entry.cars.every(
          (car) =>
            record(car) &&
            only(car, ['id', 'name', 'category', 'components']) &&
            id(car.id) &&
            plain(car.name, 36, 1) &&
            (car.category === undefined || validVehicleCategory(car.category)) &&
            (car.components === undefined
              ? (car.category ?? 'car') === 'car'
              : carComponents(car.components, car.category ?? 'car')),
        ),
    ) ||
    !unique(inventory.map(({ resident }) => resident)) ||
    !unique(inventory.flatMap(({ cars }) => cars.map(({ id }: StudioCar) => id))) ||
    !unique(
      inventory.flatMap(({ workshop, cars }) =>
        [
          ...(workshop?.components ?? []),
          ...cars.flatMap(({ components }: StudioCar) => components ?? []),
        ].map(({ id }) => id),
      ),
    )
  )
    return false;
  if (
    !rentals.every(
      (rental) =>
        record(rental) &&
        only(rental, ['house', 'owner', 'renter', 'expires']) &&
        ownsHouse(rental.house, rental.owner) &&
        known(rental.renter) &&
        rental.renter !== rental.owner &&
        integer(rental.expires, 0),
    ) ||
    !unique(rentals.map(({ house }) => house))
  )
    return false;
  if (
    !listings.every((listing) => {
      if (
        !record(listing) ||
        !id(listing.id) ||
        !known(listing.seller) ||
        !integer(listing.price, 1, PRICE_CAP)
      )
        return false;
      if (listing.kind === 'rental')
        return (
          only(listing, ['id', 'seller', 'price', 'kind', 'house', 'days']) &&
          ownsHouse(listing.house, listing.seller) &&
          integer(listing.days, 1, RENTAL_DAYS)
        );
      const stock: StudioInventory | undefined = inventory.find(
        ({ resident }) => resident === listing.seller,
      );
      if (listing.kind === 'part')
        return (
          only(listing, ['id', 'seller', 'price', 'kind', 'part', 'quantity']) &&
          !!stock &&
          validPart(listing.part) &&
          integer(listing.quantity, 1, stock.parts[listing.part])
        );
      if (listing.kind === 'component')
        return (
          only(listing, ['id', 'seller', 'price', 'kind', 'component']) &&
          !!stock?.workshop?.components.some(({ id }) => id === listing.component)
        );
      return (
        listing.kind === 'car' &&
        only(listing, ['id', 'seller', 'price', 'kind', 'car']) &&
        !!stock?.cars.some(({ id }) => id === listing.car)
      );
    })
  )
    return false;
  return (
    unique(listings.map(({ id }) => id)) &&
    unique(
      listings.map(
        (listing) =>
          listing.seller +
          ':' +
          listing.kind +
          ':' +
          (listing.part ?? listing.car ?? listing.house ?? listing.component),
      ),
    )
  );
}
