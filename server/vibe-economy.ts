import {
  ECONOMY_LOAN_LIMIT,
  ECONOMY_PRODUCTS,
  ECONOMY_TRANSFER_LIMIT,
  NPC_STOCK_PER_WEEK,
  type EconomyClientMessage,
  type EconomyLoan,
  type EconomyProductId,
  type EconomyView,
} from '../shared/vibe-economy.ts';
import { getStaticColliders, houseFor } from '../shared/map.ts';
import { townNpcFor, townNpcPose, withinTownNpcReach } from '../shared/town-life.ts';
import { BAZAAR_SHOPS, atVenue } from '../shared/island-venues.ts';
import type { Player } from '../shared/types.ts';
import type { Game, Profile } from './game.ts';
import { normalizeAccountUsername } from '../shared/account-name.ts';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FIRST_MONDAY = Date.UTC(1970, 0, 5);
const WALLET_CAP = 1_000_000_000;
const productIds = Object.keys(ECONOMY_PRODUCTS) as EconomyProductId[];
const stockWeek = (time: number) => Math.floor((time - FIRST_MONDAY) / WEEK_MS);
const validProduct = (value: unknown): value is EconomyProductId =>
  typeof value === 'string' && Object.hasOwn(ECONOMY_PRODUCTS, value);
const whole = (value: unknown, low: number, high: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= low && value <= high;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const loanTotal = (principal: number) => principal + Math.ceil(principal / 10);

interface EconomyResident {
  id: string;
  revision: number;
  products: EconomyProductId[];
  padHouse?: string;
  loan: EconomyLoan | null;
  starterPaid?: true;
  sellerPass?: true;
}

export interface EconomySave {
  week: number;
  sold: Partial<Record<EconomyProductId, number>>;
  starterGrant: number;
  residents: EconomyResident[];
}

export function validEconomySave(value: unknown, profiles: readonly Profile[]): value is EconomySave {
  if (
    !record(value) ||
    !whole(value.week, -1, 10_000_000) ||
    !whole(value.starterGrant, 0, ECONOMY_TRANSFER_LIMIT) ||
    !record(value.sold) ||
    !Object.entries(value.sold).every(
      ([id, sold]) => validProduct(id) && whole(sold, 0, NPC_STOCK_PER_WEEK),
    ) ||
    !Array.isArray(value.residents) ||
    value.residents.length > profiles.length
  )
    return false;

  const residents = new Map(profiles.map((profile) => [profile.id, profile]));
  const known = new Set<string>();
  for (const entry of value.residents) {
    if (
      !record(entry) ||
      typeof entry.id !== 'string' ||
      known.has(entry.id) ||
      !residents.has(entry.id) ||
      !whole(entry.revision, 0, Number.MAX_SAFE_INTEGER) ||
      !Array.isArray(entry.products) ||
      entry.products.length > productIds.length ||
      !entry.products.every(validProduct) ||
      new Set(entry.products).size !== entry.products.length ||
      (entry.padHouse !== undefined &&
        (typeof entry.padHouse !== 'string' ||
          !houseFor(entry.padHouse) ||
          !entry.products.includes('launch-pad'))) ||
      (entry.products.includes('launch-pad') && !entry.padHouse) ||
      (entry.products.includes('shuttle') && !entry.products.includes('launch-pad')) ||
      (entry.starterPaid !== undefined &&
        (entry.starterPaid !== true || !residents.get(entry.id)?.account)) ||
      (entry.sellerPass !== undefined && (entry.sellerPass !== true || !residents.get(entry.id)?.account)) ||
      (entry.loan !== null &&
        (!record(entry.loan) ||
          !residents.get(entry.id)?.account ||
          !whole(entry.loan.principal, 1, ECONOMY_LOAN_LIMIT) ||
          !whole(entry.loan.remaining, 1, loanTotal(entry.loan.principal))))
    )
      return false;
    known.add(entry.id);
  }
  return true;
}

class EconomyError extends Error {}
type EconomyMutation = Exclude<EconomyClientMessage, { action: 'state' }>;
type WalletUndo = Map<string, () => void>;

export class VibeEconomy {
  private data: EconomySave;

  constructor(
    private readonly game: Game,
    saved?: EconomySave,
  ) {
    this.data = structuredClone(
      saved ?? { week: stockWeek(game.now()), sold: {}, starterGrant: 0, residents: [] },
    );
  }

  export(): EconomySave {
    return this.data;
  }

  private profile(id: string): Profile | undefined {
    for (const profile of this.game.profiles.values()) if (profile.id === id) return profile;
  }

  private admin(profile: Profile): boolean {
    return !!profile.account && profile.id === this.game.options.adminProfileId;
  }

  private ownedHouse(id: string): string | undefined {
    return this.game.doors.find((door) => door.owner === id && houseFor(door.id))?.id;
  }

  private resident(id: string): EconomyResident | undefined {
    return this.data.residents.find((resident) => resident.id === id);
  }

  owns(id: string, product: EconomyProductId): boolean {
    return this.resident(id)?.products.includes(product) ?? false;
  }

  private ensureResident(id: string): EconomyResident {
    const existing = this.resident(id);
    if (existing) return existing;
    const newResident: EconomyResident = { id, revision: 0, products: [], loan: null };
    this.data.residents.push(newResident);
    return newResident;
  }

  installedPads(): { house: string; owner: string }[] {
    const pads = new Map(
      this.data.residents.filter(({ padHouse }) => padHouse).map(({ id, padHouse }) => [id, padHouse]),
    );
    return this.game.doors.flatMap(({ id, owner }) =>
      owner && pads.get(owner) === id ? [{ house: id, owner }] : [],
    );
  }

  launchPads(): { house: string; owner: string }[] {
    return this.installedPads().filter(({ owner }) => this.ownsShuttle(owner));
  }

  launchHouse(id: string): string | undefined {
    const pad = this.activePad(id);
    return pad && this.ownsShuttle(id) ? pad : undefined;
  }

  private ownsShuttle(id: string): boolean {
    return (
      this.resident(id)?.products.includes('shuttle') === true ||
      this.game.studio.hasVehicleCategory(id, 'shuttle')
    );
  }

  private activePad(id: string): string | undefined {
    const padHouse = this.resident(id)?.padHouse;
    return padHouse && this.game.doors.some((door) => door.id === padHouse && door.owner === id)
      ? padHouse
      : undefined;
  }

  ownsRoadVehicle(id: string, vehicle: string): boolean {
    return (
      this.resident(id)?.products.some((product) => ECONOMY_PRODUCTS[product].vehicle === vehicle) ?? false
    );
  }

  hasSellerPass(id: string): boolean {
    return this.resident(id)?.sellerPass === true && !!this.profile(id)?.account;
  }

  view(id: string): EconomyView | undefined {
    const profile = this.profile(id);
    if (!profile) return;
    const resident = this.resident(id);
    const week = Math.max(this.data.week, stockWeek(this.game.now()));
    const house = this.ownedHouse(id) ?? null;
    return {
      balance: this.game.players.get(id)?.money ?? profile.money,
      revision: resident?.revision ?? 0,
      products: productIds.map((product) => ({
        id: product,
        ...ECONOMY_PRODUCTS[product],
        remaining: NPC_STOCK_PER_WEEK - (week === this.data.week ? (this.data.sold[product] ?? 0) : 0),
        owned: resident?.products.includes(product) ?? false,
      })),
      stockResetsAt: FIRST_MONDAY + (week + 1) * WEEK_MS,
      house,
      padHouse: this.activePad(id) ?? null,
      launchHouse: this.launchHouse(id) ?? null,
      loan: resident?.loan ? { ...resident.loan } : null,
      registered: !!profile.account,
      sellerPass: { held: this.hasSellerPass(id), eligible: !!profile.account && !!house },
      ...(this.admin(profile) ? { starterGrant: this.data.starterGrant } : {}),
    };
  }

  send(id: string): void {
    const economy = this.view(id);
    if (economy) this.game.onEvent({ type: 'economy-state', economy }, id);
  }

  private changeBalance(profile: Profile, delta: number, undo: WalletUndo): void {
    const player = this.game.players.get(profile.id);
    const before = player?.money ?? profile.money;
    const synced = profile.money;
    const next = before + delta;
    if (next < 0) throw new EconomyError('You do not have enough district dollars.');
    if (next > WALLET_CAP) throw new EconomyError('The receiving wallet is full.');
    if (!undo.has(profile.id))
      undo.set(profile.id, () => {
        profile.money = synced;
        if (player) player.money = before;
      });
    profile.money = next;
    if (player) player.money = next;
  }

  /** The account transaction owns the checkpoint and invokes this undo on failure. */
  prepareRegistrationGrant(profile: Profile): () => void {
    if (
      !this.game.options.vibeTribe ||
      !profile.account ||
      !this.data.starterGrant ||
      this.resident(profile.id)?.starterPaid
    )
      return () => {};
    const previous = this.data;
    this.data = structuredClone(this.data);
    const undo = new Map<string, () => void>();
    const balance = this.game.players.get(profile.id)?.money ?? profile.money;
    this.changeBalance(profile, Math.min(this.data.starterGrant, WALLET_CAP - balance), undo);
    this.ensureResident(profile.id).starterPaid = true;
    return () => {
      this.data = previous;
      for (const revert of undo.values()) revert();
    };
  }

  handle(player: Player, msg: EconomyClientMessage): void {
    if (msg.action === 'state') {
      this.send(player.id);
      return;
    }
    const profile = this.profile(player.id);
    if (!profile) return;
    let result: { message: string; recipient?: string };
    const previous = this.data;
    const undo = new Map<string, () => void>();
    try {
      const revision = this.resident(profile.id)?.revision ?? 0;
      if (msg.revision !== revision || revision === Number.MAX_SAFE_INTEGER)
        throw new EconomyError('Your district records changed. Review the refreshed details and try again.');
      if (player.deadUntil || player.arrestedUntil > this.game.now())
        throw new EconomyError('You cannot make this transaction right now.');
      this.data = structuredClone(this.data);
      const resident = this.ensureResident(profile.id);
      result = this.apply(player, profile, resident, msg, undo);
      resident.revision++;
      this.game.onHouseClaim();
    } catch (error) {
      this.data = previous;
      for (const revert of undo.values()) revert();
      this.game.onEvent(
        {
          type: 'economy-result',
          action: msg.action,
          ok: false,
          message:
            error instanceof EconomyError ? error.message : 'Could not save this transaction. Try again.',
        },
        player.id,
      );
      this.send(player.id);
      return;
    }
    this.game.onEvent(
      { type: 'economy-result', action: msg.action, ok: true, message: result.message },
      player.id,
    );
    if (msg.action === 'buy-npc') {
      for (const id of this.game.players.keys()) this.send(id);
    } else this.send(player.id);
    if (result.recipient && this.game.players.has(result.recipient)) {
      this.game.onEvent(
        { type: 'notice', tone: 'success', text: `${player.name} sent you district dollars.` },
        result.recipient,
      );
      this.send(result.recipient);
    }
  }

  private apply(
    player: Player,
    profile: Profile,
    resident: EconomyResident,
    msg: EconomyMutation,
    undo: WalletUndo,
  ): { message: string; recipient?: string } {
    switch (msg.action) {
      case 'buy-npc':
        return { message: this.buy(player, profile, resident, msg.product, undo) };
      case 'install-pad': {
        const house = this.ownedHouse(profile.id);
        if (!house || !resident.products.includes('launch-pad'))
          throw new EconomyError('Own a launch pad and a district house first.');
        if (resident.padHouse === house) throw new EconomyError('Your launch pad is already installed here.');
        resident.padHouse = house;
        return { message: 'Launch pad installed at your house.' };
      }
      case 'apply-seller-pass': {
        if (resident.sellerPass) throw new EconomyError('You already hold a seller pass.');
        if (!profile.account || !this.ownedHouse(profile.id))
          throw new EconomyError('A registered account with a district house can apply for a seller pass.');
        const mayor = townNpcFor('mayor')!;
        if (
          !withinTownNpcReach(
            mayor,
            townNpcPose(mayor, this.game.now()),
            player,
            getStaticColliders(this.game.doors),
          )
        )
          throw new EconomyError('Speak to Mayor Sable at City Hall to apply.');
        resident.sellerPass = true;
        return { message: 'Mayor Sable issued your seller pass. You can now post market listings.' };
      }
      case 'gift':
      case 'admin-gift': {
        const mint = msg.action === 'admin-gift';
        if (mint && !this.admin(profile))
          throw new EconomyError('Only the district administrator can issue grants.');
        if (!whole(msg.amount, 1, ECONOMY_TRANSFER_LIMIT))
          throw new EconomyError('Enter a whole dollar amount from 1 to 50,000.');
        const recipient = this.recipient(msg.recipient);
        if (!recipient || recipient.id === profile.id)
          throw new EconomyError('Choose another district resident.');
        if (!mint) this.changeBalance(profile, -msg.amount, undo);
        this.changeBalance(recipient, msg.amount, undo);
        return {
          message: `Sent $${msg.amount.toLocaleString('en-US')} to ${recipient.name}.`,
          recipient: recipient.id,
        };
      }
      case 'set-starter-grant':
        if (!this.admin(profile))
          throw new EconomyError('Only the district administrator can set a starter grant.');
        if (!whole(msg.amount, 0, ECONOMY_TRANSFER_LIMIT))
          throw new EconomyError('Enter a whole dollar grant from 0 to 50,000.');
        this.data.starterGrant = msg.amount;
        return {
          message: msg.amount
            ? 'The grant will be issued when new accounts are registered.'
            : 'New-account grants are off.',
        };
      case 'loan':
        if (!profile.account) throw new EconomyError('Register a district account before borrowing.');
        if (resident.loan) throw new EconomyError('Repay your current loan before borrowing again.');
        if (!whole(msg.amount, 1, ECONOMY_LOAN_LIMIT))
          throw new EconomyError('Choose a whole dollar loan from 1 to 5,000.');
        this.changeBalance(profile, msg.amount, undo);
        resident.loan = { principal: msg.amount, remaining: loanTotal(msg.amount) };
        return {
          message: 'Bank loan deposited. The balance includes a one-time 10% fee rounded up to a dollar.',
        };
      case 'repay':
        if (!resident.loan) throw new EconomyError('You do not have an open loan.');
        if (!whole(msg.amount, 1, resident.loan.remaining))
          throw new EconomyError('Enter a whole dollar payment up to the remaining balance.');
        this.changeBalance(profile, -msg.amount, undo);
        resident.loan.remaining -= msg.amount;
        if (resident.loan.remaining > 0) return { message: 'Loan payment received.' };
        resident.loan = null;
        return { message: 'Your loan is fully repaid.' };
      default:
        throw new EconomyError('Unknown district economy action.');
    }
  }

  private recipient(target: unknown): Profile | undefined {
    if (typeof target !== 'string' || target.length > 64) return;
    const key = target.trim().toLowerCase();
    if (!key) return;
    const username = normalizeAccountUsername(target);
    for (const profile of this.game.profiles.values()) {
      if (profile.id === key || (username && profile.account?.username === username)) return profile;
    }
  }

  private buy(player: Player, profile: Profile, resident: EconomyResident, product: unknown, undo: WalletUndo): string {
    if (!validProduct(product)) throw new EconomyError('Choose a listed district product.');
    const shop = BAZAAR_SHOPS.find(({ id }) => id === product);
    if (shop && !atVenue(player, shop)) throw new EconomyError('Visit the shop in Southwatch Bazaar to buy this item.');
    if (resident.products.includes(product)) throw new EconomyError('You already own this product.');
    const house = product === 'launch-pad' ? this.ownedHouse(profile.id) : undefined;
    if (product === 'launch-pad' && !house)
      throw new EconomyError('Occupy a district house before installing a launch pad.');
    if (product === 'shuttle' && !this.activePad(profile.id))
      throw new EconomyError('Install a launch pad at your house before buying a shuttle.');
    const week = stockWeek(this.game.now());
    if (week > this.data.week) {
      this.data.week = week;
      this.data.sold = {};
    }
    const sold = this.data.sold[product] ?? 0;
    if (sold >= NPC_STOCK_PER_WEEK) throw new EconomyError('This week’s district stock is sold out.');
    this.changeBalance(profile, -ECONOMY_PRODUCTS[product].price, undo);
    this.data.sold[product] = sold + 1;
    if (product === 'food') {
      const hunger = player.hunger;
      const restoreBalance = undo.get(profile.id);
      undo.set(profile.id, () => {
        restoreBalance?.();
        player.hunger = hunger;
      });
      player.hunger = Math.min(100, hunger + 35);
      return 'You ate an Orchard bun.';
    }
    resident.products.push(product);
    if (house) resident.padHouse = house;
    return `${ECONOMY_PRODUCTS[product].name} purchased.`;
  }
}
