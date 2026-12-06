export const NPC_STOCK_PER_WEEK = 20;
export const ECONOMY_TRANSFER_LIMIT = 50_000;
export const ECONOMY_LOAN_LIMIT = 5_000;

export const ECONOMY_PRODUCTS = {
  'launch-pad': { name: 'Home launch pad', price: 600, vehicle: null },
  shuttle: { name: 'Shuttle', price: 1200, vehicle: null },
  car: { name: 'District car', price: 800, vehicle: 'npc-car' },
  bike: { name: 'Bike', price: 250, vehicle: 'npc-bike' },
  scooter: { name: 'Scooter', price: 400, vehicle: 'npc-scooter' },
  ...Object.fromEntries(SHOPS.map(({ id, item, price }) => [id, { name: item, price, vehicle: null }])) as Record<
    BazaarItemId, { name: string; price: number; vehicle: null }
  >,
} as const;

export type EconomyProductId = keyof typeof ECONOMY_PRODUCTS;
export type EconomyRoadId = NonNullable<(typeof ECONOMY_PRODUCTS)[EconomyProductId]['vehicle']>;
export type EconomyLoan = { principal: number; remaining: number };

export interface EconomyProductView {
  id: EconomyProductId;
  name: string;
  price: number;
  vehicle: EconomyRoadId | null;
  remaining: number;
  owned: boolean;
}

export interface EconomyView {
  balance: number;
  revision: number;
  products: EconomyProductView[];
  stockResetsAt: number;
  house: string | null;
  padHouse: string | null;
  launchHouse: string | null;
  loan: EconomyLoan | null;
  registered: boolean;
  sellerPass: { held: boolean; eligible: boolean };
  starterGrant?: number;
}

export type EconomyClientMessage = { type: 'economy' } & (
  | { action: 'state' }
  | ({ revision: number } & (
      | { action: 'buy-npc'; product: EconomyProductId }
      | { action: 'gift' | 'admin-gift'; recipient: string; amount: number }
      | { action: 'loan' | 'repay' | 'set-starter-grant'; amount: number }
      | { action: 'apply-seller-pass' | 'install-pad' }
    ))
);

export type EconomyServerMessage =
  | { type: 'economy-state'; economy: EconomyView }
  | { type: 'economy-result'; action: EconomyClientMessage['action']; ok: boolean; message: string };
import { SHOPS, type BazaarItemId } from './island-venues.ts';

