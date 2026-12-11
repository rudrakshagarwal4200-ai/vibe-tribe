export interface HitContract {
  id: string;
  customer: string;
  hitman: string;
  target: string;
  price: number;
  expires: number;
  status: 'offered' | 'active' | 'refund' | 'payout';
}
import type { PhoneClientMessage, PhoneServerMessage, PhoneTextMessage } from './vibe-phone.ts';
import type { QuestJournal } from './quest-island.ts';
import type { StudioClientMessage, StudioServerMessage } from './vibe-studio.ts';
import type { EconomyClientMessage, EconomyServerMessage } from './vibe-economy.ts';
import type { ShuttleClientMessage, ShuttlePermit, ShuttleView } from './shuttle.ts';
import type { ExpeditionClientMessage, ExpeditionView } from './expedition.ts';
import type { TheaterClientMessage, TheaterServerMessage } from './theater.ts';
import type { RoadVehicle } from './road-vehicle.ts';
import type { BillboardCampaign } from './billboards.ts';
import type { DistrictClock } from './district-clock.ts';
import type { Delta } from './replication.ts';
import type { IslandClientMessage, IslandServerMessage } from './island-venues.ts';
import type { TournamentCommand, TournamentView } from './tournament.ts';
export type Vec3 = { x: number; y: number; z: number };
export type Quat = { x: number; y: number; z: number; w: number };
export type JobId =
  | 'citizen'
  | 'police'
  | 'gangster'
  | 'boss'
  | 'dealer'
  | 'medic'
  | 'chief'
  | 'mayor'
  | 'hobo'
  | 'cook'
  | 'thief'
  | 'hitman';
export type WeaponId =
  | 'keys'
  | 'physgun'
  | 'toolgun'
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'baton'
  | 'unarrest'
  | 'lockpick'
  | 'medkit'
  | 'ram'
  | 'scanner';
export type PropKind = 'crate' | 'barrel' | 'pallet' | 'fence' | 'couch' | 'table' | 'shelf';
export type ResidentAction =
  'give' | 'wanted' | 'unwanted' | 'warrant' | 'unwarrant' | 'license' | 'unlicense';
export type EntityKind =
  PropKind | 'tipjar' | 'printer' | 'microwave' | 'shipment' | 'money' | 'food' | 'weapon';
export interface Input {
  seq: number;
  forward: number;
  right: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
}
export interface Motion extends Vec3 {
  vy: number;
  vx?: number;
  vz?: number;
  grounded: boolean;
}
export const DISTRICT_EMOTES = ['wave', 'cheer', 'salute'] as const;
export type DistrictEmote = (typeof DISTRICT_EMOTES)[number];

export interface Player extends Motion {
  wardrobe?: number;
  arenaPose?: number;
  vehicle?: RoadVehicle | null;
  admin?: boolean;
  emote?: { name: DistrictEmote; start: number; end: number } | null;
  id: string;
  name: string;
  job: JobId;
  jobTitle?: string;
  yaw: number;
  pitch: number;
  crouch: boolean;
  money: number;
  health: number;
  hunger: number;
  armor: number;
  weapon: WeaponId;
  weapons: WeaponId[];
  ammo: Partial<Record<WeaponId, number>>;
  reserve: Partial<Record<WeaponId, number>>;
  pocket?: PocketItem[];
  evidence?: (PocketItem & { kind: 'weapon' })[];
  arrestedUntil: number;
  wantedUntil: number;
  wantedReason: string;
  warrantUntil: number;
  deadUntil: number;
  reloadUntil: number;
  seq: number;
  holding: string | null;
  ping: number;
  license: boolean;
}
export interface Door {
  id: string;
  name: string;
  x: number;
  y?: number;
  z: number;
  width: number;
  height: number;
  rotation: number;
  price: number;
  owner: string | null;
  ownerName?: string;
  renter?: string | null;
  rentedUntil?: number;
  accessRequests?: string[];
  coowners: string[];
  locked: boolean;
  open: boolean;
  group?: 'government';
  public?: boolean;
}
export interface Entity extends Vec3 {
  id: string;
  kind: EntityKind;
  owner: string;
  q: Quat;
  frozen: boolean;
  health: number;
  cash: number;
  stock: number;
  price: number;
  item?: WeaponId;
  loadedAmmo?: number;
  reserveAmmo?: number;
  color: string;
  fading: boolean;
  fadeUntil: number;
  heldBy: string | null;
}
export type PocketItem = Pick<
  Entity,
  'id' | 'health' | 'cash' | 'stock' | 'price' | 'item' | 'loadedAmmo' | 'reserveAmmo' | 'color'
> & { kind: PropKind | 'weapon' | 'food' | 'money' };
export interface Vote {
  id: string;
  kind: 'job' | 'demote';
  candidate: string;
  candidateName: string;
  reason?: string;
  job: JobId;
  end: number;
  yes: number;
  no: number;
  eligible: string[];
  voted: string[];
}
export interface Snapshot {
  type: 'state';
  expedition?: ExpeditionView;
  shuttles?: ShuttleView[];
  launchPads?: ShuttlePermit[];
  time: number;
  players: Player[];
  doors: Door[];
  entities: Entity[];
  laws: string[];
  lockdown: boolean;
  vote: Vote | null;
  nextSalary: number;
  districtClock?: DistrictClock;
}
export interface WeaponInspection {
  type: 'weapon-inspection';
  target: string;
  name: string;
  time: number;
  license: boolean;
  firearms: {
    weapon: WeaponId;
    location: 'carried' | 'pocket';
    loaded: number;
    reserve: number;
    issued: boolean;
  }[];
}
export interface HouseRequestView {
  house: string;
  houseName: string;
  resident: string;
  residentName: string;
}

export type GameEvent =
  | { type: 'billboard-state'; campaigns: BillboardCampaign[] }
  | IslandServerMessage
  | TournamentView
  | TheaterServerMessage
  | StudioServerMessage
  | EconomyServerMessage
  | PhoneServerMessage
  | PhoneTextMessage
  | QuestJournal
  | { type: 'town-dialog'; name: string; role: string; text: string; reward: number; memeReward?: number }
  | { type: 'house-requests'; requests: HouseRequestView[] }
  | {
      type: 'contract-state';
      entries: (HitContract & { customerName: string; hitmanName: string; targetName: string })[];
    }
  | WeaponInspection
  | {
      type: 'chat';
      name: string;
      text: string;
      channel:
        | 'local'
        | 'whisper'
        | 'yell'
        | 'ooc'
        | 'advert'
        | 'broadcast'
        | 'pm'
        | 'radio'
        | 'me'
        | 'system'
        | 'group';
      color?: string;
      radioChannel?: number;
      recipientName?: string;
    }
  | { type: 'notice'; text: string; tone?: 'info' | 'error' | 'success' }
  | { type: 'shot'; from: Vec3; to: Vec3; weapon: WeaponId; shooter: string; hit: boolean }
  | { type: 'sound'; sound: 'cash' | 'door' | 'arrest' | 'heal' | 'break'; position: Vec3 }
  | { type: 'progress'; label: string; end: number };
export type ClientMessage =
  | IslandClientMessage
  | TournamentCommand
  | ExpeditionClientMessage
  | TheaterClientMessage
  | StudioClientMessage
  | EconomyClientMessage
  | PhoneClientMessage
  | ShuttleClientMessage
  | { type: 'join'; name: string; token?: string; password?: string; account?: boolean }
  | { type: 'input'; input: Input }
  | { type: 'chat'; text: string }
  | { type: 'action'; action: string; target?: string; value?: string | number | boolean }
  | { type: 'ping'; time: number; background?: boolean };
export type ServerMessage =
  | Snapshot
  | Delta
  | GameEvent
  | {
      type: 'welcome';
      studioGenerating?: boolean;
      id: string;
      token: string;
      name: string;
      serverName: string;
      protocol: number;
      voiceTicket: string;
      username?: string;
      admin?: true;
      phoneNumber?: string;
    }
  | { type: 'pong'; time: number };
export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}
export interface Block extends Box {
  material: string;
}
