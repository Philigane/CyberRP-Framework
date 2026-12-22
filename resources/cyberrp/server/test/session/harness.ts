import type {
  AuthResult,
  CyberRPEvents,
  Db,
  IdentityProvider,
} from '@cyberrp/sdk/types';
import { type Mock, vi } from 'vitest';
import type { CyberRPConfig } from '../../src/config/config';
import { CharacterSaver } from '../../src/core/character-saver';
import { Emitter } from '../../src/core/emitter';
import { ExtensionRegistry } from '../../src/core/extension-registry';
import { PlayerRegistry } from '../../src/core/player-registry';
import { IdentityRegistry } from '../../src/identity/identity-registry';
import type { CharacterRow } from '../../src/repos/characters.repo';
import {
  SessionManager,
  type SessionManagerDeps,
  type SessionRepos,
  type SessionUi,
} from '../../src/session/session-manager';

export const fakeDb = (): Db => {
  const db: Db = {
    query: async () => [],
    execute: async () => ({ affectedRows: 0, insertId: 0 }),
    transaction: (fn) => fn(db),
  };
  return db;
};

export const makeCharacter = (
  id: number,
  accountId = 1,
  over: Partial<CharacterRow> = {},
): CharacterRow => ({
  id,
  accountId,
  firstname: 'John',
  lastname: 'Doe',
  birthdate: '1990-01-01',
  sex: 'male',
  description: '',
  position: { x: 1, y: 2, z: 3 },
  yaw: 90,
  metadata: {},
  ...over,
});

export function makeConfig(over: Partial<CyberRPConfig> = {}): CyberRPConfig {
  return {
    interactions: { places: true, cigarette: true, consumables: true, cigaretteSeconds: 180, reach: 1.35 },
    eyeGlow: { intensity: 0.1, colors: { 'cyberrp:map': 'cyan' }, defaultColor: 'cyan' },
    keys: { defaults: {}, maxQuickEmotes: 10 },
    notifications: { max: 5, defaultSeconds: 5 },
    needs: {enabled:true,hud:true,tickSeconds:10,hungerHours:3,thirstHours:2,eatRestore:30,drinkRestore:30,starveDamage:0.01,wakeValue:50,showBelow:30,psychosisShowFrom:25,items:{}},
    health: { regeneration: false },
    death: { timeoutSeconds:300, abandonKey:'IK_E', abandonHoldSeconds:3, wakeHealth:0.25 },
      fallRescue: { enabled:true, minZ:-150, fallSeconds:10, minDropPerSecond:5 },
    doors: { toggleKey:'IK_L', range:2.5, refreshSeconds:2, refreshRadius:60 },
    vehicles: {
      lockKey: 'IK_L',
      trunkKey: 'IK_K',
      lockRange: 5,
      trunkRange: 2.5,
      storeRange: 15,
      trunkCapacity: {
        sport: 20,
        street: 40,
        offroad: 60,
        bikes: 8,
        utility: 80,
        service: 40,
        default: 30,
      },
      chipFee: 100,
      relockFee: 500,
      storeFee: 0,
      retrieveFee: 0,
      orgAutoChip: true,
      positionSaveSeconds: 60,
    },
    jobs: {
      maxJobs: 1,
      maxFactions: 1,
      salaryRates: [100, 50, 25],
      payIntervalMinutes: 30,
      billMax: 100000,
      salaryMax: 5000,
      interactRange: 3,
      proposalSeconds: 30,
    },
    inventory: {
      maxWeight: 60,
      defaultItemWeight: 0.5,
      moneyWeightPerUnit: 0.0001,
      spawnGuardSeconds: 20,
      giveDistance: 3,
      groundPickupDistance: 2,
      groundTtlMinutes: 30,
      groundBagRadius: 100,
      starterKit: [],
      writeRetries: 3,
      worldPickup: {
        enabled: true,
        weaponQuality: 'default',
        weaponParts: 'default',
      },
      mirrorCaps: { ammo: 120, consumable: 3 },
      lootLimits: { perMinute: 30, perItemPerMinute: 10 },
    },
    hud: { minimap: true },
    holoMap: { keepVehicleCamera: false, hiddenKinds: [] },
    money: {
      startingBalance: 0,
      feeAccount: null,
      feedRadius: 60,
      useRange: 2,
      idleSeconds: 60,
      scanMs: 2000,
      withdrawScan: true,
    },
    identityProvider: 'local',
    maxCharacters: 1,
    autosaveMinutes: 5,
    creationDraftSaveSeconds: 15,
    creationDraftTtlDays: 30,
    allowCharacterDeletion: true,
    allowThirdPerson: true,
    locales: ['fr', 'en'],
    defaultLocale: 'fr',
    nativeLanguage: { enabled: true, map: {} },
    voiceRangeMeters: { whisper: 3, normal: 10, shout: 25, yell: 40 },
    defaultSpawn: { x: 0, y: 0, z: 0, yaw: 0 },
    db: { host: 'h', port: 1, database: 'd', user: 'u', password: 'p' },
    ...over,
  };
}

/** Accepts any login by username; a token is good only when it is "good". */
export function makeProvider(
  over: Partial<Omit<IdentityProvider, 'authenticate'>> = {},
): IdentityProvider & { authenticate: Mock<IdentityProvider['authenticate']> } {
  const authenticate = vi.fn<IdentityProvider['authenticate']>(
    async (_p, input): Promise<AuthResult> => {
      const i = input as { kind?: string; username?: string; token?: string };
      if (i?.kind === 'token') {
        return i.token === 'good'
          ? { ok: true, externalId: 'alice' }
          : { ok: false, reason: 'auth.invalid' };
      }
      if (i?.username === 'bad') return { ok: false, reason: 'auth.invalid' };
      return {
        ok: true,
        externalId: i?.username ?? 'alice',
        rememberToken: 'tok-123',
      };
    },
  );
  return { name: 'local', interactive: true, ...over, authenticate };
}

export function makeUi() {
  return {
    showLogin: vi.fn(),
    showCharacters: vi.fn(),
    showCreation: vi.fn(),
    spawn: vi.fn(),
    setLocale: vi.fn(),
    remember: vi.fn(),
    forget: vi.fn(),
  } satisfies SessionUi;
}

export function setup(
  opts: {
    config?: Partial<CyberRPConfig>;
    provider?: IdentityProvider;
    characters?: CharacterRow[];
    draft?: boolean;
    getPlayerInfo?: (id: number) => { ip: string; nickname: string };
    originSpawn?: SessionManagerDeps['originSpawn'];
    isBanned?: SessionManagerDeps['isBanned'];
  } = {},
) {
  const config = makeConfig(opts.config);
  const characters = [...(opts.characters ?? [])];
  const deleted = new Set<number>();
  const accounts = new Map<string, number>();
  const live = () => characters.filter((c) => !deleted.has(c.id));

  const repos: SessionRepos = {
    resolveAccount: vi.fn(async (_db, _provider, externalId, locale) => {
      let accountId = accounts.get(externalId);
      const created = accountId === undefined;
      if (accountId === undefined) {
        accountId = accounts.size + 1;
        accounts.set(externalId, accountId);
      }
      return { accountId, locale, created };
    }),
    setLocale: vi.fn(async () => {}),
    touchAccount: vi.fn(async () => {}),
    getAccountLocale: vi.fn(async () => 'en' as const),
    listCharacters: vi.fn(async (_db, accountId) =>
      live().filter((c) => c.accountId === accountId),
    ),
    countCharacters: vi.fn(
      async (_db, accountId) =>
        live().filter((c) => c.accountId === accountId).length,
    ),
    loadCharacter: vi.fn(async (_db, accountId, id) => {
      const c = live().find((x) => x.id === id && x.accountId === accountId);
      return c ? structuredClone(c) : undefined;
    }),
    softDeleteCharacter: vi.fn(async (_db, accountId, id) => {
      const c = live().find((x) => x.id === id && x.accountId === accountId);
      if (!c) return false;
      deleted.add(id);
      return true;
    }),
    deleteAccountTokens: vi.fn(async () => {}),
    getDraft: vi.fn(async () =>
      opts.draft
        ? {
            currentStep: 'identity',
            data: { completed: {} },
            updatedAt: new Date(),
          }
        : undefined,
    ),
  };

  const db = fakeDb();
  const emitter = new Emitter<CyberRPEvents>(() => {});
  const players = new PlayerRegistry({
    getMpPosition: () => ({ x: 10, y: 20, z: 30 }),
    teleport: vi.fn(),
    kick: vi.fn(),
    save: async () => {},
  });
  const extensions = new ExtensionRegistry({
    db,
    players: () => players.states(),
    log: () => {},
  });
  const writes: Array<{ characterId: number; pos: unknown; yaw: number }> = [];
  const saver = new CharacterSaver({
    db,
    players,
    extensions,
    emitter,
    saveCharacterState: async (_tx, characterId, pos, yaw) => {
      writes.push({ characterId, pos, yaw });
    },
  });
  const identity = new IdentityRegistry();
  const provider = opts.provider ?? makeProvider();
  identity.register(provider, 'test');
  const ui = makeUi();
  const creationFlow = {
    begin: vi.fn(async () => {}),
    cancel: vi.fn(async () => {}),
    onDisconnect: vi.fn(async () => {}),
  };
  const log = vi.fn();
  const manager = new SessionManager({
    db,
    config,
    identity,
    players,
    extensions,
    emitter,
    saver,
    creationFlow,
    ui,
    originSpawn: opts.originSpawn,
    ...(opts.isBanned ? { isBanned: opts.isBanned } : {}),
    getPlayerInfo:
      opts.getPlayerInfo ??
      ((id) => ({ ip: `10.0.0.${id}`, nickname: `p${id}` })),
    now: () => 0,
    repos,
    log,
  });
  return {
    manager,
    ui,
    repos,
    players,
    extensions,
    emitter,
    saver,
    creationFlow,
    provider,
    config,
    writes,
    log,
    db,
    deleted,
  };
}
