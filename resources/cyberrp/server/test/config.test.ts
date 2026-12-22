import { describe, expect, it } from 'vitest';
import {
  defaultHoloMapSettings,
  parseHoloMapSettings,
} from '../../shared/holo-map';
import { defaultVoiceRangeMeters, voiceRanges } from '../../shared/voice-range';
import { mergeEnv, parseConfig } from '../src/config/config';

const env = {
  CYBERRP_DB_HOST: '127.0.0.1',
  CYBERRP_DB_PORT: '3306',
  CYBERRP_DB_NAME: 'cyberrp',
  CYBERRP_DB_USER: 'cyberrp',
  CYBERRP_DB_PASSWORD: 'secret',
};

describe('parseConfig', () => {
  it('accepts a cigarette duration and future interaction settings, rejects invalid durations', () => {
    expect(parseConfig({ interactions: { cigaretteSeconds: 12, places: true } }, env).interactions)
      .toEqual({ cigaretteSeconds: 12, places: true, cigarette: true, consumables: true, reach: 1.35 });
    const settings = { places: false, cigarette: false, consumables: false, reach: 1.75, cigaretteSeconds: 45 };
    expect(parseConfig({ interactions: settings }, env).interactions).toEqual(settings);
    for (const bad of [{ reach: 0 }, { reach: Infinity }, { cigarette: 0 }, { places: 1 }, { consumables: 'off' }])
      expect(() => parseConfig({ interactions: bad }, env)).toThrow();
    for (const cigaretteSeconds of [0, -1, Infinity]) {
      expect(() => parseConfig({ interactions: { cigaretteSeconds } }, env)).toThrow();
    }
  });
  it('config defaults', () => {
    const { inventory } = parseConfig({}, env);
    expect('quickSlots' in inventory).toBe(false);
    expect('quickSlotCycleKey' in inventory).toBe(false);
    expect(inventory.spawnGuardSeconds).toBe(20);
    expect(
      parseConfig({ inventory: { worldPickup: { enabled: false } } }, env)
        .inventory,
    ).toEqual({
      ...inventory,
      worldPickup: { ...inventory.worldPickup, enabled: false },
    });
  });

  it('no longer knows the quick-slot settings', () => {
    expect(() =>
      parseConfig({ inventory: { quickSlotCycleKey: 'IK_V' } }, env),
    ).toThrow();
    expect(() => parseConfig({ inventory: { quickSlots: 4 } }, env)).toThrow();
  });
  it('fills every default', () => {
    expect(parseConfig({}, env)).toEqual({
      interactions: { places: true, cigarette: true, consumables: true, cigaretteSeconds: 180, reach: 1.35 },
      eyeGlow: { intensity: 0.1, colors: { 'cyberrp:map': 'cyan' }, defaultColor: 'cyan' },
      keys: { defaults: {}, maxQuickEmotes: 10 },
      notifications: { max: 5, defaultSeconds: 5 },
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
      money: {
        startingBalance: 0,
        feeAccount: null,
        feedRadius: 60,
        useRange: 2,
        idleSeconds: 60,
        scanMs: 2000,
        withdrawScan: true,
      },
      needs: {enabled:true,hud:true,tickSeconds:10,hungerHours:3,thirstHours:2,eatRestore:30,drinkRestore:30,starveDamage:0.01,wakeValue:50,showBelow:30,psychosisShowFrom:25,items:{}},
      health: { regeneration: false },
      death: { timeoutSeconds:300, abandonKey:'IK_E', abandonHoldSeconds:3, wakeHealth:0.25 },
      fallRescue: { enabled:true, minZ:-150, fallSeconds:10, minDropPerSecond:5 },
      doors: { toggleKey:'IK_L',range:2.5,refreshSeconds:2,refreshRadius:60 },
      vehicles: {
        lockKey: 'IK_L',
        trunkKey: 'IK_K',
        lockRange: 5,
        trunkRange: 6,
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
      hud: { minimap: true },
      holoMap: { keepVehicleCamera: false, hiddenKinds: [] },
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
      voiceRangeMeters: defaultVoiceRangeMeters,
      defaultSpawn: { x: -1430.9176, y: 1262.3413, z: 23.0705, yaw: -165.2 },
      db: {
        host: '127.0.0.1',
        port: 3306,
        database: 'cyberrp',
        user: 'cyberrp',
        password: 'secret',
      },
    });
  });

  it('validates the hud and holoMap settings', () => {
    const base = parseConfig({}, env);
    expect(base.hud.minimap).toBe(true);
    expect(base.holoMap.keepVehicleCamera).toBe(false);
    expect(parseConfig({ holoMap: { hiddenKinds: ['quest'] } }, env).holoMap.hiddenKinds).toEqual(['quest']);
    expect(() => parseConfig({ holoMap: { hiddenKinds: ['invalid'] } }, env)).toThrow(/hiddenKinds/);
    expect(parseConfig({ hud: { minimap: false } }, env).hud.minimap).toBe(
      false,
    );
    expect(
      parseConfig({ holoMap: { keepVehicleCamera: true } }, env).holoMap
        .keepVehicleCamera,
    ).toBe(true);
    expect(() => parseConfig({ hud: { minimap: 'no' } }, env)).toThrow(
      /minimap/,
    );
    expect(() => parseConfig({ hud: { nope: 1 } }, env)).toThrow(/hud/);
    expect(() => parseConfig({ holoMap: { nope: 1 } }, env)).toThrow(/holoMap/);
  });

  it('validates the money settings', () => {
    expect(
      parseConfig(
        { money: { feeAccount: 'MB-1234-5678', startingBalance: 500 } },
        env,
      ).money,
    ).toMatchObject({
      feeAccount: 'MB-1234-5678',
      startingBalance: 500,
      scanMs: 2000,
      withdrawScan: true,
    });
    expect(
      parseConfig({ money: { withdrawScan: false } }, env).money.withdrawScan,
    ).toBe(false);
    expect(() => parseConfig({ money: { withdrawScan: 'no' } }, env)).toThrow(
      /withdrawScan/,
    );
    expect(() => parseConfig({ money: { feeAccount: 'bad' } }, env)).toThrow(
      /feeAccount/,
    );
    expect(() => parseConfig({ money: { startingBalance: -1 } }, env)).toThrow(
      /startingBalance/,
    );
    expect(() => parseConfig({ money: { nope: 1 } }, env)).toThrow(/money/);
  });

  it('fills and validates jobs settings', () => {
    expect(parseConfig({ jobs: {} }, env).jobs).toEqual({
      maxJobs: 1,
      maxFactions: 1,
      salaryRates: [100, 50, 25],
      payIntervalMinutes: 30,
      billMax: 100000,
      salaryMax: 5000,
      interactRange: 3,
      proposalSeconds: 30,
    });
    expect(() => parseConfig({ jobs: { salaryRates: [] } }, env)).toThrow(
      /salaryRates/,
    );
    expect(() => parseConfig({ jobs: { maxJobs: 0 } }, env)).toThrow(/maxJobs/);
    expect(
      parseConfig({ jobs: { maxJobs: 2, salaryRates: [100, 0] } }, env).jobs,
    ).toMatchObject({ maxJobs: 2, salaryRates: [100, 0] });
  });

  it('accepts custom voice distances, including the bounds', () => {
    const voiceRangeMeters = { whisper: 0.5, normal: 12, shout: 30, yell: 200 };
    expect(parseConfig({ voiceRangeMeters }, env).voiceRangeMeters).toEqual(
      voiceRangeMeters,
    );
  });

  for (const range of voiceRanges) {
    it.each([
      0.49, 200.01,
    ])(`rejects an out-of-range ${range} distance: %s`, (meters) => {
      expect(() =>
        parseConfig(
          {
            voiceRangeMeters: { ...defaultVoiceRangeMeters, [range]: meters },
          },
          env,
        ),
      ).toThrow(new RegExp(`voiceRangeMeters.${range}`));
    });
  }

  it('rejects incomplete or unknown voice distance keys', () => {
    expect(() =>
      parseConfig({ voiceRangeMeters: { whisper: 3 } }, env),
    ).toThrow(/voiceRangeMeters/);
    expect(() =>
      parseConfig(
        { voiceRangeMeters: { ...defaultVoiceRangeMeters, loud: 50 } },
        env,
      ),
    ).toThrow(/voiceRangeMeters/);
  });

  it('names the offending field when a value is out of range', () => {
    expect(() => parseConfig({ maxCharacters: 0 }, env)).toThrow(
      /maxCharacters/,
    );
  });

  it('names the missing env var', () => {
    expect(() => parseConfig({}, {})).toThrow(/CYBERRP_DB_HOST/);
  });

  it('rejects the dev identity provider in production', () => {
    expect(() =>
      parseConfig(
        { identityProvider: 'dev' },
        { ...env, NODE_ENV: 'production' },
      ),
    ).toThrow(/dev/);
  });

  it('allows the dev identity provider outside production', () => {
    expect(parseConfig({ identityProvider: 'dev' }, env).identityProvider).toBe(
      'dev',
    );
  });

  it('rejects unknown keys in the JSON, including db', () => {
    expect(() => parseConfig({ db: { host: 'evil' } }, env)).toThrow(/db/);
    expect(() => parseConfig({ maxCharacter: 2 }, env)).toThrow(/maxCharacter/);
  });

  it('only accepts a declared language as default locale', () => {
    expect(parseConfig({ defaultLocale: 'en' }, env).defaultLocale).toBe('en');
    expect(() => parseConfig({ defaultLocale: 'de' }, env)).toThrow(
      /defaultLocale/,
    );
    expect(
      parseConfig({ locales: ['fr', 'de'], defaultLocale: 'de' }, env).defaultLocale,
    ).toBe('de');
  });

  it('declares fr and en by default and checks language codes', () => {
    expect(parseConfig({}, env).locales).toEqual(['fr', 'en']);
    expect(parseConfig({ locales: ['fr', 'pt-BR'] }, env).locales).toEqual(['fr', 'pt-BR']);
    expect(() => parseConfig({ locales: ['FR'] }, env)).toThrow(/locales/);
    expect(() => parseConfig({ locales: [] }, env)).toThrow(/locales/);
    expect(() => parseConfig({ locales: ['fr', 'fr'] }, env)).toThrow(/locales/);
  });
});

describe('nativeLanguage (lot 11h-2)', () => {
  it('is on with no forced game language by default', () => {
    expect(parseConfig({}, env).nativeLanguage).toEqual({ enabled: true, map: {} });
  });
  it('accepts a forced game language per code and refuses a malformed one', () => {
    expect(parseConfig({ nativeLanguage: { enabled: false, map: { es: 'es-mx' } } }, env).nativeLanguage)
      .toEqual({ enabled: false, map: { es: 'es-mx' } });
    expect(() => parseConfig({ nativeLanguage: { map: { es: 'mexican' } } }, env)).toThrow(/nativeLanguage/);
    expect(() => parseConfig({ nativeLanguage: { map: { ES: 'es-mx' } } }, env)).toThrow(/nativeLanguage/);
  });
});

describe('mergeEnv', () => {
  it('prefers the runtime value per key and falls back to the build value', () => {
    const merged = mergeEnv(
      { CYBERRP_DB_HOST: 'db', NODE_ENV: 'production', OTHER: 'x' },
      {
        CYBERRP_DB_HOST: 'localhost',
        CYBERRP_DB_PORT: '3307',
        NODE_ENV: 'development',
      },
    );
    expect(merged.CYBERRP_DB_HOST).toBe('db');
    expect(merged.CYBERRP_DB_PORT).toBe('3307');
    expect(merged.NODE_ENV).toBe('production');
    expect(merged.CYBERRP_DB_PASSWORD).toBeUndefined();
    expect('OTHER' in merged).toBe(false);
  });

  it('ignores empty runtime values', () => {
    expect(
      mergeEnv({ CYBERRP_DB_USER: '' }, { CYBERRP_DB_USER: 'u' })
        .CYBERRP_DB_USER,
    ).toBe('u');
  });
});

describe('parseHoloMapSettings', () => {
  it('falls back to the defaults field by field', () => {
    expect(parseHoloMapSettings(undefined)).toEqual(defaultHoloMapSettings);
    expect(parseHoloMapSettings({ minimap: false })).toEqual({
      minimap: false,
      keepVehicleCamera: false,
    });
    expect(
      parseHoloMapSettings({ minimap: 'x', keepVehicleCamera: true }),
    ).toEqual({ minimap: true, keepVehicleCamera: true });
  });
});

it('validates vehicle settings and retains a fallback trunk capacity', () => {
  expect(
    parseConfig({ vehicles: { trunkCapacity: { bikes: 10 } } }, env).vehicles
      .trunkCapacity,
  ).toMatchObject({ bikes: 10, default: 30 });
  for (const vehicles of [
    { chipFee: -1 },
    { storeRange: 0 },
    { positionSaveSeconds: 0 },
    { lockKey: '' },
    { trunkCapacity: { default: -1 } },
    { orgAutoChip: 'yes' },
  ]) {
    expect(() => parseConfig({ vehicles }, env)).toThrow();
  }
});

it('accepts a short death timer, defaults to no hospital and validates wake health',()=>{
  const config=parseConfig({death:{timeoutSeconds:10}},env);
  expect(config.death.hospital).toBeUndefined();
  expect(config.death.timeoutSeconds).toBe(10);
  for(const wakeHealth of [0,-1,1.1]) expect(()=>parseConfig({death:{wakeHealth}},env)).toThrow();
});

it('uses the origin rescue point when no hospital is configured',async()=>{
 const { rescuePoint }=await import('../src/config/config');
 const point={x:10,y:15,z:12,yaw:30};
 const config=parseConfig({unstuckByOrigin:{city:point}},env);
 expect(config.death.hospital??rescuePoint(config,'city')).toEqual(point);
 expect(rescuePoint(config,'other')).toEqual(config.defaultSpawn);
});

it('disables regeneration by default and requires an explicit boolean to enable it', () => {
  expect(parseConfig({ health: {} }, env).health.regeneration).toBe(false);
  expect(parseConfig({ health: { regeneration: true } }, env).health.regeneration).toBe(true);
  expect(() => parseConfig({ health: { regeneration: 'false' } }, env)).toThrow();
});

it('validates needs and per-item adjustments',()=>{
 expect(parseConfig({needs:{items:{'Items.X':{thirst:-20}}}},env).needs.items['Items.X']).toEqual({thirst:-20});
 for(const needs of [{oops:1},{tickSeconds:0},{thirstHours:-1},{starveDamage:1.1},{showBelow:120},{psychosisShowFrom:-1},{items:{x:{hunger:150}}}])
  expect(()=>parseConfig({needs},env)).toThrow();
});
