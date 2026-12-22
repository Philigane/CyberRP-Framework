import { HOLO_KINDS } from '../../../shared/holo-map';
import { DEFAULT_REACH } from '../../../shared/interaction-settings';
import { z } from 'zod';
import { LOCALE_CODE } from '@cyberrp/sdk/i18n';
import { EYE_GLOW_COLORS, EYE_GLOW_MAP_OWNER } from '../../../shared/eye-glow';
import { isBindableKey } from '../../../shared/ui-keys';
import { defaultVoiceRangeMeters } from '../../../shared/voice-range';
import { mp } from '../mp';
import { isPlayablePosition } from '../mp-position';
import { thirdPersonConfig } from '../third-person';

const spawnSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  z: z.number(),
  yaw: z.number(),
});
const unstuckPointSchema = spawnSchema.refine(
  isPlayablePosition,
  'expected a playable position',
);

export const voiceRangeMetersSchema = z.strictObject({
  whisper: z.number().min(0.5).max(200),
  normal: z.number().min(0.5).max(200),
  shout: z.number().min(0.5).max(200),
  yell: z.number().min(0.5).max(200),
});

const inventorySchema = z.strictObject({
  maxWeight: z.number().nonnegative().default(60),
  defaultItemWeight: z.number().nonnegative().default(0.5),
  moneyWeightPerUnit: z.number().nonnegative().default(0.0001),
  spawnGuardSeconds: z.number().nonnegative().default(20),
  giveDistance: z.number().positive().default(3),
  groundPickupDistance: z.number().positive().default(2),
  groundTtlMinutes: z.number().positive().default(30),
  groundBagRadius: z.number().positive().default(100),
  worldPickup: z
    .strictObject({
      enabled: z.boolean().default(true),
      weaponQuality: z.enum(['default', 'client']).default('default'),
      weaponParts: z.enum(['default', 'client']).default('default'),
    })
    .prefault({}),
  mirrorCaps: z
    .strictObject({
      ammo: z.number().int().nonnegative().default(120),
      consumable: z.number().int().nonnegative().default(3),
    })
    .prefault({}),
  lootLimits: z
    .strictObject({
      perMinute: z.number().int().nonnegative().default(30),
      perItemPerMinute: z.number().int().nonnegative().default(10),
    })
    .prefault({}),
  starterKit: z
    .array(
      z.strictObject({
        item: z.string().min(1),
        quantity: z.number().int().positive().max(0xffffffff),
        quality: z.string().optional(),
        parts: z
          .array(z.strictObject({ slot: z.string(), item: z.string() }))
          .optional(),
        metadata: z.record(z.string(), z.json()).optional(),
        worn: z.boolean().optional(),
      }),
    )
    .default([]),
  writeRetries: z.number().int().nonnegative().default(3),
});

const moneySchema = z.strictObject({
  startingBalance: z.number().int().nonnegative().default(0),
  feeAccount: z
    .string()
    .regex(/^MB-\d{4}-\d{4}$/)
    .nullable()
    .default(null),
  feedRadius: z.number().positive().default(60),
  useRange: z.number().positive().default(2),
  idleSeconds: z.number().int().positive().default(60),
  scanMs: z.number().int().positive().default(2000),
  /** A withdrawal validated by anyone is confirmed by a face scan of the presser, who must hold the account. */
  withdrawScan: z.boolean().default(true),
});

/** Settings that may come from cyberrp.config.json. */
const fileSchema = z.strictObject({
  keys: z
    .strictObject({
      defaults: z
        .record(z.string().min(1), z.string().refine(isBindableKey).nullable())
        .default({}),
      maxQuickEmotes: z.number().int().min(0).max(10).default(10),
    })
    .prefault({}),
  notifications: z
    .strictObject({
      max: z.number().int().min(1).max(5).default(5),
      defaultSeconds: z.number().min(1).max(30).default(5),
    })
    .prefault({}),
  needs: z.strictObject({
    enabled: z.boolean().default(true),
    hud: z.boolean().default(true),
    tickSeconds: z.number().positive().max(2147483).default(10),
    hungerHours: z.number().positive().default(3),
    thirstHours: z.number().positive().default(2),
    eatRestore: z.number().min(0).max(100).default(30),
    drinkRestore: z.number().min(0).max(100).default(30),
    starveDamage: z.number().min(0).max(1).default(0.01),
    wakeValue: z.number().min(0).max(100).default(50),
    showBelow: z.number().min(0).max(100).default(30),
    psychosisShowFrom: z.number().min(0).max(100).default(25),
    items: z.record(z.string().min(1), z.strictObject({
      hunger: z.number().min(-100).max(100).optional(),
      thirst: z.number().min(-100).max(100).optional(),
    })).default({}),
  }).prefault({}),
  health: z.strictObject({
    regeneration: z.boolean().default(false),
  }).prefault({}),
  death: z.strictObject({
    timeoutSeconds: z.number().positive().max(2147483).default(300),
    abandonKey: z.string().refine(isBindableKey).default('IK_E'),
    abandonHoldSeconds: z.number().positive().max(2147483).default(3),
    wakeHealth: z.number().positive().max(1).default(0.25),
    hospital: unstuckPointSchema.optional(),
  }).prefault({}),
  fallRescue: z.strictObject({
    enabled: z.boolean().default(true),
    minZ: z.number().default(-150),
    fallSeconds: z.number().positive().default(10),
    minDropPerSecond: z.number().positive().default(5),
  }).prefault({}),
  doors: z.strictObject({
    toggleKey: z.string().min(1).default('IK_L'),
    range: z.number().positive().default(2.5),
    refreshSeconds: z.number().positive().default(2),
    refreshRadius: z.number().positive().default(60),
  }).prefault({}),
  vehicles: z
    .strictObject({
      lockKey: z.string().min(1).default('IK_L'),
      trunkKey: z.string().min(1).default('IK_K'),
      lockRange: z.number().positive().default(5),
      trunkRange: z.number().positive().default(6),
      storeRange: z.number().positive().default(15),
      trunkCapacity: z
        .record(z.string(), z.number().nonnegative())
        .default({})
        .transform((value) => ({
          sport: 20,
          street: 40,
          offroad: 60,
          bikes: 8,
          utility: 80,
          service: 40,
          default: 30,
          ...value,
        })),
      chipFee: z.number().int().nonnegative().default(100),
      relockFee: z.number().int().nonnegative().default(500),
      storeFee: z.number().int().nonnegative().default(0),
      retrieveFee: z.number().int().nonnegative().default(0),
      orgAutoChip: z.boolean().default(true),
      positionSaveSeconds: z.number().positive().default(60),
    })
    .prefault({}),
  jobs: z
    .strictObject({
      maxJobs: z.number().int().positive().default(1),
      maxFactions: z.number().int().nonnegative().default(1),
      salaryRates: z
        .array(z.number().nonnegative())
        .min(1)
        .default([100, 50, 25]),
      payIntervalMinutes: z.number().positive().default(30),
      billMax: z.number().int().positive().default(100000),
      salaryMax: z.number().int().nonnegative().default(5000),
      interactRange: z.number().positive().default(3),
      proposalSeconds: z.number().positive().default(30),
    })
    .prefault({}),
  interactions: z.object({
    places: z.boolean().default(true),
    cigarette: z.boolean().default(true),
    consumables: z.boolean().default(true),
    cigaretteSeconds: z.number().positive().max(86400).default(180),
    reach: z.number().positive().default(DEFAULT_REACH),
  }).passthrough().prefault({}),
  inventory: inventorySchema.prefault({}),
  money: moneySchema.prefault({}),
  hud: z.strictObject({ minimap: z.boolean().default(true) }).prefault({}),
  eyeGlow: z.strictObject({
    intensity: z.number().min(0).max(1).default(0.1),
    colors: z.record(z.string().min(1).max(64), z.enum(EYE_GLOW_COLORS))
      .default({ [EYE_GLOW_MAP_OWNER]: 'cyan' }),
    defaultColor: z.enum(EYE_GLOW_COLORS).default('cyan'),
  }).prefault({}),
  holoMap: z
    .strictObject({ hiddenKinds: z.array(z.enum(HOLO_KINDS)).default([]), keepVehicleCamera: z.boolean().default(false) })
    .prefault({}),
  identityProvider: z.enum(['local', 'dev']).default('local'),
  maxCharacters: z.number().int().min(1).max(10).default(1),
  autosaveMinutes: z.number().min(1).max(60).default(5),
  creationDraftSaveSeconds: z.number().min(5).max(300).default(15),
  creationDraftTtlDays: z.number().min(1).max(365).default(30),
  allowCharacterDeletion: z.boolean().default(true),
  allowThirdPerson: thirdPersonConfig.shape.allowThirdPerson,
  /** languages offered at login; `locales/<code>.json` of each resource holds their texts */
  locales: z
    .array(z.string().regex(LOCALE_CODE, 'expected a language code like "de" or "pt-BR"'))
    .min(1)
    .refine((l) => new Set(l).size === l.length, 'a language is listed twice')
    .default(['fr', 'en']),
  /** one of `locales` */
  defaultLocale: z.string().regex(LOCALE_CODE).default('fr'),
  /** lot 11h-2: the game's on-screen language follows the player's language; `map` forces a game language (`es-mx`) per code */
  nativeLanguage: z
    .object({
      enabled: z.boolean().default(true),
      map: z.record(z.string().regex(LOCALE_CODE), z.string().regex(/^[a-z]{2}-[a-z]{2}$/, 'expected a game language like "es-mx"')).default({}),
    })
    .prefault({}),
  voiceRangeMeters: voiceRangeMetersSchema.default(defaultVoiceRangeMeters),
  defaultSpawn: spawnSchema.default({
    x: -1430.9176,
    y: 1262.3413,
    z: 23.0705,
    yaw: -165.2,
  }),
  unstuckSpawn: unstuckPointSchema.nullish(),
  unstuckByOrigin: z
    .record(z.string().min(1).max(64), unstuckPointSchema)
    .optional(),
});

/** Database settings: environment only, never the JSON file. */
const dbSchema = z.object({
  host: z.string().min(1),
  port: z.coerce.number().int().min(1).max(65535),
  database: z.string().min(1),
  user: z.string().min(1),
  password: z.string().min(1),
});

const DB_ENV_VARS: Record<keyof z.infer<typeof dbSchema>, string> = {
  host: 'CYBERRP_DB_HOST',
  port: 'CYBERRP_DB_PORT',
  database: 'CYBERRP_DB_NAME',
  user: 'CYBERRP_DB_USER',
  password: 'CYBERRP_DB_PASSWORD',
};

export const configSchema = fileSchema.extend({ db: dbSchema });

export type CyberRPConfig = z.infer<typeof configSchema>;

export function keyConfigDefaults(config: CyberRPConfig) {
  return {
    defaults: {
      'cyberrp:vehicles.lock': config.vehicles.lockKey,
      'cyberrp:vehicles.trunk': config.vehicles.trunkKey,
      ...config.keys.defaults,
    },
    maxQuickEmotes: config.keys.maxQuickEmotes,
  };
}

type Env = Record<string, string | undefined>;

export function parseConfig(json: unknown, env: Env): CyberRPConfig {
  const problems: string[] = [];

  const file = fileSchema.safeParse(json);
  if (!file.success) {
    for (const issue of file.error.issues) {
      problems.push(`${issue.path.join('.') || 'config'}: ${issue.message}`);
    }
  }

  const db = dbSchema.safeParse({
    host: env.CYBERRP_DB_HOST,
    port: env.CYBERRP_DB_PORT,
    database: env.CYBERRP_DB_NAME,
    user: env.CYBERRP_DB_USER,
    password: env.CYBERRP_DB_PASSWORD,
  });
  if (!db.success) {
    for (const issue of db.error.issues) {
      const key = issue.path[0] as keyof typeof DB_ENV_VARS;
      problems.push(`${DB_ENV_VARS[key] ?? 'db'}: ${issue.message}`);
    }
  }

  if (file.success && !file.data.locales.includes(file.data.defaultLocale)) {
    problems.push(
      `defaultLocale: "${file.data.defaultLocale}" is not in locales (${file.data.locales.join(', ')})`,
    );
  }

  if (
    file.success &&
    file.data.identityProvider === 'dev' &&
    env.NODE_ENV === 'production'
  ) {
    problems.push(
      "identityProvider: 'dev' is not allowed when NODE_ENV is production",
    );
  }

  if (!file.success || !db.success || problems.length > 0) {
    throw new Error(
      `Invalid CyberRP configuration:\n- ${problems.join('\n- ')}`,
    );
  }

  return { ...file.data, db: db.data };
}

/** every environment variable the core reads */
const ENV_KEYS = [...Object.values(DB_ENV_VARS), 'NODE_ENV'] as const;

/** Per key: the runtime value when set, else the build-time one. */
export function mergeEnv(runtime: Env, build: Env): Env {
  const out: Env = {};
  for (const key of ENV_KEYS) {
    const value = runtime[key] ? runtime[key] : build[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/**
 * Build-time values. Only NODE_ENV is defined by tsdown.config.ts; the DB
 * settings are never inlined (no secret in dist), they come from the runtime
 * environment. Any other `import.meta.env.X` would compile to `{}.env.X`
 * (cjs output) and throw at load.
 */
function buildEnv(): Env {
  return { NODE_ENV: import.meta.env.NODE_ENV };
}

function runtimeEnv(): Env {
  const proc = (globalThis as { process?: { env?: Env } }).process;
  return proc?.env ?? {};
}

export function loadConfig(): CyberRPConfig {
  const json: unknown = JSON.parse(
    mp.resources.loadFile('cyberrp', 'cyberrp.config.json'),
  );
  return parseConfig(json, mergeEnv(runtimeEnv(), buildEnv()));
}

export function rescuePoint(config: CyberRPConfig, origin?: string) {
  return (origin && Object.hasOwn(config.unstuckByOrigin ?? {}, origin)
    ? config.unstuckByOrigin?.[origin]
    : undefined) ?? config.unstuckSpawn ?? config.defaultSpawn;
}

export type NeedsConfig = CyberRPConfig['needs'];
