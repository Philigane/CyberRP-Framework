export const weatherStates = [
  '24h_weather_sunny', '24h_weather_light_clouds', '24h_weather_cloudy',
  '24h_weather_heavy_clouds', '24h_weather_fog', '24h_weather_rain',
  '24h_weather_toxic_rain', '24h_weather_pollution', '24h_weather_sandstorm',
  'q302_deeb_blue', 'q302_light_rain', 'q302_squat_morning',
  'q306_epilogue_cloudy_morning', 'q306_rainy_night', 'sa_courier_clouds',
] as const;

export type Weather = (typeof weatherStates)[number];
export type Time = { hours: number; minutes: number };
export type Clock = { at: number; minute: number };
export type WorldUpdate = {
  scope: 'server' | 'local';
  sync?: boolean | undefined;
  clock?: Clock | undefined;
  weather?: Weather | undefined;
  reset?: 'time' | 'weather' | undefined;
};
export const minuteInDay = (clock: Clock, now = Date.now()) =>
  (clock.minute + Math.floor(Math.max(0, now - clock.at) / 5000)) % 1440;
export const splitMinute = (minute: number): Time => ({
  hours: Math.floor(minute / 60),
  minutes: minute % 60,
});

export const adminRefusals = ['notFound', 'deleted', 'forbidden', 'self', 'invalid', 'inventoryFull', 'gameFailed'] as const;
export type AdminRefusal = (typeof adminRefusals)[number];
export type AdminOutcome = { ok: true } | { ok: false; reason: AdminRefusal };

export const announcementMaxLength = 200;
export type AnnounceAction = { scope: 'server'; text: string } | { scope: 'player'; playerId: number; text: string; warning?: boolean };
/** What a player sees: `from` is the sender label. */
/** `warning` is present (and true) only for a warning sent to one player. */
export type Announcement = { scope: 'server' | 'player'; text: string; from: string; warning?: boolean };

/** Places saved by admins (F7 › Déplacement › Lieux); `teleportLocation` reaches one as `place:<id>`. */
export const placeNameMaxLength = 48;
export type AdminPlace = { id: number; name: string; position: { x: number; y: number; z: number }; author: string };
/**
 * A fast travel data terminal of the game (`fast-travel-points.json`, built by tools/fast-travel):
 * `id` is its TweakDB record without `FastTravelPoints.`, `position` its arrival point.
 * `teleportLocation` reaches one as `ft:<id>`.
 */
export type FastTravelPoint = {
  id: string; name: string; nameFr: string; district: string; districtFr: string;
  position: { x: number; y: number; z: number };
};
/** `save` stores the server position of the admin. */
export type PlacesAction =
  | { action: 'list' }
  | { action: 'save'; name: string }
  | { action: 'remove'; id: number };
export type PlacesResult = { ok: true; places: AdminPlace[] } | { ok: false; reason: AdminRefusal };

export const maximumGive = 100;
export const healthActions = ['heal', 'godmode'] as const;
export type HealthAction = (typeof healthActions)[number];
export type ToolAction =
  | { action: 'heal' }
  | { action: 'godmode' }
  | { action: 'give'; item: string; quantity: number; playerId: number; characterId?: number | undefined }
  | { action: 'vehicle'; model: string }
  | { action: 'teleportPlayer'; playerId: number; characterId: number }
  | { action: 'teleportLocation'; location: string }
  | { action: 'time'; scope: 'server' | 'local'; hours: number; minutes: number }
  | { action: 'weather'; scope: 'server' | 'local'; weather: Weather }
  | { action: 'reset'; setting: 'time' | 'weather' };

export type PersonKind = 'character' | 'player' | 'organization';
export type PeopleQuery = { query: string; kinds: PersonKind[] };
export type PersonView = { kind: PersonKind; id: number; name: string; online?: boolean; accountId?: number };

export type AdminPlayerEntry = {
  id: number;
  nickname: string;
  self: boolean;
  ping: number;
  character?: { name: string; id: number; accountId: number } | undefined;
};

export type BankAction =
  | { action: 'bank.machines.list' }
  | { action: 'bank.machines.teleport'; id: string }
  | { action: 'bank.machines.dropPoint'; id: string; enabled?: boolean | undefined; role?: 'atm' | 'counter' | undefined }
  | { action: 'bank.machines.model'; id: string; model: string }
  | { action: 'bank.machines.remove'; id: string }
  | { action: 'bank.accounts.find'; query: string }
  | { action: 'bank.accounts.adjust'; number: string; amount: number; reason: string }
  | { action: 'bank.accounts.history'; number: string; offset: number }
  | { action: 'bank.characters.find'; query: string }
  | { action: 'bank.company.open'; label: string; holders: number[] }
  | { action: 'bank.company.holders'; number: string; holders: number[] }
  | { action: 'bank.company.close'; number: string; reason: string };

export type BankMachineView = {
  id: string; source: 'drop_point' | 'placed' | 'device'; role: 'atm' | 'counter' | 'org' | 'agency' | 'garage'; enabled: boolean; model: string;
  x: number; y: number; z: number; dimension: number;
  /** Meters from the admin, null when the admin is not in the same dimension. */
  distance: number | null;
};
/** Holders are named here: this view only ever goes to the requesting admin. */
export type BankAccountView = {
  number: string; kind: 'personal' | 'company'; label: string | null; balance: number; closed: boolean;
  holders: { id: number; name: string }[];
};
export type BankHistoryRow = {
  id: number; at: string; kind: string; amount: number; balanceAfter: number;
  counterpart: string | null; reason: string | null;
};
export type BankResult = {
  ok: boolean;
  /** Failure code; `message` is already localized for the admin. */
  reason?: string | undefined;
  message?: string | undefined;
  machines?: BankMachineView[] | undefined;
  accounts?: BankAccountView[] | undefined;
  history?: BankHistoryRow[] | undefined;
  characters?: { id: number; name: string }[] | undefined;
  more?: boolean | undefined;
  number?: string | undefined;
  balance?: number | undefined;
};

/** F7 « Organisations » (lot 6). */
export type JobsGradeInput = { rank: number; name: string; salary: number; rights: string[] };
export type JobsAdminAction =
  | { action: 'jobs.orgs.list' }
  | { action: 'jobs.orgs.create'; kind: 'company' | 'free' | 'faction'; name: string; authority: boolean; grades: JobsGradeInput[] }
  | { action: 'jobs.orgs.close'; orgId: number }
  | { action: 'jobs.grades.set'; orgId: number; grades: JobsGradeInput[] }
  | { action: 'jobs.members.list'; orgId: number }
  | { action: 'jobs.members.add'; orgId: number; characterId: number }
  | { action: 'jobs.members.rank'; orgId: number; characterId: number; rank: number }
  | { action: 'jobs.members.remove'; orgId: number; characterId: number }
  | { action: 'jobs.members.boss'; orgId: number; characterId: number }
  | { action: 'jobs.terminals.list' }
  | { action: 'jobs.terminals.make'; role: 'org' | 'agency'; orgId?: number | undefined; position: { x: number; y: number; z: number } }
  | { action: 'jobs.terminals.remove'; id: string }
  | { action: 'jobs.bills.list'; orgId?: number | undefined; characterId?: number | undefined }
  | { action: 'jobs.bills.cancel'; billId: number };
export type JobsOrgView = {
  id: number; kind: 'company' | 'free' | 'faction'; name: string; authority: boolean; accountNumber: string | null;
  balance: number | null; closed: boolean; members: number; grades: JobsGradeInput[];
};
export type JobsAdminResult = {
  ok: boolean;
  reason?: string | undefined;
  message?: string | undefined;
  orgs?: JobsOrgView[] | undefined;
  members?: { characterId: number; name: string; rank: number; online: boolean; onDuty: boolean }[] | undefined;
  terminals?: { id: string; role: 'org' | 'agency'; orgId: number | null; orgName: string | null; x: number; y: number; z: number; distance: number | null }[] | undefined;
  bills?: { id: number; org: string; debtor: string; kind: 'invoice' | 'fine'; amount: number; reason: string; state: string; at: string }[] | undefined;
  orgId?: number | undefined;
};

/** Lot 8: F7 « Véhicules possédés ». */
export type VehicleOwnerRef = { kind: 'character' | 'organization'; id: number };
export type VehiclesAdminAction =
  | { action: 'vehicles.search'; query: string }
  | { action: 'vehicles.card'; plate: string }
  | { action: 'vehicles.give'; owner: 'player' | 'org'; id: number; model: string }
  | { action: 'vehicles.move'; plate: string; to: 'garage' | 'impound' | 'repair' | 'here'; garageId?: number | undefined }
  | { action: 'vehicles.lock'; plate: string; locked: boolean }
  | { action: 'vehicles.goto'; plate: string }
  | { action: 'vehicles.remove'; plate: string }
  | { action: 'vehicles.coOwners.add'; plate: string; characterId: number; registeredName: string }
  | { action: 'vehicles.coOwners.remove'; plate: string; characterId: number }
  | { action: 'vehicles.chips.revoke'; serial: string }
  | { action: 'vehicles.chips.relock'; plate: string }
  | { action: 'vehicles.chips.give'; plate: string; playerId: number }
  | { action: 'vehicles.garages.list' }
  | { action: 'vehicles.garages.save'; id?: number | undefined; name: string; kind: 'public' | 'private'; owner: VehicleOwnerRef | null;
    capacity: number; spawnHere: boolean; computer?: { x: number; y: number; z: number } | undefined }
  | { action: 'vehicles.garages.remove'; id: number };
export type VehicleAdminRow = { plate: string; model: string; location: string; owner: string };
export type VehicleAdminCard = VehicleAdminRow & {
  garage: string | null; locked: boolean; minRank: number; lastDriver: string | null;
  coOwners: { characterId: number; name: string; registeredName: string; origin: string; trace: string }[];
  chips: { serial: string; issuedTo: string | null; origin: string; valid: boolean }[];
};
export type GarageAdminView = {
  id: number; name: string; kind: 'public' | 'private'; owner: VehicleOwnerRef | null; ownerName: string | null;
  capacity: number; stored: number; terminals: number; distance: number | null;
};
export type VehiclesAdminResult = {
  ok: boolean;
  reason?: string | undefined;
  message?: string | undefined;
  vehicles?: VehicleAdminRow[] | undefined;
  card?: VehicleAdminCard | undefined;
  garages?: GarageAdminView[] | undefined;
  plate?: string | undefined;
};
