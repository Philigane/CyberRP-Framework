import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gamedataStatPoolType, gamedataStatType, gameGodModeType, gamePSMVitals, gameStatModifierType } from '@cybermp/client-types/enums';

const native = vi.hoisted(() => ({
  spawn: vi.fn(() => 123),
  despawn: vi.fn(),
  find: vi.fn(() => ({ GetEntityID: () => 'vehicle' }) as unknown),
  mount: vi.fn(),
  loaded: vi.fn<(run: () => void) => void>(),
  setWeather: vi.fn(() => true),
  activeWeather: vi.fn(() => ({ name: '24h_weather_sunny' })),
  addGodmode: vi.fn(() => true),
  removeGodmode: vi.fn(() => true),
  readHealth: vi.fn(() => 65),
  isDead: vi.fn(() => false),
  vitals: vi.fn(() => gamePSMVitals.Alive),
  setHealth: vi.fn(),
  maxHealth: vi.fn(() => 160),
  poolMax: vi.fn(() => 0),
  addHealthModifier: vi.fn(() => true),
  clearHealth: vi.fn(),
  removeHealthModifier: vi.fn(() => true),
  spawnPlayer: vi.fn(() => true),
  applyFeature: vi.fn(),
  playerAvailable: vi.fn(() => true),
  deathHook: vi.fn<(self: unknown) => void>(),
}));
const playerEntity = { hash: 42 };
const puppet = {
  GetEntityID: () => playerEntity,
  GetWorldPosition: () => ({ x: 50, y: 20, z: 10 }),
  GetWorldYaw: () => 24,
  IsDead: native.isDead,
  IsIncapacitated: () => false,
  GetPlayerStateMachineBlackboard: () => ({ GetInt: native.vitals }),
  GetAnimationControllerComponent: () => ({ ApplyFeature: native.applyFeature }),
};
vi.mock('../src/mp', () => ({
  mp: {
    events: { on: vi.fn() },
    local: { spawnVehicle: native.spawn, despawnVehicle: native.despawn, spawnPlayer: native.spawnPlayer },
    game: {
      hashes: { toTweakdbid: () => '12345', toCname: () => '67890' },
      onceGameLoaded: native.loaded,
      onInit: (run: () => void) => run(),
      observeBefore: (_class: string, _method: string, run: (self: unknown) => void) => native.deathHook.mockImplementation(run),
      GetPlayer: () => native.playerAvailable() ? puppet : undefined,
      GetPlayerObject: () => native.playerAvailable() ? puppet : undefined,
      GetAllBlackboardDefs: () => ({ PlayerStateMachine: { Vitals: {} } }),
      AnimFeature_SwimmingData: class {},
      gameConstantStatModifierData_Deprecated: class {},
      gameObject: class {},
      entEntityID: class {},
      gamemountingMountingSlotId: class {},
      gamemountingMountingInfo: class {},
      gameMountEventData: class {},
      gamemountingMountingRequest: class {},
      ScriptGameInstance: {
        GetPlayerSystem: () => undefined,
        GetGodModeSystem: () => ({ AddGodMode: native.addGodmode, RemoveGodMode: native.removeGodmode }),
        GetStatsSystem: () => ({
          GetStatValue: native.maxHealth,
          AddModifier: native.addHealthModifier,
          RemoveAllModifiers: native.clearHealth,
          RemoveModifier: native.removeHealthModifier,
        }),
        GetStatPoolsSystem: () => ({
          GetStatPoolValue: native.readHealth,
          GetStatPoolMaxPointValue: native.poolMax,
          RequestSettingStatPoolValueIgnoreChangeMode: native.setHealth,
        }),
        GetWeatherSystem: () => ({ SetWeather: native.setWeather, GetWeatherState: native.activeWeather }),
        FindEntityByID: native.find,
        GetMountingFacility: () => ({ Mount: native.mount }),
      },
    },
  },
}));

import { createLocalAdminTools } from '../src/admin-tools';

const request = {
  model: 'v_sport1_rayfield_caliburn_player',
  appearance: 'rayfield_caliburn__basic_player_01',
  characterId: 14,
  pose: { x: -1426.3, y: 1254.82, z: 23.32, yaw: 10 },
};

beforeEach(() => {
  vi.clearAllMocks();
  native.readHealth.mockReturnValue(65);
  native.maxHealth.mockReturnValue(160);
  native.poolMax.mockReturnValue(0);
  native.playerAvailable.mockReturnValue(true);
  native.vitals.mockReturnValue(gamePSMVitals.Alive);
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

it('creates a local fallback for the current session and cleans it up on exit', async () => {
  const local = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  await expect(local.spawnLocalVehicle({ ...request, characterId: 15 })).resolves.toBe(false);
  expect(native.spawn).not.toHaveBeenCalled();
  await expect(local.spawnLocalVehicle(request)).resolves.toBe(true);
  expect(native.spawn).toHaveBeenCalledExactlyOnceWith(12345n, 67890n, -1426.3, 1254.82, 23.32, 0, 0, 10, false);
  expect(native.mount).toHaveBeenCalledTimes(1);
  local.clear();
  local.clear();
  expect(native.despawn).toHaveBeenCalledExactlyOnceWith(123);
});

it('reports a failure and releases a handle never materialized by the game', async () => {
  const local = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  native.find.mockReturnValue(undefined);
  const result = local.spawnLocalVehicle(request);
  await vi.advanceTimersByTimeAsync(2500);
  await expect(result).resolves.toBe(false);
  expect(native.mount).not.toHaveBeenCalled();
  expect(native.despawn).toHaveBeenCalledExactlyOnceWith(123);
});

it('waits for the actual weather state after requesting a change', async () => {
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  native.loaded.mock.calls[0]?.[0]();
  const pending = tools.confirmWeather({ scope: 'local', weather: '24h_weather_rain' });
  expect(native.setWeather).toHaveBeenCalledExactlyOnceWith('24h_weather_rain', 1, 5);
  native.activeWeather.mockReturnValue({ name: '24h_weather_rain' });
  await vi.advanceTimersByTimeAsync(125);
  await expect(pending).resolves.toEqual({ accepted: true, active: '24h_weather_rain' });
});

it('uses a named Godmode source and releases it when the character exits', async () => {
  const publish = vi.fn();
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn(), publish);
  const input = { action: 'godmode', characterId: 14 } as const;
  await expect(tools.health({ ...input, characterId: 90 })).resolves.toBe(false);
  expect(native.addGodmode).not.toHaveBeenCalled();
  await expect(tools.health(input)).resolves.toBe(true);
  expect(native.addGodmode).toHaveBeenCalledWith(playerEntity, gameGodModeType.Invulnerable, 'CyberRP.AdminGodmode');
  expect(publish).toHaveBeenLastCalledWith(true);
  tools.clear();
  expect(native.removeGodmode).toHaveBeenCalledExactlyOnceWith(playerEntity, gameGodModeType.Invulnerable, 'CyberRP.AdminGodmode');
  expect(publish).toHaveBeenLastCalledWith(false);
});

it('confirms restored hit points against the character maximum without respawning', async () => {
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  const healing = tools.health({ action: 'heal', characterId: 14 });
  expect(native.setHealth).toHaveBeenCalledWith(playerEntity, gamedataStatPoolType.Health, 160, expect.anything(), false);
  native.readHealth.mockReturnValue(160);
  await vi.advanceTimersByTimeAsync(50);
  await expect(healing).resolves.toBe(true);
  expect(native.spawnPlayer).not.toHaveBeenCalled();
});

it('restores zero hit points, respawns at the same pose and waits for the death state to clear', async () => {
  native.readHealth.mockReturnValue(0);
  native.vitals.mockReturnValue(gamePSMVitals.Dead);
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  const result = vi.fn();
  const healing = tools.health({ action: 'heal', characterId: 14 }).then(result);
  expect(native.setHealth).toHaveBeenCalledWith(playerEntity, gamedataStatPoolType.Health, 160, expect.anything(), false);
  expect(native.spawnPlayer).toHaveBeenCalledExactlyOnceWith(50, 20, 10, 24);
  native.readHealth.mockReturnValue(160);
  await vi.advanceTimersByTimeAsync(300);
  expect(native.applyFeature).toHaveBeenNthCalledWith(1, 'SwimmingData', expect.objectContaining({ state: 1 }));
  expect(native.applyFeature).toHaveBeenNthCalledWith(2, 'SwimmingData', expect.objectContaining({ state: 0 }));
  expect(result).not.toHaveBeenCalled();
  native.vitals.mockReturnValue(gamePSMVitals.Alive);
  await vi.advanceTimersByTimeAsync(50);
  await healing;
  expect(result).toHaveBeenCalledWith(true);
});

it('uses the captured death position if the game temporarily releases the player puppet', async () => {
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  native.deathHook(puppet);
  native.playerAvailable.mockReturnValue(false);
  const result = tools.health({ action: 'heal', characterId: 14 });
  expect(native.spawnPlayer).toHaveBeenCalledExactlyOnceWith(50, 20, 10, 24);
  native.playerAvailable.mockReturnValue(true);
  native.readHealth.mockReturnValue(0);
  native.maxHealth.mockReturnValue(0);
  await vi.advanceTimersByTimeAsync(250);
  expect(native.addHealthModifier).toHaveBeenCalledWith(playerEntity, expect.objectContaining({
    statType: gamedataStatType.Health, modifierType: gameStatModifierType.Additive, value: 160,
  }));
  expect(native.setHealth).toHaveBeenCalledWith(playerEntity, gamedataStatPoolType.Health, 160, expect.anything(), false);
  native.readHealth.mockReturnValue(160);
  native.maxHealth.mockReturnValue(160);
  await vi.advanceTimersByTimeAsync(150);
  await expect(result).resolves.toBe(true);
});

it('rebuilds a zero maximum before reviving and writes the observed absolute maximum', async () => {
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  tools.rememberHealth();
  native.readHealth.mockReturnValue(0);
  native.maxHealth.mockReturnValue(0);
  native.addHealthModifier.mockImplementationOnce(() => {
    native.maxHealth.mockReturnValue(160);
    return true;
  });
  const result = tools.health({ action: 'heal', characterId: 14 });
  expect(native.addHealthModifier).toHaveBeenCalledOnce();
  expect(native.addHealthModifier.mock.invocationCallOrder[0]).toBeLessThan(native.spawnPlayer.mock.invocationCallOrder[0]!);
  expect(native.setHealth).toHaveBeenCalledWith(playerEntity, gamedataStatPoolType.Health, 160, expect.anything(), false);
  native.readHealth.mockReturnValue(160);
  await vi.advanceTimersByTimeAsync(350);
  await expect(result).resolves.toBe(true);
  tools.clear();
  expect(native.removeHealthModifier).toHaveBeenCalledWith(playerEntity, expect.objectContaining({ value: 160 }));
});

it('revives four times and clears modifiers only when the additive repair fails', async () => {
  const log = vi.fn();
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), log);
  tools.rememberHealth();
  for (let i = 0; i < 4; i++) {
    native.readHealth.mockReturnValue(0);
    native.maxHealth.mockReturnValue(0);
    if (i) native.addHealthModifier.mockImplementationOnce(() => true);
    native.addHealthModifier.mockImplementationOnce(() => {
      native.maxHealth.mockReturnValue(160);
      return true;
    });
    const result = tools.revive({characterId: 14, healthFraction: 0.25, pose: request.pose});
    expect(native.clearHealth).toHaveBeenCalledTimes(i);
    expect(native.setHealth).toHaveBeenLastCalledWith(playerEntity, gamedataStatPoolType.Health, 40, expect.anything(), false);
    native.readHealth.mockReturnValue(160);
    const done = vi.fn();
    void result.then(done);
    await vi.advanceTimersByTimeAsync(350);
    expect(done).not.toHaveBeenCalled();
    expect(native.setHealth.mock.invocationCallOrder.at(-1)).toBeGreaterThan(native.applyFeature.mock.invocationCallOrder.at(-1)!);
    expect(native.setHealth).toHaveBeenLastCalledWith(playerEntity, gamedataStatPoolType.Health, 40, expect.anything(), false);
    native.readHealth.mockReturnValue(40.5);
    await vi.advanceTimersByTimeAsync(50);
    await expect(result).resolves.toBe(true);
  }
  expect(native.clearHealth).toHaveBeenCalledWith(playerEntity, gamedataStatType.Health, true);
  expect(log).toHaveBeenCalledWith('CyberRP: revive health rebuilt with all modifiers cleared max=160');
  expect(native.spawnPlayer).toHaveBeenCalledTimes(4);
});

it('writes the fraction after standing even when the pre-write reading is already on target', async () => {
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), vi.fn());
  native.readHealth.mockReturnValue(0);
  const done = vi.fn();
  const result = tools.revive({characterId: 14, healthFraction: 0.25, pose: request.pose}).then(done);
  native.readHealth.mockReturnValue(40);
  await vi.advanceTimersByTimeAsync(300);
  expect(native.setHealth).toHaveBeenCalledTimes(2);
  expect(done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(50);
  await result;
  expect(done).toHaveBeenCalledWith(true);
});
