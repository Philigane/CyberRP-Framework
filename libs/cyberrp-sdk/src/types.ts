/** A language code declared in the core config (`fr`, `en`, `de`, `pt-BR`…). */
export type Locale = string;
export interface Vector3 { x: number; y: number; z: number }
export interface CharacterInfo {
  id: number; firstname: string; lastname: string;
  birthdate: string;            // 'YYYY-MM-DD'
  sex: 'male' | 'female'; description: string;
}
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<{ affectedRows: number; insertId: number }>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}
export interface Migration { version: number; name: string; sql: string }
export interface ExtensionDef<T = unknown> {
  name: string; migrations?: Migration[];
  load(characterId: number, db: Db): Promise<T>;
  /**
   * Called by the autosave (every `autosaveMinutes`), on disconnect and on
   * `RPPlayer.save()`, inside the save transaction.
   *
   * NOT reliably called when a resource stops: the CyberMP runtime drops the
   * asynchronous part of a `resourceStop` handler (nothing after the first
   * await runs), so the stop-time save of the core and of an extension's own
   * resource usually does not happen. After a stop, the data in the database
   * is the one of the last autosave. Do not keep value (money, items) only in
   * memory between autosaves until dirty-flag saves exist.
   */
  save(characterId: number, data: T, db: Db): Promise<void>;
}
export interface RPPlayer {
  readonly id: number; readonly accountId: number;
  readonly character: Readonly<CharacterInfo>;
  readonly name: string;                         // "Prénom Nom"
  readonly locale: Locale;
  getPosition(): Vector3; setPosition(p: Vector3, yaw?: number): void;
  readonly meta: { get<V = unknown>(key: string): V | undefined; set(key: string, value: unknown): void };
  readonly ext: Readonly<Record<string, unknown>>;
  save(): Promise<void>; kick(reason: string): void; isValid(): boolean;
}
export interface CreationSession {
  readonly playerId: number; readonly stepId: string; readonly locale: Locale;
  readonly completed: Readonly<Record<string, unknown>>;   // data of completed steps
  complete(data: unknown): void; back(): void;
  /** last draft value pushed by the step's UI */
  updateDraft(data: unknown): void;
}
export interface CreationStepDef<T = unknown> {
  id: string; order: number; title: string;                 // title = i18n key
  schema: import('zod').ZodType<T>; draftSchema?: import('zod').ZodType;
  start(session: CreationSession, draft?: unknown): void;
  stop?(session: CreationSession): void;                    // step left or player gone
  snapshot?(session: CreationSession): unknown;
  persist?(characterId: number, data: T, tx: Db): Promise<void>;
  /** First spawn point of the new character. The core uses the first one returned, in step order. */
  spawn?(data: T): { x: number; y: number; z: number; yaw: number } | undefined | Promise<{ x: number; y: number; z: number; yaw: number } | undefined>;
}
export type AuthResult =
  | { ok: true; externalId: string; rememberToken?: string } // rememberToken: handed to the client for mp.localStorage
  | { ok: false; reason: string };                           // reason = i18n key
export interface IdentityProvider {
  name: string; interactive: boolean;
  authenticate(player: { id: number; ip: string; nickname: string }, input?: unknown): Promise<AuthResult>;
}
export type ItemCategory = 'weapon' | 'clothing' | 'consumable' | 'ammo' | 'money' | 'misc';
export interface ItemDef {
  description?: Record<Locale, string>;
  id: string; category: ItemCategory; weight: number; stackable: boolean; maxStack: number;
  uniqueBy?: string;
  area?: string; labels?: Record<Locale, string>; owner?: string;
}
export interface InventoryEntry {
  readonly id: number; readonly item: string; readonly quantity: number;
  readonly quality: string | null;
  readonly parts: readonly { readonly slot: string; readonly item: string }[];
  readonly worn: boolean; readonly equipSlot: string | null;
  readonly metadata: Readonly<Record<string, JsonValue>> | null;
}
export type InvResult = { ok: true } | { ok: false; reason: string };
export interface InventoryAddOptions {
  quality?: string | null; parts?: { slot: string; item: string }[];
  metadata?: Record<string, JsonValue> | null; worn?: boolean;
}
export interface PlayerInventory {
  count(item: string): number;
  has(item: string, n?: number): boolean;
  list(): readonly InventoryEntry[];
  canCarry(item: string, n: number): boolean;
  add(item: string, n: number, opts?: InventoryAddOptions): InvResult;
  remove(item: string, n: number): InvResult;
  removeEntry(id: number, n?: number): InvResult;
}
export type InventorySource = `api:${string}` | 'game:loot' | 'game:pickup' | 'game:consume' | 'transfer' | 'admin' | 'ui';
export interface InventoryItemEvent {
  player: RPPlayer; item: string; delta: number; total: number; entryId?: number; source: InventorySource;
}
export type DoorState = 'open' | 'closed';
export interface DoorInfo {
  hash: string; label: string; state: DoorState; minRank: number; position: Vector3;
  owner: { kind: 'organization' | 'character'; id: number };
}

export type Needs = { hunger: number; thirst: number; cyberpsychosis: number };
export type NeedKey = keyof Needs;
export type DeathReason = 'timeout' | 'abandon' | 'revived';
export interface CyberRPEvents {
  'needs:changed'(e: Needs & { characterId: number }): void;
  down(e: {characterId:number; endsAt:number}): void;
  death(e: {characterId:number; reason:DeathReason}): void;
  playerRespawned(e: {playerId:number; characterId:number}): void;
  door(e: { hash: string; state: DoorState; by: number | null }): void;
  'inventory:changed'(e: { player: RPPlayer; source: InventorySource }): void;
  'inventory:item:added'(e: InventoryItemEvent): void;
  'inventory:item:removed'(e: InventoryItemEvent): void;
  'inventory:item:used'(e: { player: RPPlayer; item: string; entryId: number; source: InventorySource }): void;
  playerLoaded(p: RPPlayer): void;
  playerDropped(e: { playerId: number; accountId: number; characterId: number }): void;
  characterSaving(p: RPPlayer): void;
  characterDeleted(e: { accountId: number; characterId: number }): void;
  /** Lot 6: a character joined, left, or changed rank or job order. */
  jobMemberChanged(e: { orgId: number; characterId: number }): void;
  jobDutyChanged(e: { orgId: number; characterId: number; onDuty: boolean }): void;
  jobPaid(e: { characterId: number; orgId: number; amount: number }): void;
  /** The pay of an interval was not paid (company funds or no personal account); it is not owed later. */
  jobPayMissed(e: { characterId: number; orgId: number; amount: number }): void;
  billIssued(e: { bill: BillInfo }): void;
  /** Paid, refused or cancelled: see `bill.state`. */
  billSettled(e: { bill: BillInfo }): void;
  jobAnnounced(e: { announcement: AnnouncementInfo }): void;
  /** Lot 8: an owned vehicle changed place (garage, street, impound, repair, destroyed). */
  vehicleLocationChanged(e: { vehicle: VehicleInfo }): void;
  vehicleLockChanged(e: { vehicle: VehicleInfo }): void;
  vehicleOwnerChanged(e: { vehicle: VehicleInfo }): void;
  /** The real character of the co-owner stays private: ask `vehicles.coOwnerIdentity`. */
  vehicleCoOwnerAdded(e: { vehicle: VehicleInfo }): void;
  vehicleChipIssued(e: { vehicle: VehicleInfo }): void;
  vehicleDestroyed(e: { vehicle: VehicleInfo }): void;
  vehicleDriverChanged(e: { vehicle: VehicleInfo }): void;
}
export type VehicleLocation = 'world' | 'destroyed' | 'garage' | 'repair' | 'impound';
export type VehicleOwnerRef = { kind: 'character' | 'organization'; id: number };
export interface VehiclePose { x: number; y: number; z: number; yaw: number; dimension: number }
/** An owned vehicle. Co-owners appear by registered name only, never by character. */
export interface VehicleInfo {
  plate: string; model: string; appearance: string; owner: VehicleOwnerRef; location: VehicleLocation; garageId: number | null;
  pose: VehiclePose; locked: boolean; minRank: number; lastDriverChip: string | null;
  coOwners: { registeredName: string; origin: string; addedAt: number }[];
}
/** What a plate check shows: names as registered, the chip of the last driver. */
export interface VehicleLookup {
  plate: string; model: string; location: VehicleLocation; owner: { kind: 'character' | 'organization'; name: string };
  coOwners: { registeredName: string; addedAt: number }[]; lastDriverChip: string | null;
}
export interface VehicleChipInfo { serial: string; issuedTo: number | null; origin: string; issuedAt: number; valid: boolean }
export type VehicleResult = { ok: true } | { ok: false; reason: string };
export type VehicleAccess = 'lock' | 'drive' | 'trunk' | 'garage';
/** A vehicle trunk, shaped like a player inventory. */
export interface VehicleTrunk {
  list(): readonly InventoryEntry[];
  canCarry(item: string, n: number): boolean;
  add(item: string, n: number, opts?: InventoryAddOptions): InvResult;
  remove(entryId: number, n: number): InvResult;
}
export type JobRight = 'recruit' | 'promote' | 'fire' | 'announce' | 'invoice' | 'fine' | 'account' | 'salaries';
export type OrgKind = 'company' | 'free' | 'faction';
export type JobsResult = { ok: true } | { ok: false; reason: string };
export interface JobGrade { rank: number; name: string; salary: number; rights: JobRight[] }
export interface OrgInfo { id: number; kind: OrgKind; name: string; authority: boolean; accountNumber: string | null; grades: JobGrade[]; closed: boolean }
/** `jobIndex`: position among the jobs (0 is paid in full), null for a faction; a faction is never on duty. */
export interface MembershipInfo { orgId: number; kind: OrgKind; rank: number; gradeName: string; jobIndex: number | null; onDuty: boolean }
export interface BillInfo {
  id: number; orgId: number; issuerCharacterId: number | null;
  /** Exactly one of the two debtors is set; an organisation debtor pays from its account (vehicle fines, lot 8). */
  debtorCharacterId: number | null; debtorOrgId: number | null;
  /** Vehicle references of a fine: plate and chip serial of the last driver. */
  plate: string | null; chipSerial: string | null; kind: 'invoice' | 'fine';
  amount: number; reason: string; state: 'due' | 'paid' | 'refused' | 'cancelled'; createdAt: Date; settledAt: Date | null;
}
export interface AnnouncementInfo { id: number; orgId: number; authorCharacterId: number; text: string; at: Date }
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type CallbackReply = JsonValue | Promise<JsonValue>;
export type ServerCallback = (player: RPPlayer, data: JsonValue) => CallbackReply;
export type ClientCallback = (data: JsonValue) => CallbackReply;
export type Permission =
  | 'position' | 'teleport' | 'noclip' | 'unstuck' | 'kick' | 'ban'
  | 'players' | 'give' | 'vehicle' | 'worldLocal' | 'worldServer' | 'health' | 'world' | 'bank' | 'jobs' | 'vehicles' | 'eyeGlow' | 'announce';
export type PlayerGroup = 'user' | 'admin' | 'superadmin';

export type MoneyOp = 'open' | 'close' | 'withdraw' | 'deposit' | 'transfer';
export type MoneyRefusalReason =
  | 'amount' | 'funds' | 'cash' | 'weight' | 'notFound' | 'sameAccount'
  | 'notHolder' | 'notEmpty' | 'lastPersonal' | 'closed' | 'hook' | 'dirty' | 'company' | 'biometric';
export type MoneyResult = { ok: true; balance: number } | { ok: false; reason: MoneyRefusalReason; message?: string };
export type MoneyOpenResult = MoneyResult & { number?: string };
export interface AccountInfo {
  number: string; kind: 'personal' | 'company'; label: string | null; balance: number;
  /** Character ids: server resources are trusted, they must not show them to players. */
  holders: number[]; closed: boolean;
}
export interface TxRow {
  id: number; at: Date; kind: string; amount: number; balanceAfter: number; counterpart: string | null; reason: string | null;
}
/** An operation a player does on a machine; `number` is null for `open`. */
export interface MoneyHookInput {
  characterId: number; number: string | null; to: string | null; amount: number | null; machineId: string;
}
export type MoneyHookAnswer = { refuse: string } | { fee: number };
export type MapPointIcon = 'atm' | 'counter' | 'shop' | 'garage' | 'medical' | 'police' | 'bar' | 'generic';
/** A point every client shows on the minimap, the map and the holo map; labels are 1 to 64 characters. */
export interface MapPointDef { position: Vector3; icon: MapPointIcon; label: Record<Locale, string> }
/** Lot 9: a text a resource shows; a plain string is shown as is in every language. */
export type UiText = string | Record<Locale, string>;
export type NotificationTone = 'info' | 'success' | 'warning' | 'error';
/** `durationMs` from 1000 to 30000, 5000 by default (`notifications.defaultSeconds`). */
export interface UiNotification { text: UiText; title?: UiText; tone?: NotificationTone; durationMs?: number }
/** A help prompt: the key of `action` (it follows the player's choice) or a raw `key` (`IK_…`). */
export interface UiHelp { action?: string; key?: string; text: UiText }
interface MenuItemBase { id: string; label: UiText; description?: UiText; disabled?: boolean }
export type MenuItem =
  | (MenuItemBase & { kind: 'button'; right?: UiText })
  | (MenuItemBase & { kind: 'submenu'; menu: MenuDef })
  | (MenuItemBase & { kind: 'toggle'; value: boolean })
  | (MenuItemBase & { kind: 'choice'; options: { value: string; label: UiText }[]; value: string })
  | (MenuItemBase & { kind: 'number'; min: number; max: number; step?: number; value: number })
  | (MenuItemBase & { kind: 'text'; max: number; value: string });
/** 1 to 100 items, sub-menus nested 5 deep at most. */
export interface MenuDef { title: UiText; subtitle?: UiText; items: MenuItem[] }
export type MenuValue = boolean | number | string;
/** Values of every toggle, choice, number and text item met so far, by item id. */
export type MenuValues = Record<string, MenuValue>;
/** `busy`: another screen is open; `gone`: the player left or the resource stopped. */
export type MenuResult = { item: string; values: MenuValues } | { closed: 'player' | 'busy' | 'gone' };
export interface MenuHandlers {
  onSelect(item: string, values: MenuValues): void;
  onChange?(item: string, values: MenuValues): void;
  onClose?(): void;
}
export interface MenuHandle { update(def: MenuDef): void; close(): void }
export interface InputOptions { title: UiText; label: UiText; max?: number; numeric?: boolean }
export interface ConfirmOptions { title: UiText; text: UiText }
/**
 * An action a key triggers. `id` is the short name: the SDK prefixes it with the
 * resource (`resource:id`). `category`: a core category (`general`, `emotes`,
 * `vehicles`, `jobs`, `admin`) or a label. `defaultKey`: `IK_…` or null.
 * `toggles`: the screen the action opens, so its key also closes it.
 */
export interface ActionDecl {
  id: string; label: UiText; category: string | UiText; defaultKey: string | null;
  permission?: Permission; toggles?: string;
}
export type ClientActionDef = Omit<ActionDecl, 'permission'> & { onPress(): void; onRelease?(): void };
export type * from './holophone';
/** What getCyberRP() returns on the server: the core API, plus the Holophone resource when it runs. */
export interface CyberRPSdk extends CyberRPServerApi {
  readonly holophone: import('./holophone').HolophoneApi;
}
export interface CyberRPServerApi {
  needs: {
    get(characterId: number): Needs | undefined;
    set(characterId: number, partial: Partial<Needs>): boolean;
    add(characterId: number, key: NeedKey, delta: number): boolean;
  };
  death: {
    isDown(characterId:number): boolean;
    revive(characterId:number, options?: {health?:number}): Promise<boolean>;
    respawnAtHospital(characterId:number, reason?:DeathReason): Promise<boolean>;
  };
  /** Requests glow for the calling resource; colour comes from eyeGlow.colors.
   * The most recently activated resource wins. Stopping it restores the previous one. */
  eyeGlow: {
    set(player: RPPlayer | number, on: boolean): void;
    /** Whether any resource currently requests glow. */
    isOn(player: RPPlayer | number): boolean;
  };
  money: {
    accounts(characterId: number): AccountInfo[];
    account(number: string): AccountInfo | undefined;
    /** Newest first. */
    history(number: string, offset?: number, limit?: number): Promise<TxRow[]>;
    /** SDK calls run no hook and carry no fee; the journal source is the calling resource. */
    credit(number: string, amount: number, reason: string): MoneyResult;
    /** Refused on a closed account, as on a machine. */
    debit(number: string, amount: number, reason: string): MoneyResult;
    transfer(from: string, to: string, amount: number, reason: string): MoneyResult;
    openPersonal(characterId: number): Promise<MoneyOpenResult>;
    /** A company account may have zero holders; every supplied holder must be an existing, not deleted character. */
    openCompany(label: string, holders: number[]): Promise<MoneyOpenResult>;
    close(number: string): MoneyResult;
    /** Company accounts only, including zero holders. Throws for an invalid/deleted holder; nothing changes then. Personal accounts keep exactly one holder. */
    setHolders(number: string, holders: number[]): Promise<MoneyResult>;
    /** Runs before an operation a player does on a machine: refuse it, charge a fee, or return nothing. */
    before(op: MoneyOp, handler: (input: MoneyHookInput) => MoneyHookAnswer | void): () => void;
  };
  /**
   * Organisations (lot 6). These calls do not check grade rights or duty: the
   * resource decides; `can` does check them (rights and duty) for a character.
   */
  jobs: {
    orgs(): OrgInfo[];
    org(id: number): OrgInfo | undefined;
    memberships(characterId: number): MembershipInfo[];
    onlineMembers(orgId: number): { characterId: number; playerId: number; rank: number; onDuty: boolean }[];
    can(playerOrCharacterId: RPPlayer | number, orgId: number, right: JobRight): boolean;
    /** Throws on an invalid definition (name taken, grades). A company opens its account. */
    createOrg(def: { kind: OrgKind; name: string; authority?: boolean; grades: JobGrade[] }): Promise<OrgInfo>;
    closeOrg(id: number): Promise<boolean>;
    join(orgId: number, characterId: number): Promise<JobsResult>;
    /** The top rank is refused here: name a boss with `setBoss`. */
    setRank(orgId: number, characterId: number, rank: number): Promise<JobsResult>;
    /** The old boss steps down one rank. */
    setBoss(orgId: number, characterId: number): Promise<JobsResult>;
    remove(orgId: number, characterId: number): Promise<JobsResult>;
    setDuty(characterId: number, orgId: number, on: boolean): JobsResult;
    /** `characterId` 'system' posts without an author. */
    announce(orgId: number, characterId: number | 'system', text: string): Promise<JobsResult>;
    /** Newest first; at most 100 are kept. */
    announcements(orgId: number, limit?: number): AnnouncementInfo[];
    bills: {
      /** Exactly one debtor: a character, or an organisation (`debtorOrgId`, e.g. a fleet vehicle fine with `plate` and `chipSerial`). */
      issue(input: { orgId: number; debtorCharacterId?: number; debtorOrgId?: number; plate?: string; chipSerial?: string;
        kind: 'invoice' | 'fine'; amount: number; reason: string; issuerCharacterId?: number | null }): Promise<JobsResult & { id?: number }>;
      /** Due bills of a debtor organisation. */
      dueOfOrg(orgId: number): BillInfo[];
      dueOf(characterId: number): BillInfo[];
      ofOrg(orgId: number): BillInfo[];
      /** Paid by the debtor from one of their personal accounts. */
      pay(id: number, fromNumber: string): Promise<JobsResult>;
      cancel(id: number): Promise<JobsResult>;
    };
  };
  /** Assigned doors. Decimal uint64 hashes. Resources enforce their own permissions. */
  doors: {
    list(): DoorInfo[];
    state(hash: string): DoorState | undefined;
    setState(hash: string, state: DoorState): Promise<boolean>;
  };
  /** Lot 8: owned vehicles. Like `money` and `jobs`, no right is checked: the resource decides. */
  vehicles: {
    get(plate: string): VehicleInfo | undefined;
    ofCharacter(characterId: number): VehicleInfo[];
    ofOrg(orgId: number): VehicleInfo[];
    /** The owned vehicle behind a network entity id, if any. */
    byEntity(netId: number): VehicleInfo | undefined;
    lookup(plate: string): VehicleLookup | undefined;
    /** Who answers for a fine: the registered owner, and the chip of the last driver (fleet vehicles). */
    responsible(plate: string): { owner: VehicleOwnerRef; lastDriverChip: string | null } | undefined;
    /** Default `drive`. */
    hasAccess(playerOrCharacterId: RPPlayer | number, plate: string, what?: VehicleAccess): boolean;
    /** Returns the plate; a loaded character owner gets the chip. Without `garageId` nor `pose`, throws. */
    give(input: { owner: VehicleOwnerRef; model: string; appearance?: string; garageId?: number; pose?: VehiclePose }): Promise<string>;
    /** Changes the lock (old chips void); a loaded character owner gets a new chip. */
    transfer(plate: string, owner: VehicleOwnerRef): Promise<VehicleResult>;
    addCoOwner(plate: string, characterId: number, o: { registeredName: string; origin?: 'sale' | 'hack' | 'sdk'; trace?: JsonValue }): Promise<VehicleResult>;
    removeCoOwner(plate: string, characterId: number): Promise<VehicleResult>;
    /** Server only, for investigation resources: the real character behind a registered name. */
    coOwnerIdentity(plate: string, registeredName: string): number | undefined;
    lock(plate: string): Promise<VehicleResult>;
    unlock(plate: string): Promise<VehicleResult>;
    /** Get in and drive only, for `ms` milliseconds (no lock, no trunk, no garage). */
    grantStart(plate: string, characterId: number, ms: number): void;
    store(plate: string, garageId: number): Promise<VehicleResult>;
    spawn(plate: string, pose: VehiclePose): Promise<VehicleResult>;
    impound(plate: string): Promise<VehicleResult>;
    sendToRepair(plate: string): Promise<VehicleResult>;
    /** From the impound or the repair shop to a garage. */
    release(plate: string, garageId: number): Promise<VehicleResult>;
    /** Health is not kept in lot 8: a no-op that checks the plate. */
    repair(plate: string): Promise<VehicleResult>;
    /** Deletes the vehicle, its trunk and its chips. */
    remove(plate: string): Promise<VehicleResult>;
    issueChip(plate: string, characterId: number, origin?: 'copy' | 'sdk'): Promise<VehicleResult & { serial?: string }>;
    revokeChip(serial: string): Promise<VehicleResult>;
    relock(plate: string): Promise<VehicleResult>;
    chips(plate: string): VehicleChipInfo[];
    trunk(plate: string): VehicleTrunk;
  };
  map: {
    /** Creates or replaces this resource's point `id`; throws on an invalid definition. */
    setPoint(id: string, def: MapPointDef): void;
    removePoint(id: string): void;
  };
  inventory: {
    /** Writes initial items directly in the caller's character-creation transaction. */
    seed(characterId: number, item: string, n: number, opts: {
      worn?: boolean; quality?: string; parts?: { slot: string; item: string }[];
      metadata?: Record<string, JsonValue>;
    } | undefined, tx: Db): Promise<InvResult>;
    of(p: RPPlayer | number): PlayerInventory;
    transfer(from: RPPlayer | number, to: RPPlayer | number, itemOrEntry: string | number, n: number): InvResult;
    batch(fn: () => void): InvResult;
    defineItem(def: ItemDef): void;
    registerUsable(item: string, handler: (p: RPPlayer, entry: InventoryEntry) => boolean | void): () => void;
  };
  /** Lot 9: what a player sees. Texts are resolved in the player's language. */
  ui: {
    notify(player: RPPlayer | number, n: UiNotification): void;
    menu: { open(player: RPPlayer | number, def: MenuDef): Promise<MenuResult>; close(player: RPPlayer | number): void };
    input(player: RPPlayer | number, o: InputOptions): Promise<string | null>;
    confirm(player: RPPlayer | number, o: ConfirmOptions): Promise<boolean>;
  };
  /** Lot 9: actions players bind to keys; a press runs `onPress` here, permission checked again. */
  keys: { register(def: ActionDecl, onPress: (player: RPPlayer) => void): () => void };
  callbacks: {
    register(name: string, handler: ServerCallback): () => void;
    call(player: RPPlayer | number, name: string, data?: JsonValue): Promise<JsonValue>;
  };
  permissions: {
    group(player: RPPlayer | number): PlayerGroup | undefined;
    has(player: RPPlayer | number, permission: Permission): boolean;
  };
  readonly apiMajor: number;
  players: { get(id: number): RPPlayer | undefined; all(): RPPlayer[]; byCharacterId(id: number): RPPlayer | undefined };
  on<K extends keyof CyberRPEvents>(event: K, handler: CyberRPEvents[K]): () => void;
  extensions: { register(def: ExtensionDef): Promise<void> };
  creation: { registerStep(def: CreationStepDef): void };
  identity: { registerProvider(p: IdentityProvider): void };
  i18n: { register(ns: string, dict: Record<Locale, Record<string, string>>): void;
          t(player: RPPlayer | number, key: string, vars?: Record<string, string | number>): string;
          /** declared languages whose core file loaded, in config order */
          locales(): import('./i18n').LocaleInfo[];
          defaultLocale(): Locale;
          /**
           * Reads `locales/<code>.json` of the calling resource for every declared
           * language: registers its `server` section under `ns`, keeps its `ui` section.
           * A missing or broken file is logged, never thrown.
           */
          loadFiles(ns: string): void;
          /** `ui` section of the calling resource for `locale`, over the default locale and `en` */
          uiTexts(locale: Locale): Record<string, string> };
  db: Db;
}
/** what the core hands to the SDK: the public API plus per-owner release */
export interface CyberRPCoreHandle {
  api: CyberRPServerApi;
  forOwner(owner: string): CyberRPServerApi;   // same methods, registrations tied to `owner`
  /**
   * Unregisters everything coming from `owner` synchronously, then saves its
   * extension data in the background. Called from `resourceStop`, whose
   * asynchronous part the runtime drops: the saves are best effort and usually
   * do not run, so the data rolls back to the last autosave.
   */
  releaseOwner(owner: string): Promise<void>;
}

/** The local player once their character is in play (client side). */
export interface ClientPlayerInfo { characterId: number; name: string; locale: Locale }
export type PlaceKind = 'bench' | 'couch' | 'rail' | 'wall';
export type InteractionKind = PlaceKind | 'smoke' | 'consume';

export interface CyberRPClientEvents {
  /** Local player only. A seated action has its own lifecycle within the seat's lifecycle. */
  interaction(event: { kind: InteractionKind; started: boolean }): void;
  /** Server-confirmed local glow requested by any module; emitted only on change. */
  eyeGlow(on: boolean): void;
  playerLoaded(p: ClientPlayerInfo): void;
  playerDropped(): void;
  /** the holo map opened (true) or closed (false); also mirrored by the client global meta `cyberrp:holoMap` */
  holoMap(open: boolean): void;
  /** the local player went down (true) or got back up (false); emitted only on change */
  down(down: boolean): void;
}
export interface LoadingScreenOptions {
  title: string;
  detail?: string;
  /** Percentage of real progress, from 0 to 100. Omit when progress is unknown. */
  progress?: number;
  /** Safety timeout in milliseconds. Defaults to 45 seconds. */
  timeoutMs?: number;
}

export interface LoadingTicket {
  update(patch: Partial<Omit<LoadingScreenOptions, 'timeoutMs'>>): void;
  end(): void;
}

/** What `getCyberRP()` returns on the client. */
export interface CyberRPClientApi {
  /** Requests local glow under this resource's name; colour is configured on the server.
   * isOn reflects the last server state for any module, not a pending request.
   * `sub` ([a-z0-9_-]+) requests under `<resource>:<sub>`, a second colour key. */
  eyeGlow: { set(on: boolean, sub?: string): void; isOn(): boolean };
  /** While on, V's crouch actions are swallowed: a screen handing the input to the game with CTRL
   * (like the map and the inventory) must not crouch V. Released when this resource stops. */
  crouchBlock: { set(on: boolean): void };
  /** While on, third person (Immersive Third Person) gives way to first person, F4 does nothing, and it comes back after.
   * For a screen drawn in front of V's eyes, like the map. Released when this resource stops. */
  firstPerson: { set(on: boolean): void };
  loading: { begin(options: LoadingScreenOptions): LoadingTicket };
  /** Lot 9: notifications, help prompts and menus drawn by the core page. */
  ui: {
    notify(n: UiNotification): void;
    help: { show(id: string, h: UiHelp): void; hide(id: string): void };
    /** Throws when another screen is open; opening a menu closes this resource's previous one. */
    menu: { open(def: MenuDef, handlers: MenuHandlers): MenuHandle };
    input(o: InputOptions): Promise<string | null>;
    confirm(o: ConfirmOptions): Promise<boolean>;
  };
  /**
   * Lot 9: actions the player can bind to keys (Escape › Raccourcis). `def.id` is
   * the short name (`hello` becomes `resource:hello`); `keyOf` and a help's
   * `action` take the short name of this resource's action or a full `resource:name`.
   */
  keys: { register(def: ClientActionDef): () => void; keyOf(id: string): string | null };
  callbacks: {
    register(name: string, handler: ClientCallback): () => void;
    call(name: string, data?: JsonValue): Promise<JsonValue>;
  };
  readonly apiMajor: number;
  /** undefined until the server loaded the character, and after it dropped */
  readonly player: ClientPlayerInfo | undefined;
  on<K extends keyof CyberRPClientEvents>(event: K, handler: CyberRPClientEvents[K]): () => void;
}
/** What the cyberrp client resource exposes through `mp.exports` (`getApi`). */
export interface CyberRPClientHandle {
  /** Absent on older cores. Requests are scoped to the calling resource. */
  eyeGlow?: { set(owner: string, on: boolean): void; isOn(): boolean; releaseOwner(owner: string): void };
  /** Absent on older cores. `owner` is the calling resource. */
  crouchBlock?: { set(owner: string, on: boolean): void; releaseOwner(owner: string): void };
  /** Absent on older cores. `owner` is the calling resource. */
  firstPerson?: { set(owner: string, on: boolean): void; releaseOwner(owner: string): void };
  callbacks: {
    register(owner: string, name: string, handler: ClientCallback): () => void;
    call(owner: string, name: string, data?: JsonValue): Promise<JsonValue>;
  };
  /** Lot 9; absent on an older core. `owner` is the calling resource. */
  ui?: {
    notify(owner: string, n: UiNotification): void;
    help: { show(owner: string, id: string, h: UiHelp): void; hide(owner: string, id: string): void };
    menu: { open(owner: string, def: MenuDef, handlers: MenuHandlers): MenuHandle };
    input(owner: string, o: InputOptions): Promise<string | null>;
    confirm(owner: string, o: ConfirmOptions): Promise<boolean>;
    /** Removes everything `owner` showed (its resource stopped). */
    releaseOwner(owner: string): void;
  };
  /** Lot 9; `def.id` is already prefixed with the resource. */
  keys?: { register(owner: string, def: ClientActionDef): () => void; keyOf(id: string): string | null; releaseOwner(owner: string): void };
  apiMajor: number;
  getPlayer(): ClientPlayerInfo | undefined;
  on<K extends keyof CyberRPClientEvents>(event: K, handler: CyberRPClientEvents[K]): () => void;
}
