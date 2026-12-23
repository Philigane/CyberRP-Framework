import { restoreFor } from './needs/model';
import type { createEyeGlow } from './eye-glow';
import { API_MAJOR } from '@cyberrp/sdk/server';
import type {
  CyberRPEvents,
  Locale,
  NotificationTone,
  RPPlayer,
  Vector3,
} from '@cyberrp/sdk/types';
import type { CallbackRequest } from '../../shared/callbacks';
import type { MapPoint } from '../../shared/holo-map';
import inventoryCatalog from '../../shared/inventory-catalog.json';
import type { ProposalView } from '../../shared/jobs-ui';
import type { Button, MachineFeedItem } from '../../shared/money';
import { type ActionDecl, resolveText, type UiConfig } from '../../shared/ui';
import { createAdminBank } from './admin/bank';
import { loadAccountBans } from './admin/bans';
import type {
  AdminAction,
  AdminDeps,
  AdminFlightState,
  UnstuckRequest,
} from './admin/commands';
import { createAdminGive } from './admin/give';
import type { AdminOutcome, Announcement } from '../../shared/admin-tools';
import { loadAdminGroups } from './admin/groups';
import { createAdminJobs } from './admin/jobs';
import { createAdminAnnounce } from './admin/announce';
import { createAdminPlaces, placesRepo } from './admin/places';
import { createAdminPeople } from './admin/people';
import { hasPermission } from './admin/permissions';
import { createAdminDoors } from './admin/doors';
import { createAdminVehicles } from './admin/vehicles';
import { createAdminWorld } from './admin/world';
import { buildCoreHandle } from './api/api';
import { installHandshake } from './api/handshake';
import type { CyberRPConfig } from './config/config';
import { keyConfigDefaults, rescuePoint } from './config/config';
import { CharacterSaver } from './core/character-saver';
import { Emitter } from './core/emitter';
import { ExtensionRegistry } from './core/extension-registry';
import { PlayerRegistry } from './core/player-registry';
import { createCoreSteps } from './creation/core-steps';
import { CreationFlow, type CreationUi } from './creation/creation-flow';
import { DraftAutosave, startDraftPurge } from './creation/draft-autosave';
import { StepRegistry } from './creation/step-registry';
import type { ClosableDb } from './db/mariadb-db';
import { coreMigrations } from './db/migrations';
import { runMigrations } from './db/migrator';
import { I18n } from './i18n/i18n';
import enFile from '../../locales/en.json';
import frFile from '../../locales/fr.json';
import { LocaleRegistry } from './i18n/locale-registry';
import { setCoreTexts } from '../../shared/core-texts';
import type { LocaleState } from '../../shared/locale';
import { devProvider } from './identity/dev-provider';
import { IdentityRegistry } from './identity/identity-registry';
import { createLocalProvider } from './identity/local-provider';
import { RateLimiter } from './identity/rate-limiter';
import { createCatalog } from './inventory/catalog';
import { createGround, type Ground } from './inventory/ground';
import type { Mirror } from './inventory/mirror';
import { createInventoryRpc, type InventoryRpc } from './inventory/rpc';
import type { GroundPile, InvView } from './inventory/schemas';
import { createInventoryService } from './inventory/service';
import { createBills } from './jobs/bills';
import { createInteractions, type Proposal } from './jobs/interact';
import { createPayroll } from './jobs/payroll';
import { createJobsRpc } from './jobs/rpc';
import { announcementInfo, billInfo, createJobsSdk } from './jobs/sdk';
import { createJobsService } from './jobs/service';
import { createTerminalSessions } from './jobs/terminal-session';
import { createMapPoints } from './map/points';
import { createMachineFeed } from './money/feed';
import { createHooks } from './money/hooks';
import { createMachineRegistry } from './money/machines';
import { createMoneySdk } from './money/sdk';
import { createMoneyService } from './money/service';
import { createSessions } from './money/session';
import { readMpPosition } from './mp-position';
import { purgeDrafts } from './repos/drafts.repo';
import {
  type RestartRow,
  writeRestartSessions,
} from './repos/restart-sessions.repo';
import {
  readServerSetting,
  writeServerSetting,
} from './repos/server-settings.repo';
import {
  RestartRecovery,
  snapshotForRestart,
} from './restart/restart-recovery';
import { createRpcHandlers, type RpcHandlers } from './rpc/handlers';
import { SessionManager, type SessionUi } from './session/session-manager';
import { createServerActions, type ServerActions } from './ui/keys';
import type { ServerMenus } from './ui/menus';
import type { Notifier } from './ui/notify';
import { createVehicleActions } from './vehicles/actions';
import { createGarageSessions } from './vehicles/garage-session';
import { createVehiclesSdk, vehicleInfo } from './vehicles/sdk';
import { createNeedsService } from './needs/service';
import { createNeedsSdk, wireNeeds } from './needs/sdk';
import {createDeathService} from './death/service';
import {createDeathSdk} from './death/sdk';
import type {DeathSettings,DeathState,WakeRequest,DeathResume} from './death/schema';
import { wireDoors } from './doors';
import { createDoorService } from './doors/service';
import { doorRepo } from './doors/repo';
import { createDoorsSdk } from './doors/sdk';
import { createVehicleService } from './vehicles/service';
import { createTrunks } from './vehicles/trunk';
import {
  createVehicleWorld,
  type VehicleMp,
  type VehicleState,
} from './vehicles/world';
import { createBagFeed } from './world/bag-feed';
import { BAG_MODEL_PATH, createBagObjects } from './world/bag-objects';
import { createBagRegistrar } from './world/bag-registry';
import { createWorldEntities, type WorldEntities } from './world/entities';

/** The part of `mp` the bootstrap needs. */
export interface BootMp {
  events: {
    on(event: string, handler: (...args: any[]) => unknown): void;
    off?(event: string, handler: (...args: any[]) => unknown): void;
    emit(event: string, ...args: any[]): void;
  };
  players: {
    at(id: number):
      | {
          vehicle?: unknown;
          /** `[x, y, z]` on the server runtime: read through readMpPosition */
          position: unknown;
          yaw: number;
          dimension?: number;
          ip: string;
          nickname: string;
          kick(reason?: string): void;
        }
      | undefined;
  };
  vehicles?: VehicleMp;
  objects?: {
    create(options: {
      model: unknown;
      position: number[];
      dimension?: number;
    }): { id: number };
    destroy(id: number): void;
  };
  hashes?: { resref(path: string): unknown };
}

/** Everything that crosses the network (RPC triggers and procedures). */
export interface Transport {
  keyActions?(id: number, list: ActionDecl[]): void;
  /** Lot 9: the `notifications` config, sent when the character is loaded. */
  uiConfig?(id: number, config: UiConfig): void;
  keysConfig?(
    id: number,
    config: import('../../shared/key-config').KeyConfig,
  ): void;
  deathResume?(id: number, request: DeathResume): void;
  needsSettings?(id: number, value: import('./needs/schema').NeedsSettings): void;
  needsState?(id: number, value: import('@cyberrp/sdk/types').Needs): void;
  needsStarve?(id: number, fraction: number): void;
  deathSettings?(id:number,settings:DeathSettings):void;
  deathState?(id:number,state:DeathState):void;
  requestWake?(id:number,request:WakeRequest):Promise<boolean>;
  doorsSync?(id: number, message: import('./doors/schema').DoorSyncMessage): void;
  vehiclesState?(
    id: number,
    state: { keys: { lock: string; trunk: string }; items: VehicleState[] },
  ): void;
  vehiclesLocate?(id: number, point: { x: number; y: number; z: number }): void;
  inventoryMirror?(id: number, mirror: Mirror): void;
  inventoryChanged?(id: number, view: InvView): void;
  inventoryUse?(id: number, item: string): void;
  inventoryBags?(id: number, piles: GroundPile[]): void;
  moneyMachines?(id: number, items: MachineFeedItem[]): void;
  /** The proposal window of a face-to-face target; null closes it. */
  jobsProposal?(id: number, proposal: ProposalView | null): void;
  /** the full list of resource map points */
  mapPoints?(id: number, points: MapPoint[]): void;
  /** `setLocale` carries the whole language state (code, default, offered languages, texts) */
  session: Omit<SessionUi, 'setLocale'> & { setLocale(id: number, state: LocaleState): void };
  creation: CreationUi;
  callClientCallback?(id: number, input: CallbackRequest): Promise<string>;
  teleport(mpPlayerId: number, position: Vector3, yaw?: number): void;
  /** Lot 9: shown as a notification; the tone is guessed from the text when absent. */
  adminNotice(
    mpPlayerId: number,
    message: string,
    tone?: NotificationTone,
  ): void;
  /** F7 announcements: shown as a banner on the page of the player. */
  adminAnnounce?(mpPlayerId: number, a: Announcement): void;
  /** Lot 9: notifications and menus of the SDK (`ui`), owner-first. */
  ui?: { notifier: Notifier; menus: ServerMenus };
  adminPosition(mpPlayerId: number, position?: Vector3): void;
  adminNoclip(mpPlayerId: number, enabled: boolean): void;
  adminStealth(mpPlayerId: number, enabled: boolean): boolean;
  publishAdminStealth(): void;
  adminFlightState(id: number, state: AdminFlightState): void;
  requestUnstuck(mpPlayerId: number, request: UnstuckRequest): void;
  playerLoaded(
    mpPlayerId: number,
    info: { characterId: number; name: string; locale: Locale },
  ): void;
  /** registers the client procedures; called only once the core is up */
  apply(handlers: RpcHandlers, keys?: ServerActions): void;
}

type Timer = unknown;

/** Machine sessions and screens advance four times a second. */
const MACHINE_TICK_MS = 250;

export interface BootDeps {
  eyeGlow?: ReturnType<typeof createEyeGlow>;
  outfit?: import('./outfit').OutfitHooks;
  registerCigarette?(inventory: ReturnType<ReturnType<typeof createInventoryService>['forOwner']>): void;
  mp: BootMp;
  admin?: {
    bind(deps: AdminDeps | undefined): void;
    forgetPlayer(id: number): unknown;
    autoUnstuck?(id:number):boolean;
    confirmUnstuck(
      id: number,
      requestId: number,
      position: Vector3,
    ): Promise<void>;
    menuState(id: number): AdminFlightState | null;
    executeMenuAction(
      id: number,
      input: AdminAction,
    ): AdminOutcome | Promise<AdminOutcome>;
    stopFlight(id: number): void;
  };
  skipSpawnBodyProbe?: (characterId: number) => boolean;
  loadConfig(): CyberRPConfig;
  createDb(cfg: CyberRPConfig['db']): Promise<ClosableDb>;
  createTransport(): Transport;
  log(message: string, error?: unknown): void;
  /** reads a file of a resource (`mp.resources.loadFile`); absent: the core's bundled fr/en files only */
  readResourceFile?(resource: string, path: string): string;
  now?: () => number;
  setIntervalFn?: (fn: () => void, ms: number) => Timer;
  clearIntervalFn?: (t: Timer) => void;
}

export interface RunningCore {
  keyActions: ServerActions;
  /** stop sequence; also bound to `resourceStop` */
  stop(): Promise<void>;
  /** world-entity registry, for admin features that create entities outside the core */
  worldEntities: WorldEntities;
}

/** The core's own fr/en files, bundled: used when no file reader is given (tests). */
function bundledLocaleFile(resource: string, path: string): string {
  if (resource === 'cyberrp' && path === 'locales/fr.json') return JSON.stringify(frFile);
  if (resource === 'cyberrp' && path === 'locales/en.json') return JSON.stringify(enFile);
  throw new Error('not bundled');
}

const RESTART_TTL_SECONDS = 120;
/**
 * The runtime does not wait for the asynchronous part of resourceStop (seen in
 * game: nothing after the first await runs), so the restart rows are kept
 * current while the core runs rather than written only at the stop.
 */
const RESTART_REFRESH_MS = 10_000;
/** Longest wait for pending bank writes at the stop. */
const MONEY_STOP_MS = 5_000;

/**
 * Starts the core in order: config, db, migrations, registries, restart
 * recovery, draft purge, handshake, events and timers. A failing restart
 * recovery or draft purge is logged and skipped; any other error is logged and
 * aborts the startup: before the handshake, third-party SDKs keep getting
 * CyberRPUnavailable; after it, the handshake is removed and
 * `cyberrp:stopping` is announced so connected SDKs drop the dead core.
 */
export async function startCore(d: BootDeps): Promise<RunningCore | undefined> {
  const now = d.now ?? Date.now;
  const setIntervalFn = d.setIntervalFn ?? setInterval;
  const clearIntervalFn =
    d.clearIntervalFn ??
    ((t) => clearInterval(t as ReturnType<typeof setInterval>));
  let db: ClosableDb | undefined;
  let handshake: ReturnType<typeof installHandshake> | undefined;

  try {
    // 1-3. config, database, core migrations
    const config = d.loadConfig();
    db = await d.createDb(config.db);
    await runMigrations(db, 'cyberrp', coreMigrations);
    const coreDb = db;
    const adminGroups = d.admin ? await loadAdminGroups(coreDb) : undefined;
    const accountBans = await loadAccountBans(coreDb);

    // 4. registries and managers
    const transport = d.createTransport();
    const i18n = new I18n(config.defaultLocale);
    const localeRegistry = new LocaleRegistry({
      declared: config.locales,
      defaultLocale: config.defaultLocale,
      read: d.readResourceFile ?? bundledLocaleFile,
      log: (m) => d.log(m),
    });
    localeRegistry.load('cyberrp', '', i18n);
    // Shared multi-language labels (menus) know every declared language.
    for (const { code } of localeRegistry.locales())
      setCoreTexts(code, localeRegistry.uiTexts('cyberrp', code), config.defaultLocale);
    const localeState = (locale: Locale): LocaleState => ({
      locale,
      defaultLocale: config.defaultLocale,
      locales: localeRegistry.locales(),
      texts: localeRegistry.uiTexts('cyberrp', locale),
      native: config.nativeLanguage,
    });
    const emitter = new Emitter<CyberRPEvents>((m, e) => d.log(m, e));
    const identity = new IdentityRegistry();
    // Only when selected: the config already refuses 'dev' in production.
    if (config.identityProvider === 'dev')
      identity.register(devProvider, 'core');
    identity.register(
      createLocalProvider(coreDb, new RateLimiter(), now, {
        defaultLocale: config.defaultLocale,
      }),
      'core',
    );
    if (!identity.get(config.identityProvider)) {
      // Third-party providers register after the handshake; only warn.
      d.log(
        `CyberRP: identity provider "${config.identityProvider}" is not registered yet`,
      );
    }

    const mpPlayer = (id: number) => d.mp.players.at(id);
    const getPlayerInfo = (id: number) => {
      const p = mpPlayer(id);
      return { ip: p?.ip ?? '', nickname: p?.nickname ?? '' };
    };
    let saver: CharacterSaver | undefined;
    const players = new PlayerRegistry({
      // Player gone or bad values: the last known position, never the origin.
      getMpPosition: (id) =>
        readMpPosition(mpPlayer(id)?.position) ??
        players.state(id)?.character.position ?? { x: 0, y: 0, z: 0 },
      teleport: (id, p, yaw) => {
        if (canTravel(id)) transport.teleport(id, p, yaw);
        else d.log('CyberRP: teleport blocked #' + id);
      },
      kick: (id, reason) => mpPlayer(id)?.kick(reason),
      save: (p) => saver?.save(p.id) ?? Promise.resolve(),
    });
    const keyActions = createServerActions({
      players: () =>
        players
          .all()
          .filter((p) => p.isValid())
          .map((p) => p.id),
      can: (id, permission) => {
        const player = players.get(id);
        return (
          !!player &&
          !!adminGroups &&
          hasPermission(adminGroups.get(player.accountId), permission)
        );
      },
      now,
      log: (m) => d.log(m),
      send: (id, list) => {
        const locale = players.get(id)?.locale ?? config.defaultLocale;
        transport.keyActions?.(
          id,
          list.map((a) => ({
            ...a,
            label: resolveText(a.label, locale),
            category: resolveText(a.category, locale),
          })),
        );
      },
    });
    emitter.on(
      'playerDropped',
      ({ playerId }) => keyActions.dropped(playerId),
      'cyberrp',
    );
    const extensions = new ExtensionRegistry({
      db: coreDb,
      players: () => players.states(),
      log: (m, e) => d.log(m, e),
    });
    const itemCatalog = createCatalog(inventoryCatalog, config.inventory);
    const inventory = createInventoryService({
      db: coreDb,
      players,
      emitter,
      i18n,
      config: config.inventory,
      catalog: itemCatalog,
      log: d.log,
    });
    const worldEntities = createWorldEntities({
      now,
      locate: (e) =>
        e.ref === undefined
          ? undefined
          : readMpPosition(d.mp.vehicles?.at(e.ref)?.position),
    });
    const bagObjects = createBagObjects({
      create: (pile) => {
        const { objects, hashes } = d.mp;
        if (!objects || !hashes) throw new Error('mp.objects unavailable');
        return objects.create({
          model: hashes.resref(BAG_MODEL_PATH),
          position: [pile.x, pile.y, pile.z],
          dimension: pile.dimension,
        }).id;
      },
      destroy: (id) => d.mp.objects?.destroy(id),
      log: d.log,
    });
    const bagFeed = createBagFeed({
      piles: () => ground.all(),
      players: () =>
        players
          .all()
          .filter((p) => p.isValid())
          .map((p) => p.id),
      position: (id) => players.get(id)?.getPosition(),
      dimension: (id) => d.mp.players.at(id)?.dimension ?? 0,
      radius: config.inventory.groundBagRadius,
      send: (id, piles) => transport.inventoryBags?.(id, piles),
      log: (m) => d.log(m),
    });
    const registerBag = createBagRegistrar({
      entities: worldEntities,
      removePile: (id) => {
        ground.remove(id);
      },
    });
    let dropper: RPPlayer | number | undefined;
    const groundBase: Ground = createGround({
      db: coreDb,
      inventory,
      ttlMinutes: config.inventory.groundTtlMinutes,
      now,
      onChange: () => inventoryRpc.refreshOpen(),
      onCreate: (pile) => {
        const state =
          dropper === undefined
            ? undefined
            : players.state(typeof dropper === 'number' ? dropper : dropper.id);
        bagObjects.show(pile);
        registerBag(
          pile,
          state
            ? {
                accountId: state.accountId,
                characterId: state.character.id,
                name: `${state.character.firstname} ${state.character.lastname}`,
              }
            : null,
        );
        bagFeed.dirty();
      },
      onUpdate: () => bagFeed.dirty(),
      onRemove: (pileId, reason) => {
        bagObjects.hide(pileId);
        if (reason !== 'removed') worldEntities.forget('bag', pileId);
        bagFeed.dirty();
      },
    });
    // onCreate has no dropper argument: the wrapper records who is dropping for the synchronous call.
    const ground: Ground = {
      ...groundBase,
      drop: (player, ...args) => {
        dropper = player;
        try {
          return groundBase.drop(player, ...args);
        } finally {
          dropper = undefined;
        }
      },
    };
    try {
      await ground.load();
    } catch (error) {
      d.log('CyberRP: [inventory] ground load failed', error);
    }
    for (const pile of ground.all()) {
      bagObjects.show(pile);
      registerBag(pile, null);
    }
    await extensions.register(inventory.extension, 'cyberrp');
    d.registerCigarette?.(inventory.forOwner('cyberrp'));
    // Balances live in memory: a failed load aborts the startup rather than run on wrong balances.
    const money = createMoneyService({
      db: coreDb,
      inventory,
      players,
      emitter,
      config: config.money,
      inventoryConfig: config.inventory,
      log: d.log,
    });
    await money.load();
    const opened = await money.ensurePersonalAccounts();
    if (opened)
      d.log(`CyberRP: [money] opened ${opened} missing personal account(s)`);
    const jobs = createJobsService({
      db: coreDb,
      money,
      config: config.jobs,
      log: d.log,
    });
    await jobs.load();
    const vehicles = createVehicleService({
      db: coreDb,
      queue: money.writeQueue,
      jobs,
      inventory,
      players,
      config: config.vehicles,
      now,
      log: d.log,
    });
    await vehicles.load();
    const doors = createDoorService({
      repo: doorRepo(coreDb), range: config.doors.range,
      player(id) {
        const p = players.get(id);
        const mp = d.mp.players.at(id);
        if (!p?.isValid() || !mp) return;
        return { characterId: p.character.id, members: vehicles.memberships(p.character.id),
          position: { ...p.getPosition(), dimension: mp.dimension ?? 0 } };
      },
    });
    await doors.load();
    // CyberMP exposes the dimension server-side. An empty view suspends client enforcement.
    const doorDimensions = new Map<number, number>();
    const doorRpc = wireDoors({
      service: doors,
      ids: () => players.all().filter(p => p.isValid()).map(p => p.id),
      send(id, items) {
        const locale = players.get(id)?.locale ?? config.defaultLocale;
        const dimension = mpPlayer(id)?.dimension ?? 0;
        doorDimensions.set(id,dimension);
        transport.doorsSync?.(id, { sharedKey: config.doors.toggleKey === config.vehicles.lockKey, items: dimension === 0 ? items : [], config: config.doors, prompts: {
          open: i18n.t(locale, 'doors.prompt.open'), close: i18n.t(locale, 'doors.prompt.close'),
        } });
      },
      emit: event => emitter.emit('door', event),
      notify: (id,key,ok) => transport.adminNotice(id,
        i18n.t(players.get(id)?.locale ?? config.defaultLocale, key), ok ? 'success' : 'warning'),
    });
    const vehicleWorld = createVehicleWorld({
      vehicles,
      registry: worldEntities,
      players,
      config: config.vehicles,
      now,
      log: d.log,
      mp: d.mp.vehicles ?? {
        create: () => undefined,
        destroy: () => {},
        exists: () => false,
        at: () => undefined,
      },
      dimension: (id) => d.mp.players.at(id)?.dimension ?? 0,
      send: (id, items) =>
        transport.vehiclesState?.(id, {
          keys: {
            lock: config.vehicles.lockKey,
            trunk: config.vehicles.trunkKey,
          },
          items,
        }),
    });
    const vehicleActions = createVehicleActions({
      vehicles,
      world: vehicleWorld,
      players,
      config: config.vehicles,
      now,
      log: d.log,
    });
    const trunks = createTrunks({
      inventory,
      vehicles,
      world: vehicleWorld,
      catalog: itemCatalog,
      config,
      db: coreDb,
      queue: money.writeQueue,
      now,
    });
    await trunks.load();
    const vehicleEvents = {
      location: 'vehicleLocationChanged',
      lock: 'vehicleLockChanged',
      owner: 'vehicleOwnerChanged',
      coOwner: 'vehicleCoOwnerAdded',
      chip: 'vehicleChipIssued',
      destroyed: 'vehicleDestroyed',
      driver: 'vehicleDriverChanged',
    } as const;
    for (const [event, name] of Object.entries(vehicleEvents) as [
      keyof typeof vehicleEvents,
      (typeof vehicleEvents)[keyof typeof vehicleEvents],
    ][]) {
      vehicles.on(event, (v) =>
        emitter.emit(name, {
          vehicle: vehicleInfo(v, vehicles.coOwners(v.plate)),
        }),
      );
    }
    vehicleWorld.start();
    d.mp.events.on(
      'playerEnterVehicle',
      (playerId: number, vehicleId: number, seat: number) =>
        vehicleWorld.enter(playerId, vehicleId, seat),
    );
    d.mp.events.on('playerExitVehicle', (playerId: number, vehicleId: number) =>
      vehicleWorld.exit(playerId, vehicleId),
    );
    d.mp.events.on('vehicleDespawn', (vehicleId: number) =>
      vehicleWorld.vehicleDespawn(vehicleId),
    );
    const payroll = createPayroll({
      jobs,
      money,
      config: config.jobs,
      now,
      online: () =>
        players
          .all()
          .filter((p) => p.isValid())
          .map((p) => p.character.id),
      t: (characterId, key, vars) =>
        i18n.t(
          players.byCharacterId(characterId)?.locale ?? config.defaultLocale,
          key,
          vars,
        ),
      notify: (characterId, key, vars) => {
        const player = players.byCharacterId(characterId);
        if (player?.isValid())
          transport.adminNotice(
            player.id,
            i18n.t(player.locale, key, vars),
            key === 'jobs.pay.paid' ? 'success' : 'warning',
          );
      },
      paid: ({ ok, ...e }) => emitter.emit(ok ? 'jobPaid' : 'jobPayMissed', e),
      log: d.log,
    });
    const bills = createBills({
      db: coreDb,
      jobs,
      money,
      config: config.jobs,
      now: () => new Date(now()),
      log: d.log,
    });
    await bills.load();
    // SDK events of lot 6.
    jobs.events.on('memberChanged', (e) =>
      emitter.emit('jobMemberChanged', {
        orgId: e.orgId,
        characterId: e.characterId,
      }),
    );
    jobs.events.on('dutyChanged', (e) =>
      emitter.emit('jobDutyChanged', {
        orgId: e.orgId,
        characterId: e.characterId,
        onDuty: e.onDuty,
      }),
    );
    jobs.events.on('announced', (a) =>
      emitter.emit('jobAnnounced', { announcement: announcementInfo(a) }),
    );
    bills.events.on('issued', (b) =>
      emitter.emit('billIssued', { bill: billInfo(b) }),
    );
    bills.events.on('settled', (b) =>
      emitter.emit('billSettled', { bill: billInfo(b) }),
    );
    /** Filled by the jobs RPC (proposal window of the target's browser). */
    const proposalSink: {
      send(playerId: number, proposal: Proposal | null): void;
    } = { send: () => {} };
    const interactions = createInteractions({
      jobs,
      bills,
      config: config.jobs,
      now,
      log: d.log,
      players: {
        ids: () =>
          players
            .all()
            .filter((p) => p.isValid())
            .map((p) => p.id),
        characterId: (id) => {
          const p = players.get(id);
          return p?.isValid() ? p.character.id : undefined;
        },
        name: (id) => {
          const p = players.get(id);
          return p
            ? `${p.character.firstname} ${p.character.lastname}`
            : undefined;
        },
        position: (id) => {
          const p = players.get(id);
          return p?.isValid() ? p.getPosition() : undefined;
        },
      },
      send: (playerId, proposal) => proposalSink.send(playerId, proposal),
    });
    const jobsRpc = createJobsRpc({
      jobs,
      bills,
      money,
      interactions,
      log: d.log,
      characterId: (id) => {
        const p = players.get(id);
        return p?.isValid() ? p.character.id : undefined;
      },
      onlineName: (characterId) => {
        const p = players.byCharacterId(characterId);
        return p?.isValid()
          ? `${p.character.firstname} ${p.character.lastname}`
          : undefined;
      },
    });
    proposalSink.send = (playerId, proposal) => {
      try {
        transport.jobsProposal?.(
          playerId,
          proposal && jobsRpc.proposalView(playerId, proposal),
        );
      } catch (error) {
        d.log('CyberRP: [jobs] proposal not sent', error);
      }
    };
    emitter.on(
      'characterDeleted',
      ({ characterId }) => {
        payroll.reset(characterId);
        bills.debtorGone(characterId);
        void jobs
          .characterDeleted(characterId)
          .catch((error) =>
            d.log('CyberRP: [jobs] character deletion failed', error),
          );
        void vehicles
          .characterDeleted(characterId)
          .catch((error) =>
            d.log('CyberRP: [vehicles] character deletion failed', error),
          );
      },
      'cyberrp',
    );
    // A departure cancels the leaver's dues to that organisation (the jobs service does it in the database).
    jobs.events.on('memberChanged', ({ orgId, characterId }) => {
      if (!jobs.membershipsOf(characterId).some((m) => m.orgId === orgId))
        bills.debtorGone(characterId, orgId);
    });
    // Closing an organisation cancels the bills it issued or owes (same split).
    jobs.events.on('closed', ({ orgId }) => bills.orgClosed(orgId));
    function syncJobs(player: RPPlayer) {
      const state = players.state(player.id);
      if (!state || state.character.id !== player.character.id) return;
      const memberships = jobs.membershipsOf(player.character.id);
      state.ext.jobs = {
        ok: true,
        data: {
          memberships,
          onDuty: memberships
            .filter((m) => jobs.isOnDuty(player.character.id, m.orgId))
            .map((m) => m.orgId),
        },
      };
    }
    emitter.on(
      'playerLoaded',
      (player) => {
        jobs.playerLoaded(player.character.id);
        payroll.reset(player.character.id);
        syncJobs(player);
      },
      'cyberrp',
    );
    emitter.on(
      'playerDropped',
      ({ playerId, characterId }) => {
        jobs.playerDropped(characterId);
        payroll.reset(characterId);
        interactions.drop(playerId);
      },
      'cyberrp',
    );
    const refreshJobs = ({ characterId }: { characterId: number }) => {
      const player = players.byCharacterId(characterId);
      if (player?.isValid()) { syncJobs(player); doorRpc.sync(player.id); }
    };
    jobs.events.on('memberChanged', refreshJobs);
    jobs.events.on('dutyChanged', refreshJobs);
    jobs.events.on('memberChanged', ({ orgId }) =>
      vehicles.memberChanged(orgId),
    );
    jobs.events.on('dutyChanged', ({ orgId }) => vehicles.memberChanged(orgId));
    jobs.events.on('closed', ({ orgId }) => {
      doorRpc.broadcast();
      void vehicles
        .organizationClosed(orgId)
        .catch((error) =>
          d.log('CyberRP: [vehicles] organization closure failed', error),
        );
    });
    emitter.on(
      'playerLoaded',
      (player) => vehicleWorld.arrived(player.id),
      'cyberrp',
    );
    emitter.on(
      'playerDropped',
      ({ playerId }) => {
        doorDimensions.delete(playerId);
        vehicleWorld.disconnected(playerId);
        trunks.close(playerId);
      },
      'cyberrp',
    );
    emitter.on(
      'playerDropped',
      ({ playerId }) => transport.ui?.menus.dropped(playerId),
      'cyberrp',
    );
    emitter.on('inventory:changed', () => vehicleWorld.tick(now()), 'cyberrp');
    const machines = createMachineRegistry({
      db: coreDb,
      spawn: (model, pos, _yaw, dimension) => {
        const { objects, hashes } = d.mp;
        if (!objects || !hashes) return undefined;
        return objects.create({
          model: hashes.resref(model),
          position: [pos.x, pos.y, pos.z],
          dimension,
        }).id;
      },
      despawn: (id) => d.mp.objects?.destroy(id),
      log: d.log,
    });
    // A failed machine load only leaves the world without machines; balances are unaffected.
    try {
      await machines.load();
    } catch (error) {
      d.log('CyberRP: [money] machine load failed', error);
    }
    const moneyHooks = createHooks({ log: d.log });
    const bankPlayerInfo = (id: number) => {
      const player = players.get(id);
      if (!player?.isValid()) return undefined;
      const { entries } = inventory.inventoryInternal.snapshot(player);
      return {
        characterId: player.character.id,
        name: player.name,
        locale: player.locale,
        position: player.getPosition(),
        dimension: d.mp.players.at(id)?.dimension ?? 0,
        cash: entries.reduce(
          (n, e) => n + (e.item === 'cash' ? e.quantity : 0),
          0,
        ),
      };
    };
    const bankSessions = createSessions({
      money,
      machines,
      hooks: moneyHooks,
      i18n,
      config: config.money,
      now,
      playerInfo: bankPlayerInfo,
      bills: {
        dueOf: (id) => bills.dueOf(id),
        pay: (id, debtor, from) => bills.pay(id, debtor, from),
        orgName: (id) => jobs.org(id)?.name ?? '',
      },
      log: d.log,
    });
    const terminalSessions = createTerminalSessions({
      jobs,
      bills,
      money,
      machines,
      i18n,
      now,
      vehicles: {
        ofOrg: (id) => vehicles.ofOrg(id),
        setMinRank: (plate, rank) => vehicles.setMinRank(plate, rank),
      },
      config: { ...config.money, salaryMax: config.jobs.salaryMax },
      playerInfo: (id) => bankPlayerInfo(id),
      online: (characterId) => !!players.byCharacterId(characterId)?.isValid(),
      names: async (ids) => {
        const out = new Map<number, string>();
        if (!ids.length) return out;
        const rows = await coreDb.query<{
          id: number;
          firstname: string;
          lastname: string;
        }>(
          `SELECT id, firstname, lastname FROM characters WHERE id IN (${ids.map(() => '?').join(', ')})`,
          ids,
        );
        for (const r of rows)
          out.set(Number(r.id), `${r.firstname} ${r.lastname}`);
        return out;
      },
      log: d.log,
    });
    const garageSessions = createGarageSessions({
      vehicles,
      world: vehicleWorld,
      jobs,
      money,
      machines,
      i18n,
      now,
      config: { ...config.money, ...config.vehicles },
      playerInfo: (id) => bankPlayerInfo(id),
      locate: (playerId, pose) =>
        transport.vehiclesLocate?.(playerId, {
          x: pose.x,
          y: pose.y,
          z: pose.z,
        }),
      log: d.log,
    });
    /** Bank machines, organisation terminals and garage terminals share the feed and the press RPC; the role routes. */
    const sessionsOf = (id: string) =>
      garageSessions.handles(id)
        ? garageSessions
        : terminalSessions.handles(id)
          ? terminalSessions
          : bankSessions;
    const machineSessions = {
      press: (
        playerId: number,
        machineId: string,
        button: Button,
        seq: number,
      ) => sessionsOf(machineId).press(playerId, machineId, button, seq),
      view: (id: string) => sessionsOf(id).view(id),
      tick: () => [
        ...bankSessions.tick(),
        ...terminalSessions.tick(),
        ...garageSessions.tick(),
      ],
      drop: (playerId: number) => {
        bankSessions.drop(playerId);
        terminalSessions.drop(playerId);
        garageSessions.drop(playerId);
      },
    };
    const machineFeed = createMachineFeed({
      machines: () => machines.all(),
      view: (id) => machineSessions.view(id),
      players: () =>
        players
          .all()
          .filter((p) => p.isValid())
          .map((p) => p.id),
      position: (id) => players.get(id)?.getPosition(),
      dimension: (id) => d.mp.players.at(id)?.dimension ?? 0,
      radius: config.money.feedRadius,
      send: (id, items) => transport.moneyMachines?.(id, items),
    });
    const inventoryRpc: InventoryRpc = createInventoryRpc(
      inventory,
      config.inventory,
      {
        mirror: (id, mirror) => transport.inventoryMirror?.(id, mirror),
        changed: (id, view) => transport.inventoryChanged?.(id, view),
        use: (id, item) => transport.inventoryUse?.(id, item),
      },
      {
        ground,
        restore: item => restoreFor(item, config.needs),
        dimension: (id) => d.mp.players.at(id)?.dimension ?? 0,
        position: (id) => players.get(id)?.getPosition(),
        nearbyPlayers: () =>
          players
            .all()
            .filter((p) => p.isValid())
            .map((p) => ({
              id: p.id,
              name: `${p.character.firstname} ${p.character.lastname}`,
              position: p.getPosition(),
            })),
        notice: (id, message) => transport.adminNotice(id, message),
        t: (id, key, params) =>
          i18n.t(players.get(id)?.locale ?? config.defaultLocale, key, params),
      },
      d.outfit,
    );
    emitter.on(
      'playerDropped',
      ({ playerId }) => {
        inventoryRpc.forget(playerId);
        bagFeed.forget(playerId);
        machineSessions.drop(playerId);
        machineFeed.forget(playerId);
      },
      'cyberrp',
    );
    saver = new CharacterSaver({
      drainInventory: inventory.drain,
      db: coreDb,
      players,
      extensions,
      emitter,
      getYaw: (id) => {
        const player = mpPlayer(id);
        return readMpPosition(player?.position) ? player?.yaw : undefined;
      },
    });
    const unstuckSpawn = (origin?: string) => rescuePoint(config, origin);
    const death = createDeathService({
      now,config:config.death,
      setTimer:(fn,ms)=>setTimeout(fn,ms),
      clearTimer:t=>clearTimeout(t as ReturnType<typeof setTimeout>),
      player(id) {
        const p=players.get(id);
        return p?.isValid() ? { characterId: p.character.id, meta: p.meta, appearance: !!p.ext.appearance } : undefined;
      },
      hospitalPoint(id) {
        const origin=players.get(id)?.ext.origin;
        return config.death.hospital ?? unstuckSpawn(typeof origin==='string'?origin:undefined);
      },
      resume: (id, request) => transport.deathResume?.(id, request),
      sendState:(id,state)=>transport.deathState?.(id,state),
      requestWake:(id,request)=>transport.requestWake?.(id,request) ?? Promise.resolve(false),
      savePosition:(id,point)=>saver!.save(id,point),
      unstuck:id=>config.fallRescue.enabled && !!d.admin?.autoUnstuck?.(id),
      emit:emitter.emit.bind(emitter),
      log:d.log,
    });
    function canTravel(id: number): boolean {
      const cid = players.get(id)?.character.id;
      const actor = mpPlayer(id);
      return !!actor && !!cid && !actor.vehicle && !death.isDown(cid) && !death.isResuming(cid);
    }
    const needs = createNeedsService({
      config: config.needs,
      setInterval: setIntervalFn, clearInterval: clearIntervalFn,
      players: () => players.all().map(p => p.id),
      player(id) {
        const p = players.get(id);
        return p?.isValid() ? { characterId: p.character.id, meta: p.meta } : undefined;
      },
      byCharacter: cid => players.byCharacterId(cid)?.id,
      isDown: cid => death.isDown(cid) || death.isResuming(cid),
      sendState: (id, value) => transport.needsState?.(id, value),
      starve: (id, fraction) => transport.needsStarve?.(id, fraction),
      emit: (name, payload) => emitter.emit(name, payload),
      log: d.log,
    });
    const syncNeeds = wireNeeds(emitter, needs, {
      hud: config.needs.hud, showBelow: config.needs.showBelow, psychosisShowFrom: config.needs.psychosisShowFrom,
    }, (id, value) => transport.needsSettings?.(id, value));
    function syncDeath(id:number) {
      if(!players.get(id)?.isValid()) return;
      syncNeeds(id);
      transport.deathSettings?.(id, {
        abandonKey: config.death.abandonKey,
        fallRescue: config.fallRescue,
        regeneration: config.health.regeneration,
      });
      death.sync(id);
    }
    const steps = new StepRegistry();

    // Locale last sent to each client (login, account or explicit change).
    const locales = new Map<number, Locale>();
    const getLocale = (id: number): Locale =>
      locales.get(id) ?? config.defaultLocale;
    const sessionUi: SessionUi = {
      ...transport.session,
      setLocale(id, locale) {
        locales.set(id, locale);
        transport.session.setLocale(id, localeState(locale));
      },
    };
    const creationUi: CreationUi = {
      ...transport.creation,
      showCreation(id, stepId, payload) {
        const locale = getLocale(id);
        const tabs = Array.isArray(payload.tabs)
          ? (payload.tabs as { id: string; title: string }[]).map((t) => ({
              id: t.id,
              title: i18n.t(locale, t.title),
            }))
          : payload.tabs;
        transport.creation.showCreation(id, stepId, { ...payload, tabs });
      },
    };

    let sessions: SessionManager | undefined;
    const creationFlow = new CreationFlow({
      db: coreDb,
      starterKit: config.inventory.starterKit,
      inventory: inventory.forOwner('cyberrp'),
      money,
      config,
      registry: steps,
      ui: creationUi,
      getLocale,
      log: (m, e) => d.log(m, e),
      async onFinished(id, characterId) {
        if (!sessions) return;
        const r = await sessions.onSelectCharacter(id, characterId, {
          fromCreation: true,
        });
        if (!r.ok) {
          d.log(
            `CyberRP: selecting created character ${characterId} failed: ${r.reason}`,
          );
          await sessions.onCancelCreation(id);
        }
      },
    });
    const { identityStep, descriptionStep } = createCoreSteps({
      showCreation: (id, stepId, payload) =>
        creationUi.showCreation(id, stepId, payload),
      tabs: () => steps.ordered().map((s) => ({ id: s.id, title: s.title })),
      bodySexOf: (id) => creationFlow.bodySexOf(id),
    });
    steps.register(identityStep, 'core');
    steps.register(descriptionStep, 'core');

    const sessionManager = new SessionManager({
      db: coreDb,
      config,
      identity,
      players,
      extensions,
      emitter,
      saver,
      creationFlow,
      ui: sessionUi,
      offersLocale: (code) => localeRegistry.has(code),
      originSpawn: async (originId) =>
        steps.get('origin')?.spawn?.({ originId }),
      isBanned: accountBans.has,
      ...(d.skipSpawnBodyProbe
        ? { skipSpawnBodyProbe: d.skipSpawnBodyProbe }
        : {}),
      getPlayerInfo,
      now,
      log: (m, e) => d.log(m, e),
    });
    sessions = sessionManager;
    // Resource map points: every loaded player gets the full list on load and once per tick of changes
    // (a resource setting N points sends one list, not N).
    const sendMapPoints = (id: number, all: MapPoint[]) => {
      try {
        transport.mapPoints?.(id, all);
      } catch (error) {
        d.log(
          `CyberRP: [map] sending the map points to player ${id} failed`,
          error,
        );
      }
    };
    let mapPointsPending = false;
    const mapPoints = createMapPoints(() => {
      if (mapPointsPending) return;
      mapPointsPending = true;
      queueMicrotask(() => {
        mapPointsPending = false;
        const all = mapPoints.all();
        for (const p of players.all())
          if (p.isValid()) sendMapPoints(p.id, all);
      });
    });
    emitter.on('playerLoaded', (p) => {
      transport.playerLoaded(p.id, {
        characterId: p.character.id,
        name: p.name,
        locale: p.locale,
      });
      syncDeath(p.id);
      death.loaded(p.id);
      doorRpc.sync(p.id);
      sendMapPoints(p.id, mapPoints.all());
      transport.keysConfig?.(p.id, keyConfigDefaults(config));
      transport.uiConfig?.(p.id, {
        maxNotifications: config.notifications.max,
        defaultSeconds: config.notifications.defaultSeconds,
      });
      keyActions.resend(p.id);
    });

    // 5-6. restart recovery, expired drafts. Both degrade instead of aborting
    // the startup (a lock held by the previous core, a transient error):
    // no resume, or no purge until the next periodic run.
    const recovery = new RestartRecovery(sessionManager, (m, e) => d.log(m, e));
    try {
      await recovery.load(coreDb);
    } catch (err) {
      d.log(
        'CyberRP: restart recovery failed, no session will be resumed',
        err,
      );
    }
    try {
      await purgeDrafts(coreDb, config.creationDraftTtlDays);
    } catch (err) {
      d.log('CyberRP: startup draft purge failed', err);
    }

    // 7. handshake, then the client procedures
    const handle = buildCoreHandle({
      ...(d.eyeGlow ? { eyeGlow: d.eyeGlow } : {}),
      db: coreDb,
      players,
      emitter,
      extensions,
      steps,
      identity,
      i18n,
      locales: localeRegistry,
      inventory,
      money: createMoneySdk({ money, hooks: moneyHooks }),
      jobs: createJobsSdk({ jobs, bills, players }),
      needs: createNeedsSdk(needs),
      death: createDeathSdk(death),
      doors: createDoorsSdk(doors),
      vehicles: createVehiclesSdk({
        vehicles,
        world: vehicleWorld,
        trunks,
        players,
        now,
      }),
      map: mapPoints,
      keys: keyActions,
      ...(transport.ui ? { ui: transport.ui } : {}),
      ...(adminGroups ? { group: adminGroups.get } : {}),
      ...(transport.callClientCallback
        ? { callClient: transport.callClientCallback }
        : {}),
    });
    const coreHandshake = installHandshake(d.mp, handle, (m) => d.log(m));
    const adminJobs = createAdminJobs({
      allowed: (id, permission) => {
        const caller = players.get(id);
        return caller &&
          adminGroups &&
          hasPermission(adminGroups.get(caller.accountId), permission)
          ? caller
          : undefined;
      },
      jobs,
      bills,
      money,
      machines,
      interactions,
      pose: (id) => {
        const position = players.get(id)?.getPosition();
        return position
          ? { position, dimension: d.mp.players.at(id)?.dimension ?? 0 }
          : undefined;
      },
      character: (id) => {
        const p = players.get(id);
        return p?.isValid() ? p.character.id : undefined;
      },
      online: (characterId) => !!players.byCharacterId(characterId)?.isValid(),
      async names(ids) {
        if (!ids.length) return new Map();
        const rows = await coreDb.query<{
          id: number;
          firstname: string;
          lastname: string;
        }>(
          `SELECT id, firstname, lastname FROM characters WHERE id IN (${ids.map(() => '?').join(',')})`,
          ids,
        );
        return new Map(
          rows.map((r) => [Number(r.id), `${r.firstname} ${r.lastname}`]),
        );
      },
      async exist(ids) {
        if (!ids.length) return new Set();
        const rows = await coreDb.query<{ id: number }>(
          `SELECT id FROM characters WHERE deleted_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`,
          ids,
        );
        return new Set(rows.map((r) => Number(r.id)));
      },
      t: (locale, key, vars) =>
        i18n.t(locale ?? config.defaultLocale, key, vars),
      log: d.log,
    });
    const adminDoors = createAdminDoors({
      service: doors,
      caller(id) {
        const caller = players.get(id);
        const mp = mpPlayer(id);
        if (!caller?.isValid() || !mp || !adminGroups || !hasPermission(adminGroups.get(caller.accountId),'world')) return;
        return {accountId:caller.accountId, characterId:caller.character.id,
          position:{...caller.getPosition(),dimension:mp.dimension ?? 0}};
      },
      org: id => jobs.org(id),
      async names(ids) {
        if (!ids.length) return new Map();
        const rows = await coreDb.query<{id:number; firstname:string; lastname:string}>(
          `SELECT id, firstname, lastname FROM characters WHERE deleted_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`, ids);
        return new Map(rows.map(r => [Number(r.id), `${r.firstname} ${r.lastname}`]));
      },
      log: d.log,
    });
    emitter.on('playerDropped', ({playerId}) => adminDoors.forget(playerId));
    const adminVehicles = createAdminVehicles({
      allowed: (id, permission) => {
        const caller = players.get(id);
        return caller &&
          adminGroups &&
          hasPermission(adminGroups.get(caller.accountId), permission)
          ? caller
          : undefined;
      },
      vehicles,
      world: vehicleWorld,
      jobs,
      machines,
      bills,
      pose: (id) => {
        const mp = mpPlayer(id);
        const position = players.get(id)?.getPosition();
        return mp && position
          ? {
              x: position.x,
              y: position.y,
              z: position.z,
              yaw: mp.yaw,
              dimension: mp.dimension ?? 0,
            }
          : undefined;
      },
      teleport: (id, position, dimension) => {
        if (!canTravel(id)) return false;
        const mp = mpPlayer(id);
        if (mp && mp.dimension !== dimension) mp.dimension = dimension;
        transport.teleport(id, position);
      },
      character: (id) => {
        const p = players.get(id);
        return p?.isValid() ? p.character.id : undefined;
      },
      async names(ids) {
        if (!ids.length) return new Map();
        const rows = await coreDb.query<{
          id: number;
          firstname: string;
          lastname: string;
        }>(
          `SELECT id, firstname, lastname FROM characters WHERE id IN (${ids.map(() => '?').join(',')})`,
          ids,
        );
        return new Map(
          rows.map((r) => [Number(r.id), `${r.firstname} ${r.lastname}`]),
        );
      },
      async findCharacters(text) {
        const like = `%${text.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
        const rows = await coreDb.query<{
          id: number;
          firstname: string;
          lastname: string;
        }>(
          `SELECT id, firstname, lastname FROM characters WHERE deleted_at IS NULL AND CONCAT(firstname, ' ', lastname) LIKE ? LIMIT 50`,
          [like],
        );
        return new Map(
          rows.map((r) => [Number(r.id), `${r.firstname} ${r.lastname}`]),
        );
      },
      t: (locale, key, vars) =>
        i18n.t(locale ?? config.defaultLocale, key, vars),
      log: d.log,
    });
    const adminPlaces = createAdminPlaces({
      allowed: (id) => {
        const caller = players.get(id);
        return caller?.isValid() &&
          adminGroups &&
          hasPermission(adminGroups.get(caller.accountId), 'teleport')
          ? caller
          : undefined;
      },
      position: async (player) => player.getPosition(),
      repo: placesRepo(coreDb),
      log: (m) => d.log(m),
    });
    handshake = coreHandshake;
    transport.apply(
      createRpcHandlers({
        pressMachine: machineSessions.press,
        jobs: jobsRpc,
        death,
        doors: doorRpc,
        vehicles: {
          actions: vehicleActions,
          destroyedReport: vehicleWorld.destroyedReport,
          trunk: trunks,
        },
        inventory: {
          ...inventoryRpc,
          ready: (id) => {
            const mirror = inventoryRpc.ready(id);
            bagFeed.arrived(id);
            machineFeed.arrived(id);
            syncDeath(id);
            needs.sync(id);
            doorRpc.sync(id);
            vehicleWorld.arrived(id);
            return mirror;
          },
        },
        sessions: sessionManager,
        voiceRangeMeters: config.voiceRangeMeters,
        creation: creationFlow,
        recovery,
        getPlayerInfo,
        invokeCallback: handle.invokeCallback,
        adminDoors,
        adminWorld: createAdminWorld({
          allowed: (id, permission) => {
            const caller = players.get(id);
            return caller &&
              adminGroups &&
              hasPermission(adminGroups.get(caller.accountId), permission)
              ? caller
              : undefined;
          },
          position: (id) => players.get(id)?.getPosition(),
          dimension: (id) => d.mp.players.at(id)?.dimension,
          registry: worldEntities,
          bagContents: (pileId) =>
            ground
              .get(pileId)
              ?.items.map((i) => `${i.item} x${i.quantity}`)
              .join(', '),
          log: (m) => d.log(m),
        }),
        adminJobs,
        adminAnnounce: createAdminAnnounce({
          allowed: (id) => {
            const caller = players.get(id);
            return !!caller &&
              !!adminGroups &&
              hasPermission(adminGroups.get(caller.accountId), 'announce');
          },
          onlinePlayers: () => players.all().filter((p) => p.isValid()).map((p) => p.id),
          player: (id) => {
            const p = players.get(id);
            return p?.isValid() ? p : undefined;
          },
          send: (id, a) => transport.adminAnnounce?.(id, a),
          log: (m) => d.log(m),
        }),
        adminPlaces,
        adminPeople: createAdminPeople({
          allowed: (id) => {
            const caller = players.get(id);
            return !!caller &&
              !!adminGroups &&
              hasPermission(adminGroups.get(caller.accountId), 'players');
          },
          query: (sql, params) => coreDb.query(sql, params),
          online: () =>
            players.all().flatMap((p) =>
              p.isValid()
                ? [{
                    playerId: p.id,
                    nickname: d.mp.players.at(p.id)?.nickname ?? p.name,
                    characterId: p.character.id,
                    name: p.name,
                    accountId: p.accountId,
                  }]
                : [],
            ),
          orgs: async () => jobs.orgs(),
        }),
        adminVehicles,
        adminBank: createAdminBank({
          allowed: (id, permission) => {
            const caller = players.get(id);
            return caller &&
              adminGroups &&
              hasPermission(adminGroups.get(caller.accountId), permission)
              ? caller
              : undefined;
          },
          money,
          machines,
          pose: (id) => {
            const mp = mpPlayer(id);
            const position = players.get(id)?.getPosition();
            return mp && position
              ? { position, yaw: mp.yaw, dimension: mp.dimension ?? 0 }
              : undefined;
          },
          teleport: (id, position, dimension) => {
            if (!canTravel(id)) return false;
            const mp = mpPlayer(id);
            if (mp && mp.dimension !== dimension) mp.dimension = dimension;
            transport.teleport(id, position);
          },
          characters: {
            async names(ids) {
              if (!ids.length) return new Map();
              const rows = await coreDb.query<{
                id: number;
                firstname: string;
                lastname: string;
              }>(
                `SELECT id, firstname, lastname FROM characters WHERE id IN (${ids.map(() => '?').join(',')})`,
                ids,
              );
              return new Map(
                rows.map((r) => [Number(r.id), `${r.firstname} ${r.lastname}`]),
              );
            },
            async exist(ids) {
              if (!ids.length) return new Set();
              const rows = await coreDb.query<{ id: number }>(
                `SELECT id FROM characters WHERE deleted_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`,
                ids,
              );
              return new Set(rows.map((r) => Number(r.id)));
            },
            async find(query) {
              const like = `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
              const rows = await coreDb.query<{
                id: number;
                firstname: string;
                lastname: string;
              }>(
                "SELECT id, firstname, lastname FROM characters WHERE deleted_at IS NULL AND CONCAT(firstname, ' ', lastname) LIKE ? ORDER BY id LIMIT 10",
                [like],
              );
              return rows.map((r) => ({
                id: Number(r.id),
                name: `${r.firstname} ${r.lastname}`,
              }));
            },
            async search(query) {
              const like = `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
              const rows = await coreDb.query<{ id: number }>(
                "SELECT id FROM characters WHERE CONCAT(firstname, ' ', lastname) LIKE ? ORDER BY id LIMIT 20",
                [like],
              );
              return rows.map((r) => Number(r.id));
            },
          },
          t: (locale, key, vars) => i18n.t(locale, key, vars),
          log: (m, e) => d.log(m, e),
        }),
        confirmUnstuck: (id, requestId, position) =>
          d.admin?.confirmUnstuck(id, requestId, position),
        adminMenuState: (id) => d.admin?.menuState(id) ?? null,
        executeAdminAction: (id, input) =>
          d.admin?.executeMenuAction(id, input) ?? { ok: false, reason: 'forbidden' },
        stopAdminFlight: (id) => d.admin?.stopFlight(id),
        log: (m, e) => d.log(m, e),
      }),
      keyActions,
    );

    // 8. disconnects and timers
    if (adminGroups)
      d.admin?.bind({
        player: (id) => players.get(id),
        getGroup: adminGroups.get,
        setGroup: adminGroups.set,
        roleChanged: (accountId) => {
          for (const p of players.all())
            if (p.accountId === accountId) keyActions.resend(p.id);
        },
        setBan: accountBans.set,
        kickAccount(accountId) {
          const id = sessionManager.connectionForAccount(accountId);
          if (id !== undefined) mpPlayer(id)?.kick('CyberRP: account banned.');
        },
        position: (id) => readMpPosition(mpPlayer(id)?.position),
        place: adminPlaces.find,
        reportPosition: transport.adminPosition,
        unstuckSpawn,
        needs,
        death,
        canTravel,
        travelBlocked: id => i18n.t(players.get(id)?.locale ?? config.defaultLocale, 'vehicles.admin.travelBlocked'),
        rescueNotice: id=>i18n.t(players.get(id)?.locale ?? config.defaultLocale,'death.rescue'),
        requestUnstuck: transport.requestUnstuck,
        saveUnstuck: (id, point) => saver?.save(id, point),
        notice: transport.adminNotice,
        jobsCommand: (id, name, args) => adminJobs.command(id, name, args),
        vehiclesCommand: (id, args) => adminVehicles.command(id, args),
        giveItem: createAdminGive({
          inventory,
          notice: transport.adminNotice,
          t: (id, key) =>
            i18n.t(players.get(id)?.locale ?? config.defaultLocale, key),
        }),
        noclip: transport.adminNoclip,
        stealth: transport.adminStealth,
        publishStealth: transport.publishAdminStealth,
        flightState: transport.adminFlightState,
        serverSettings: {
          read: (name) => readServerSetting(coreDb, name),
          write: (name, value) => writeServerSetting(coreDb, name, value),
        },
        log: d.log,
      });
    emitter.on('playerDropped', ({ playerId }) => {
      d.eyeGlow?.stop(playerId);
      d.admin?.forgetPlayer(playerId);
    });
    d.mp.events.on('playerDisconnected', (playerId: number) => {
      needs.dropped(playerId);
      death.dropped(playerId);
      doorDimensions.delete(playerId);
      vehicleWorld.disconnected(playerId);
      trunks.close(playerId);
      d.admin?.forgetPlayer(playerId);
      recovery.forget(playerId);
      locales.delete(playerId);
      void sessionManager
        .onDisconnect(playerId)
        .catch((err) => d.log('CyberRP: disconnect failed', err));
    });
    const groundSweep = setIntervalFn(
      () =>
        void ground
          .sweep()
          .catch((e) => d.log('CyberRP: [inventory] ground sweep failed', e)),
      60_000,
    );
    const vehicleTick = setIntervalFn(() => {
      try {
        for (const [id, dimension] of doorDimensions)
          if ((mpPlayer(id)?.dimension ?? 0) !== dimension) doorRpc.sync(id);
      } catch (error) {
        d.log('CyberRP: [doors] dimension update failed', error);
      }
      try {
        vehicleWorld.tick(now());
      } catch (error) {
        d.log('CyberRP: [vehicles] tick failed', error);
      }
    }, 1000);
    const bagFeedTick = setIntervalFn(() => bagFeed.tick(), 1000);
    const machineTick = setIntervalFn(() => {
      try {
        machineFeed.dirty(machineSessions.tick());
        machineFeed.tick();
      } catch (error) {
        d.log('CyberRP: [money] machine tick failed', error);
      }
    }, MACHINE_TICK_MS);
    const autosave = setIntervalFn(
      () =>
        void sessionManager
          .autosaveAll()
          .catch((err) => d.log('CyberRP: autosave failed', err)),
      config.autosaveMinutes * 60_000,
    );
    const restartRefresh = setIntervalFn(
      () =>
        void writeRestartSessions(
          coreDb,
          snapshotForRestart(sessionManager.snapshot(), getPlayerInfo),
          RESTART_TTL_SECONDS,
        ).catch((err) =>
          d.log('CyberRP: restart snapshot refresh failed', err),
        ),
      RESTART_REFRESH_MS,
    );
    const draftAutosave = new DraftAutosave(
      creationFlow,
      config.creationDraftSaveSeconds,
      setIntervalFn,
      clearIntervalFn,
    );
    draftAutosave.start();
    needs.start();
    const payrollTick = setIntervalFn(() => {
      try {
        payroll.tick();
        interactions.tick();
      } catch (error) {
        d.log('CyberRP: [jobs] payroll tick failed', error);
      }
    }, 10_000);
    // The startup purge already ran: the first periodic run is in 24 h.
    let firstPurge = true;
    const stopPurge = startDraftPurge(coreDb, config.creationDraftTtlDays, {
      setIntervalFn,
      clearIntervalFn,
      log: (m, e) => d.log(m, e),
      purge: (target, days) => {
        if (!firstPurge) return purgeDrafts(target, days);
        firstPurge = false;
        return Promise.resolve(0);
      },
    });

    // 9. stop sequence
    let stopped: Promise<void> | undefined;
    const step = async (what: string, fn: () => unknown) => {
      try {
        await fn();
      } catch (err) {
        d.log(`CyberRP: stop step "${what}" failed`, err);
      }
    };
    const syncStep = (what: string, fn: () => void) => {
      try {
        fn();
      } catch (err) {
        d.log(`CyberRP: stop step "${what}" failed`, err);
      }
    };
    const stop = () => {
      if (stopped) return stopped;
      // Synchronous part first: SDKs learn about the stop inside resourceStop
      // itself, even if the runtime does not wait for the async part.
      syncStep('timers', () => {
        clearIntervalFn(vehicleTick);
        needs.stop();
        death.stop();
        vehicleWorld.stop();
        clearIntervalFn(groundSweep);
        clearIntervalFn(bagFeedTick);
        clearIntervalFn(machineTick);
        clearIntervalFn(payrollTick);
        bagObjects.clear();
        machines.clear();
        clearIntervalFn(autosave);
        clearIntervalFn(restartRefresh);
        draftAutosave.stop();
        stopPurge();
      });
      syncStep('stopping', () => coreHandshake.stopping());
      syncStep('admin commands', () => d.admin?.bind(undefined));
      // R18: the restart snapshot is taken before any await (saving sessions
      // changes their state) and written first, because nothing guarantees
      // the runtime waits for the rest of the stop.
      let rows: RestartRow[] = [];
      syncStep('restart snapshot', () => {
        rows = snapshotForRestart(sessionManager.snapshot(), getPlayerInfo);
      });
      stopped = (async () => {
        await step('restart snapshot', async () => {
          await writeRestartSessions(coreDb, rows, RESTART_TTL_SECONDS);
          d.log(`CyberRP: restart snapshot written (${rows.length} row(s))`);
        });
        const saves = await Promise.allSettled([
          sessionManager.shutdown(),
          creationFlow.flushAll(),
        ]);
        saves.forEach((r, i) => {
          if (r.status === 'rejected') {
            d.log(
              `CyberRP: stop step "${i === 0 ? 'save sessions' : 'flush drafts'}" failed`,
              r.reason,
            );
          }
        });
        // Inventories are drained by the session saves; bank writes have their own queue.
        await step('drain money', () => money.stop(MONEY_STOP_MS));
        await step('drain jobs', () => jobs.drain());
        await step('drain doors', () => doors.drain());
        await step('drain vehicles', () => vehicles.drain());
        await step('drain trunks', () => trunks.drain());
        await step('invalidate players', () => players.invalidateAll());
        await step('close db', () => coreDb.close());
      })();
      return stopped;
    };
    // Returned, not voided: a runtime that awaits its listeners waits for it.
    d.mp.events.on('resourceStop', () => stop());

    // 10.
    d.log(
      `CyberRP started (api v${API_MAJOR}, provider=${config.identityProvider})`,
    );
    return { stop, worldEntities, keyActions };
  } catch (err) {
    d.log('CyberRP: startup aborted', err);
    if (handshake) {
      // Half-started: SDKs that already connected must drop this core.
      const hs = handshake;
      try {
        hs.uninstall();
        hs.stopping();
      } catch (e) {
        d.log('CyberRP: announcing the aborted startup failed', e);
      }
    }
    if (db) {
      await db.close().catch(() => {});
    }
    return undefined;
  }
}
