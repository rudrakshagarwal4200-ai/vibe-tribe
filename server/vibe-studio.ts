import { createHash } from 'node:crypto';
import { RESIDENT_HOMES, fixtureFits, homeSolids } from '../shared/resident-interiors.ts';
import { canEnterHouse, houseContains, houseFor } from '../shared/map.ts';
import { BRAND_ROOMS, showcaseRoom } from '../shared/showcase.ts';
import { SHOWCASE_INTERIORS, SHOWCASE_STARTER_REVISION } from '../shared/showcase-interiors.ts';
import { atVenue } from '../shared/island-venues.ts';
import type { Player } from '../shared/types.ts';
import {
  STUDIO_PARTS,
  STUDIO_CRAFT_PARTS,
  STUDIO_MATERIAL_PRICE,
  STUDIO_VEHICLE_RECIPES,
  studioPlacement,
  studioProposalColliders,
  studioLayoutFits,
  type StudioClientMessage,
  type StudioCraftPart,
  type StudioPartDesign,
  type StudioWorkshopInventory,
  type StudioListing,
  type StudioPart,
  type StudioProposal,
  type StudioRoom,
  type StudioServerMessage,
  type StudioView,
  type StudioVehicleCategory,
} from '../shared/vibe-studio.ts';
import type { Game } from './game.ts';
import { overlaps } from '../shared/movement.ts';
import { PLAYER_HEIGHT } from '../shared/catalog.ts';
import { randomToken } from './security.ts';
import {
  CAR_CAP,
  DESIGNED_PART_CAP,
  MATERIAL_CAP,
  DAY_MS,
  LISTING_CAP,
  PART_CAP,
  PRICE_CAP,
  RENTAL_DAYS,
  VOTE_CAP,
  emptyParts,
  id,
  integer,
  plain,
  record,
  validPart,
  validProposal,
  carComponents,
  validCraftPart,
  validPartDesign,
  validVehicleCategory,
  validSlot,
  type SavedListing,
  type StudioInventory,
  type StudioSave,
  type StudioSaveRoom,
} from './studio-data.ts';

const parts = Object.keys(STUDIO_PARTS) as StudioPart[];
const emptyWorkshop = (): StudioWorkshopInventory => ({ guides: [], material: 0, components: [] });
const keyHash = (key: string) => createHash('sha256').update(key).digest('hex');
function listingKey(listing: SavedListing): string {
  switch (listing.kind) {
    case 'part':
      return listing.part;
    case 'car':
      return listing.car;
    case 'component':
      return listing.component;
    case 'rental':
      return listing.house;
  }
}
type Result = Extract<StudioServerMessage, { type: 'studio-result' }>;
type Wallet = { money: number };

export class StudioError extends Error {}

export class VibeStudio {
  private data: StudioSave;
  private wallets?: Map<Wallet, number>;
  private revision = new Map<string, number>();

  constructor(
    private game: Game,
    saved?: StudioSave,
  ) {
    this.data = structuredClone(saved ?? { rooms: [], inventory: [], listings: [], rentals: [] });
    this.syncRentals();
    this.syncLayout();
  }

  private syncLayout(): void {
    if (!this.game.options.vibeTribe) return;
    const rooms = new Map(this.publishedRooms().map(({ house, proposal }) => [house, studioProposalColliders(house, proposal)]));
    this.game.setStudioLayout([
      ...RESIDENT_HOMES.flatMap((plan) => homeSolids(plan, rooms.get(plan.building.id) ?? [])),
      ...Array.from(rooms.values()).flat(),
    ]);
  }

  export(): StudioSave {
    return this.data;
  }

  ownsCar(resident: string, car: string): boolean {
    return this.vehicleCategory(resident, car) === 'car';
  }

  vehicleCategory(resident: string, id: string): StudioVehicleCategory | undefined {
    const vehicle = this.data.inventory
      .find((entry) => entry.resident === resident)
      ?.cars.find((item) => item.id === id);
    return vehicle ? (vehicle.category ?? 'car') : undefined;
  }

  hasVehicleCategory(resident: string, category: StudioVehicleCategory): boolean {
    return !!this.data.inventory
      .find((entry) => entry.resident === resident)
      ?.cars.some((item) => (item.category ?? 'car') === category);
  }

  syncRentals(): void {
    if (!this.game.options.vibeTribe) return;
    for (const door of this.game.doors) {
      if (!houseFor(door.id)) continue;
      const rental = this.data.rentals.find((entry) => entry.house === door.id && entry.owner === door.owner);
      door.renter = rental?.renter ?? null;
      door.rentedUntil = rental?.expires ?? 0;
    }
  }

  releaseHouse(house: string): void {
    if (!houseFor(house)) return;
    this.data.rooms = this.data.rooms.filter((room) => room.house !== house);
    this.data.listings = this.data.listings.filter((item) => item.kind !== 'rental' || item.house !== house);
    this.data.rentals = this.data.rentals.filter((rental) => rental.house !== house);
    this.syncRentals();
    this.syncLayout();
    if (this.game.options.vibeTribe) this.update();
  }

  private showcaseCurator(resident: string): boolean {
    return Boolean(this.game.options.vibeTribe && this.game.options.adminProfileId === resident &&
      [...this.game.profiles.values()].some((profile) => profile.id === resident && profile.account));
  }

  canEditRoom(resident: string, house: string): boolean {
    return showcaseRoom(house)
      ? this.showcaseCurator(resident)
      : Boolean(houseFor(house) && this.game.doors.some((door) => door.id === house && door.owner === resident));
  }

  private owner(resident: string, house: unknown): string {
    if (typeof house !== 'string' || !this.canEditRoom(resident, house))
      throw new StudioError('Only the property owner can use this studio.');
    return house;
  }

  private homeOwner(resident: string, target: unknown): string {
    const house = this.owner(resident, target);
    if (!houseFor(house)) throw new StudioError('This action requires an owned residence.');
    return house;
  }

  private room(house: string): StudioSaveRoom | undefined {
    return this.data.rooms.find((room) => room.house === house);
  }

  private createRoom(house: string, owner: string): StudioSaveRoom {
    let room = this.room(house);
    if (!room) {
      room = { house, owner, status: 'draft', note: '', interactions: [] };
      this.data.rooms.push(room);
    } else if (room.owner !== owner && showcaseRoom(house)) {
      room.owner = owner;
      delete room.keyHash;
    }
    return room;
  }

  ownedDraft(resident: string, target: unknown) {
    const house = this.owner(resident, target);
    const room = this.room(house);
    const { partDrafts: _, ...workspace } = this.workspaceFor(house, resident);
    return {
      ...workspace,
      house,
      proposal: room?.draft?.proposal ?? null,
      published: this.published(house) ?? null,
    };
  }

  private workspace(resident: string) {
    const door = this.game.doors.find((candidate) => candidate.owner === resident && houseFor(candidate.id));
    return door ? this.workspaceFor(door.id, resident) : null;
  }

  private workspaceFor(house: string, resident: string) {
    const room = this.room(house);
    const project = showcaseRoom(house);
    const draft = room?.draft?.proposal ?? this.published(house)?.proposal ?? null;
    return {
      house,
      houseName: project?.name ?? houseFor(house)!.name,
      draft,
      status: room?.draft ? room.status : draft ? ('approved' as const) : ('draft' as const),
      note: room?.note ?? '',
      hasImage: Boolean(room?.draft?.image ?? room?.approved?.image),
      hasApiKey: room?.owner === resident && !!room?.keyHash,
      partDrafts: room?.partDrafts ?? [],
    };
  }

  private roomView(room: StudioSaveRoom, approved: boolean): StudioRoom | undefined {
    const revision = approved ? room.approved : room.draft;
    if (!revision) return undefined;
    const project = showcaseRoom(room.house);
    return {
      house: room.house,
      houseName: project?.name ?? houseFor(room.house)!.name,
      ownerName: project ? 'Brand Showcase' : this.game.contractName(room.owner),
      revision: revision.id,
      proposal: revision.proposal,
      ...(approved ? { profileUrl: `/profile.html?room=${encodeURIComponent(room.house)}` } : {}),
      ...(revision.image ? { hasImage: true } : {}),
      ...(approved && revision.image ? { imageUrl: `/api/studio/profiles/${room.house}/image` } : {}),
    };
  }

  published(house: string): StudioRoom | undefined {
    const room = this.room(house);
    if (room?.approved) return this.roomView(room, true);
    const project = this.game.options.vibeTribe && showcaseRoom(house);
    const proposal = project && SHOWCASE_INTERIORS[project.id];
    if (!project || !proposal) return;
    return {
      house, houseName: project.name, ownerName: 'Brand Showcase',
      revision: SHOWCASE_STARTER_REVISION, proposal: { ...proposal, projectUrl: project.url }, profileUrl: `/profile.html?room=${encodeURIComponent(house)}`,
    };
  }

  private publishedRooms(): StudioRoom[] {
    const normal = this.data.rooms.flatMap((room) => showcaseRoom(room.house) ? [] : this.roomView(room, true) ?? []);
    return this.game.options.vibeTribe
      ? [...normal, ...BRAND_ROOMS.flatMap(({ id }) => this.published(id) ?? [])]
      : normal;
  }

  image(house: string) {
    return this.room(house)?.approved?.image;
  }

  draftImage(house: string, owner: boolean) {
    const room = this.room(house);
    return owner
      ? (room?.draft?.image ?? room?.approved?.image)
      : room?.status === 'submitted'
        ? room.draft?.image
        : undefined;
  }

  keyOwner(key: string): { resident: string; house: string } | undefined {
    if (!/^vt_[a-f0-9]{64}$/.test(key)) return undefined;
    const digest = keyHash(key);
    const room = this.data.rooms.find((entry) => entry.keyHash === digest);
    return room && this.canEditRoom(room.owner, room.house) ? { resident: room.owner, house: room.house } : undefined;
  }

  view(resident: string): StudioView {
    const stock = this.data.inventory.find((entry) => entry.resident === resident);
    const rentals = this.data.rentals.filter((entry) => entry.expires > this.game.now());
    const listings = this.data.listings.flatMap((listing): StudioListing[] => {
      const shop = this.data.rooms.find((room) => room.owner === listing.seller && houseFor(room.house))?.approved?.proposal.title;
      const base = {
        id: listing.id,
        price: listing.price,
        sellerName: this.game.contractName(listing.seller),
        own: listing.seller === resident,
        ...(shop ? { shopName: shop } : {}),
      };
      if (listing.kind === 'part')
        return [{ ...base, kind: 'part', part: listing.part, quantity: listing.quantity }];
      if (listing.kind === 'rental')
        return [
          {
            ...base,
            kind: 'rental',
            house: listing.house,
            houseName: houseFor(listing.house)!.name,
            days: listing.days,
          },
        ];
      const seller = this.data.inventory.find((entry) => entry.resident === listing.seller);
      if (listing.kind === 'component') {
        const component = seller?.workshop?.components.find(({ id }) => id === listing.component);
        return component ? [{ ...base, kind: 'component', component }] : [];
      }
      const car = seller?.cars.find((car) => car.id === listing.car);
      return car ? [{ ...base, kind: 'car', car }] : [];
    });
    return {
      rooms: this.publishedRooms(),
      owned: this.workspace(resident),
      ...(this.showcaseCurator(resident) ? { showcase: BRAND_ROOMS.map(({ id }) => this.workspaceFor(id, resident)) } : {}),
      review: this.game.players.get(resident)?.admin
        ? this.data.rooms.flatMap((room) =>
            room.status === 'submitted' ? (this.roomView(room, false) ?? []) : [],
          )
        : [],
      rentals: rentals.map((rental) => ({
        house: rental.house,
        houseName: houseFor(rental.house)!.name,
        ownerName: this.game.contractName(rental.owner),
        renterName: this.game.contractName(rental.renter),
        expires: rental.expires,
      })),
      listings,
      inventory: {
        parts: stock?.parts ?? emptyParts(),
        cars: stock?.cars ?? [],
        workshop: stock?.workshop ?? emptyWorkshop(),
      },
      mcpConfigured: !!this.game.options.studioMcpEndpoints?.trim(),
    };
  }

  send(resident: string): void {
    this.game.onEvent({ type: 'studio-state', studio: this.view(resident) }, resident);
  }

  private update(resident?: string): void {
    for (const player of this.game.players.values())
      if (!resident || resident === player.id || player.admin) this.send(player.id);
  }

  private transact<T>(run: () => T): T {
    const before = this.data;
    this.data = structuredClone(before);
    const wallets = (this.wallets = new Map());
    let result: T;
    try {
      result = run();
      try {
        this.game.onHouseClaim();
      } catch {
        throw new StudioError('Could not save the change. Try again.');
      }
    } catch (error) {
      this.data = before;
      for (const [wallet, prior] of wallets) wallet.money = prior;
      throw error;
    } finally {
      this.wallets = undefined;
    }
    return result;
  }

  private stock(resident: string): StudioInventory {
    let entry = this.data.inventory.find((entry) => entry.resident === resident);
    if (!entry) {
      entry = { resident, parts: emptyParts(), cars: [] };
      this.data.inventory.push(entry);
    }
    return entry;
  }

  private wallet(resident: string) {
    const profile = [...this.game.profiles.values()].find((entry) => entry.id === resident);
    const live = this.game.players.get(resident);
    if (!profile) throw new StudioError('This resident account is unavailable.');
    return { profile, live };
  }

  private balance(resident: string, change: number): void {
    const { profile, live } = this.wallet(resident);
    const next = (live ?? profile).money + change;
    if (!Number.isSafeInteger(next) || next < 0) throw new StudioError('You cannot afford this purchase.');
    if (next > 1e9) throw new StudioError('The seller cannot receive this payment.');
    for (const wallet of live ? [live, profile] : [profile]) {
      this.wallets!.set(wallet, wallet.money);
      wallet.money = next;
    }
  }

  generationTicket(resident: string, target: unknown) {
    const house = this.owner(resident, target);
    return { house, version: this.revision.get(house) ?? 0, current: this.workspaceFor(house, resident).draft ?? undefined };
  }

  partGenerationTicket(resident: string, target: unknown, part: unknown, category: unknown = 'car') {
    const house = this.homeOwner(resident, target);
    if (!validVehicleCategory(category)) throw new StudioError('Choose a vehicle category.');
    const workshop = this.data.inventory.find((entry) => entry.resident === resident)?.workshop;
    if (!validCraftPart(part) || !workshop?.guides.includes(part))
      throw new StudioError('Buy the guidebook for this component first.');
    return { house, part, category };
  }

  savePartDesign(
    resident: string,
    target: unknown,
    part: StudioCraftPart,
    proposal: unknown,
    category: StudioVehicleCategory = 'car',
  ): StudioPartDesign {
    const { house } = this.partGenerationTicket(resident, target, part, category);
    if (!validPartDesign(proposal, part, category))
      throw new StudioError('Use the available styles in the component guidebook.');
    const design = { ...structuredClone(proposal), part, category, id: crypto.randomUUID() };
    this.transact(() => {
      const room = this.createRoom(house, resident);
      room.partDrafts = [
        ...(room.partDrafts ?? []).filter(
          (draft) => draft.part !== part || (draft.category ?? 'car') !== category,
        ),
        design,
      ];
    });
    this.send(resident);
    return design;
  }

  saveDraft(
    resident: string,
    target: unknown,
    proposal: unknown,
    options: { expectedVersion?: number; image?: string; forReview?: boolean } = {},
  ): void {
    const house = this.owner(resident, target);
    if (!validProposal(proposal))
      throw new StudioError('Use the room template and approved props and app types.');
    if (proposal.layout && !studioLayoutFits(house, proposal.layout))
      throw new StudioError('Keep each layout block inside the shell and clear of the entrance.');
    const current = this.revision.get(house) ?? 0;
    if (options.expectedVersion !== undefined && options.expectedVersion !== current)
      throw new StudioError('A newer draft was saved. Generate again to replace it.');
    const saved = this.room(house);
    const image = options.image ?? saved?.draft?.image ?? saved?.approved?.image;
    if (
      options.forReview && saved?.status === 'submitted' && saved.draft?.image === image &&
      JSON.stringify(saved.draft?.proposal) === JSON.stringify(proposal)
    ) return;
    this.transact(() => {
      const room = this.createRoom(house, resident);
      room.draft = {
        id: crypto.randomUUID(),
        proposal: structuredClone(proposal),
        ...(image ? { image } : {}),
      };
      room.status = options.forReview ? 'submitted' : 'draft';
      room.note = '';
    });
    this.revision.set(house, current + 1);
    this.update(resident);
    if (options.forReview) this.notifyReview(house);
  }

  submit(resident: string, target: unknown): void {
    const house = this.owner(resident, target);
    const room = this.room(house);
    if (!room?.draft) throw new StudioError('Save a private draft first.');
    if (room.status === 'submitted') return;
    this.transact(() => {
      const current = this.room(house)!;
      current.status = 'submitted';
      current.note = '';
    });
    this.revision.set(house, (this.revision.get(house) ?? 0) + 1);
    this.update(resident);
    this.notifyReview(house);
  }

  private notifyReview(house: string): void {
    const admin = this.game.options.adminProfileId;
    const name = showcaseRoom(house)?.name ?? houseFor(house)?.name ?? house;
    if (admin && this.game.players.get(admin)?.admin)
      this.game.onEvent({
        type: 'notice',
        tone: 'info',
        text: 'New room changes for ' + name + ' are awaiting your approval in Room Studio.',
      }, admin);
  }

  private review(player: Player, target: unknown, revision: unknown, approve: unknown, note: unknown) {
    const room = typeof target === 'string' ? this.room(target) : undefined;
    if (
      !player.admin ||
      !room?.draft ||
      room.status !== 'submitted' ||
      typeof approve !== 'boolean' ||
      (note !== undefined && !plain(note, 180))
    )
      throw new StudioError('Choose a submitted room from the admin review queue.');
    if (room.draft.id !== revision)
      throw new StudioError('The room has a newer draft. Review that revision before deciding.');
    if (approve) {
      const boxes = studioProposalColliders(room.house, room.draft.proposal);
      const plan = RESIDENT_HOMES.find((home) => home.building.id === room.house);
      // Removing a published item can bring a starter fixture back into the room.
      // Only newly occupied starter volumes need the same player-safety check as custom objects.
      const previous = room.approved ? studioProposalColliders(room.house, room.approved.proposal) : [];
      const restored = plan?.fixtures.filter((f) => !fixtureFits(f, previous) && fixtureFits(f, boxes)).flatMap((f) => f.boxes) ?? [];
      const occupied = [...boxes, ...restored];
      if ([...this.game.players.values()].some((player) =>
        occupied.some((box) => overlaps(player, box, player.crouch ? 1.15 : PLAYER_HEIGHT)),
      )) throw new StudioError('A resident is standing where this layout places a block.');
    }
    this.transact(() => {
      const current = this.room(room.house)!;
      if (approve) {
        current.approved = current.draft!;
        delete current.draft;
        current.interactions = [];
        if (this.data.showcaseResponses)
          this.data.showcaseResponses = this.data.showcaseResponses.filter((entry) => entry.house !== current.house);
      }
      current.status = approve ? 'approved' : 'returned';
      current.note = typeof note === 'string' ? note : '';
    });
    this.revision.set(room.house, (this.revision.get(room.house) ?? 0) + 1);
    if (approve) this.syncLayout();
    this.update(approve ? undefined : room.owner);
  }

  private offer(resident: string, item: SavedListing): void {
    if (
      this.game.options.vibeTribe &&
      this.game.options.requireSellerPass &&
      !this.game.economy.hasSellerPass(resident)
    )
      throw new StudioError('Apply for a seller pass in person at City Hall.');
    if (
      this.data.listings.length >= LISTING_CAP ||
      this.data.listings.filter(({ seller }) => seller === resident).length >= 8
    )
      throw new StudioError('The listing limit has been reached.');
    if (
      this.data.listings.some(
        (other) =>
          other.seller === resident && other.kind === item.kind && listingKey(other) === listingKey(item),
      )
    )
      throw new StudioError('This item already has a listing.');
    this.data.listings.push(item);
  }

  private market(player: Player, msg: StudioClientMessage): string {
    const resident = player.id;
    const economyRecipients = new Set<string>();
    let result = 'Market updated.';
    this.transact(() => {
      switch (msg.action) {
        case 'buy-parts': {
          if (!validPart(msg.part) || !integer(msg.quantity, 1, 10))
            throw new StudioError('Choose one to ten parts.');
          const stock = this.stock(resident);
          if (stock.parts[msg.part] + msg.quantity > PART_CAP)
            throw new StudioError('This part bin is full.');
          this.balance(resident, -STUDIO_PARTS[msg.part].price * msg.quantity);
          economyRecipients.add(resident);
          stock.parts[msg.part] += msg.quantity;
          result = 'Parts added to your inventory.';
          break;
        }
        case 'buy-guide': {
          if (!validCraftPart(msg.part)) throw new StudioError('Choose a component guidebook.');
          const stock = this.stock(resident);
          const workshop = (stock.workshop ??= emptyWorkshop());
          if (workshop.guides.includes(msg.part)) throw new StudioError('You already own this guidebook.');
          this.balance(resident, -STUDIO_CRAFT_PARTS[msg.part].guidePrice);
          economyRecipients.add(resident);
          workshop.guides.push(msg.part);
          result = 'Guidebook added to your workshop.';
          break;
        }
        case 'buy-material': {
          if (!integer(msg.quantity, 1, 20)) throw new StudioError('Choose one to twenty units of material.');
          const stock = this.stock(resident);
          const workshop = (stock.workshop ??= emptyWorkshop());
          if (workshop.material + msg.quantity > MATERIAL_CAP)
            throw new StudioError('Your materials bin is full.');
          this.balance(resident, -STUDIO_MATERIAL_PRICE * msg.quantity);
          economyRecipients.add(resident);
          workshop.material += msg.quantity;
          result = 'Material added to your workshop.';
          break;
        }
        case 'craft-part': {
          const house = this.homeOwner(resident, msg.house);
          const design = this.room(house)?.partDrafts?.find(({ id }) => id === msg.designId);
          const workshop = this.stock(resident).workshop;
          if (!design || !workshop?.guides.includes(design.part))
            throw new StudioError('Choose a design from your workshop.');
          const { materialCost } = STUDIO_CRAFT_PARTS[design.part];
          if (workshop.material < materialCost)
            throw new StudioError('Buy the materials required by this guidebook.');
          if (workshop.components.length >= DESIGNED_PART_CAP)
            throw new StudioError('Your component bin is full.');
          workshop.material -= materialCost;
          workshop.components.push({ ...design, id: crypto.randomUUID() });
          result = `${design.label} crafted and added to your workshop.`;
          break;
        }
        case 'craft-car': {
          this.homeOwner(resident, msg.house);
          const category = msg.category === undefined ? 'car' : msg.category;
          if (!validVehicleCategory(category)) throw new StudioError('Choose a vehicle category.');
          if (!plain(msg.name, 36, 1)) throw new StudioError('Enter a vehicle name of up to 36 characters.');
          const stock = this.stock(resident);
          if (stock.cars.length >= CAR_CAP) throw new StudioError('Your garage is full.');
          if (msg.components !== undefined) {
            const workshop = stock.workshop;
            const components =
              workshop && Array.isArray(msg.components) && msg.components.length === 4
                ? msg.components.map((id) => workshop.components.find((part) => part.id === id))
                : undefined;
            if (!workshop || !carComponents(components, category))
              throw new StudioError(
                `Choose one compatible component for each ${STUDIO_VEHICLE_RECIPES[category].name.toLowerCase()} recipe slot.`,
              );
            if (
              this.data.listings.some(
                (listing) =>
                  listing.kind === 'component' &&
                  listing.seller === resident &&
                  components.some(({ id }) => id === listing.component),
              )
            )
              throw new StudioError('Cancel any listings for these components before assembly.');
            workshop.components = workshop.components.filter((part) => !components.includes(part));
            stock.cars.push({ id: crypto.randomUUID(), name: msg.name.trim(), category, components });
            if (category === 'shuttle') economyRecipients.add(resident);
          } else {
            if (category !== 'car') throw new StudioError('Select crafted parts for this vehicle.');
            if (parts.some((part) => stock.parts[part] <= this.reservedParts(resident, part)))
              throw new StudioError(
                'Keep an unlisted chassis, engine, transmission and wheel set in your inventory.',
              );
            for (const part of parts) stock.parts[part]--;
            stock.cars.push({ id: crypto.randomUUID(), name: msg.name.trim() });
          }
          result = `${STUDIO_VEHICLE_RECIPES[category].name} assembled and added to your garage.`;
          break;
        }
        case 'list-item': {
          if (!record(msg.item) || !integer(msg.price, 1, PRICE_CAP))
            throw new StudioError('Choose an item and a valid price.');
          const base = { id: crypto.randomUUID(), seller: resident, price: msg.price };
          const stock = this.stock(resident);
          const item = msg.item;
          if (
            item.kind === 'part' &&
            validPart(item.part) &&
            integer(msg.quantity, 1, stock.parts[item.part])
          )
            this.offer(resident, { ...base, kind: 'part', part: item.part, quantity: msg.quantity });
          else if (item.kind === 'car' && id(item.car) && stock.cars.some((car) => car.id === item.car))
            this.offer(resident, { ...base, kind: 'car', car: item.car });
          else if (
            item.kind === 'component' &&
            id(item.component) &&
            stock.workshop?.components.some(({ id }) => id === item.component)
          )
            this.offer(resident, { ...base, kind: 'component', component: item.component });
          else throw new StudioError('You do not have the requested stock.');
          result = 'Listing posted to the district market.';
          break;
        }
        case 'list-rental': {
          const house = this.homeOwner(resident, msg.house);
          if (!integer(msg.price, 1, PRICE_CAP) || !integer(msg.days, 1, RENTAL_DAYS))
            throw new StudioError('Choose a rental price and a term of one to thirty days.');
          if (this.data.rentals.some((entry) => entry.house === house && entry.expires > this.game.now()))
            throw new StudioError('This property is already rented.');
          this.offer(resident, {
            id: crypto.randomUUID(),
            seller: resident,
            kind: 'rental',
            house,
            price: msg.price,
            days: msg.days,
          });
          result = 'Rental offer posted.';
          break;
        }
        case 'cancel-listing':
        case 'buy-listing': {
          const index = this.data.listings.findIndex(({ id }) => id === msg.listing);
          const listing = this.data.listings[index];
          if (!listing) throw new StudioError('This listing is no longer available.');
          if (msg.action === 'cancel-listing') {
            if (listing.seller !== resident) throw new StudioError('Only the seller can cancel a listing.');
            result = 'Listing removed.';
          } else {
            if (listing.seller === resident) throw new StudioError('Choose another resident’s listing.');
            this.buy(resident, listing);
            economyRecipients.add(resident);
            economyRecipients.add(listing.seller);
            result =
              listing.kind === 'rental'
                ? 'Rental paid. You can enter the property until the term ends.'
                : 'Purchase completed.';
          }
          this.data.listings.splice(index, 1);
          break;
        }
      }
    });
    this.syncRentals();
    for (const recipient of economyRecipients) {
      if (this.game.players.has(recipient)) this.game.economy.send(recipient);
    }
    this.update(
      ['buy-parts', 'buy-guide', 'buy-material', 'craft-part', 'craft-car'].includes(msg.action)
        ? resident
        : undefined,
    );
    return result;
  }

  private reservedParts(resident: string, part: StudioPart): number {
    return this.data.listings.reduce(
      (total, item) =>
        total + (item.kind === 'part' && item.seller === resident && item.part === part ? item.quantity : 0),
      0,
    );
  }

  private buy(resident: string, listing: SavedListing) {
    this.balance(resident, -listing.price);
    this.balance(listing.seller, listing.price);
    if (listing.kind === 'rental') {
      this.homeOwner(listing.seller, listing.house);
      const now = this.game.now();
      const prior = this.data.rentals.find((entry) => entry.house === listing.house);
      if (prior && prior.expires > now) throw new StudioError('This property is already rented.');
      if (prior) this.data.rentals.splice(this.data.rentals.indexOf(prior), 1);
      this.data.rentals.push({
        house: listing.house,
        owner: listing.seller,
        renter: resident,
        expires: now + listing.days * DAY_MS,
      });
      return;
    }
    const from = this.stock(listing.seller),
      to = this.stock(resident);
    if (listing.kind === 'part') {
      if (from.parts[listing.part] < listing.quantity || to.parts[listing.part] + listing.quantity > PART_CAP)
        throw new StudioError('This transaction exceeds the available stock or your part bin capacity.');
      from.parts[listing.part] -= listing.quantity;
      to.parts[listing.part] += listing.quantity;
    } else if (listing.kind === 'component') {
      const source = from.workshop?.components;
      const received = (to.workshop ??= emptyWorkshop()).components;
      const at = source?.findIndex(({ id }) => id === listing.component) ?? -1;
      if (!source || at < 0 || received.length >= DESIGNED_PART_CAP)
        throw new StudioError('This component is unavailable or your component bin is full.');
      received.push(...source.splice(at, 1));
    } else {
      const at = from.cars.findIndex((car) => car.id === listing.car);
      if (at < 0 || to.cars.length >= CAR_CAP)
        throw new StudioError('This car is unavailable or your garage is full.');
      to.cars.push(...from.cars.splice(at, 1));
    }
  }

  private interact(player: Player, msg: Extract<StudioClientMessage, { action: 'run-app' }>): Result['app'] {
    const placement =
      typeof msg.house === 'string' && validSlot(msg.prop) ? studioPlacement(msg.house, msg.prop) : undefined;
    const room = this.room(msg.house);
    const door = this.game.doors.find((entry) => entry.id === msg.house);
    const project = showcaseRoom(msg.house);
    const accessible = project ? atVenue(player, project) : door &&
      canEnterHouse(player, door, this.game.now()) && houseContains(msg.house, player);
    const published = this.published(msg.house);
    const app = published?.proposal.decor.find((decor) => decor.slot === msg.prop)?.app;
    if (
      !published ||
      !app ||
      !placement ||
      !accessible ||
      !this.game.reachable(player, { ...placement, y: placement.y + 1.2 }, 3.5)
    )
      throw new StudioError('Stand near an approved terminal inside a property you can enter.');
    if (msg.revision !== undefined && msg.revision !== published.revision)
      throw new StudioError('This terminal has changed. Look at the new display before using it.');
    if (app.kind === 'note') return { kind: 'note', text: app.text };
    if (app.kind === 'poll' && msg.input !== undefined && msg.input !== 0 && msg.input !== 1)
      throw new StudioError('Choose one of the two poll options.');
    const votes = (room?.approved
      ? room.interactions.find((entry) => entry.slot === msg.prop)
      : this.data.showcaseResponses?.find((entry) => entry.house === msg.house && entry.slot === msg.prop &&
          entry.revision === published.revision))?.votes ?? [[], []];
    const selected = votes.findIndex((voters) => voters.includes(player.id));
    const next = app.kind === 'counter' ? 0 : msg.input;
    let counts: [number, number] = [votes[0].length, votes[1].length];
    if (next !== undefined && next !== selected) {
      if (selected < 0 && counts[0] + counts[1] >= VOTE_CAP)
        throw new StudioError('This terminal has reached its visitor limit.');
      counts = this.transact(() => {
        const current = this.room(msg.house);
        let entry: StudioSaveRoom['interactions'][number];
        if (current?.approved) {
          const saved = current.interactions.find((entry) => entry.slot === msg.prop);
          entry = saved ?? { slot: msg.prop, votes: [[], []] };
          if (!saved) current.interactions.push(entry);
        } else {
          if (!project) throw new StudioError('This public terminal is unavailable.');
          const records = (this.data.showcaseResponses ??= []);
          let saved = records.find((entry) => entry.house === project.id && entry.slot === msg.prop);
          if (!saved) {
            saved = { house: project.id, slot: msg.prop, revision: published.revision, votes: [[], []] };
            records.push(saved);
          } else if (saved.revision !== published.revision) {
            saved.revision = published.revision;
            saved.votes = [[], []];
          }
          entry = saved;
        }
        if (selected >= 0) entry.votes[selected].splice(entry.votes[selected].indexOf(player.id), 1);
        entry.votes[next].push(player.id);
        return [entry.votes[0].length, entry.votes[1].length];
      });
    }
    return app.kind === 'counter'
      ? { kind: 'counter', text: app.text, count: counts[0] }
      : {
          kind: 'poll',
          text: app.text,
          options: app.options,
          votes: counts,
          ...((next ?? selected) >= 0 ? { selected: next ?? selected } : {}),
        };
  }

  result(
    resident: string,
    action: Result['action'],
    ok: boolean,
    message: string,
    extra?: Pick<Result, 'app' | 'apiKey' | 'partDesign' | 'house' | 'terminalRequest'>,
  ): void {
    this.game.onEvent({ type: 'studio-result', action, ok, message, ...extra }, resident);
  }

  terminalReceipt(msg: StudioClientMessage): Pick<Result, 'house' | 'terminalRequest'> | undefined {
    return msg.action === 'run-app' && integer(msg.terminalRequest, 1, 0x7fffffff) && id(msg.house)
      ? { house: msg.house, terminalRequest: msg.terminalRequest } : undefined;
  }

  handle(player: Player, msg: StudioClientMessage): void {
    try {
      switch (msg.action) {
        case 'state':
          this.send(player.id);
          return;
        case 'save-draft':
          this.saveDraft(player.id, msg.house, msg.proposal);
          this.result(player.id, msg.action, true, 'Private draft saved.');
          return;
        case 'submit':
          this.submit(player.id, msg.house);
          this.result(player.id, msg.action, true, 'Draft sent to the district review queue.');
          return;
        case 'review':
          this.review(player, msg.house, msg.revision, msg.approve, msg.note);
          this.result(
            player.id,
            msg.action,
            true,
            msg.approve ? 'Room published.' : 'Draft returned to the owner.',
          );
          return;
        case 'issue-key':
        case 'revoke-key': {
          const house = this.owner(player.id, msg.house);
          const apiKey = msg.action === 'issue-key' ? `vt_${randomToken()}` : undefined;
          this.transact(() => {
            const room = this.createRoom(house, player.id);
            if (apiKey) room.keyHash = keyHash(apiKey);
            else delete room.keyHash;
          });
          this.update(player.id);
          this.result(
            player.id,
            msg.action,
            true,
            apiKey ? 'Copy the studio key now. It is displayed once.' : 'Studio key revoked.',
            { apiKey, house },
          );
          return;
        }
        case 'run-app':
          this.result(player.id, msg.action, true, 'Terminal opened.', { ...this.terminalReceipt(msg), app: this.interact(player, msg) });
          return;
        case 'buy-parts':
        case 'buy-guide':
        case 'buy-material':
        case 'craft-part':
        case 'craft-car':
        case 'list-item':
        case 'list-rental':
        case 'cancel-listing':
        case 'buy-listing':
          this.result(player.id, msg.action, true, this.market(player, msg));
          return;
      }
    } catch (error) {
      this.result(
        player.id,
        msg.action,
        false,
        error instanceof StudioError ? error.message : 'The studio could not complete the action.',
        this.terminalReceipt(msg),
      );
    }
  }
}
