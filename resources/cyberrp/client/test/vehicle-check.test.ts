import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  spawn: vi.fn<(...args: unknown[]) => number>(),
  despawn: vi.fn(),
  find: vi.fn<() => unknown>(),
}));
vi.mock('../src/mp', () => ({ mp: {
  events: { on: vi.fn() },
  local: { spawnVehicle: native.spawn, despawnVehicle: native.despawn },
  game: {
    onInit: vi.fn(), onceGameLoaded: vi.fn(), entEntityID: class {},
    hashes: { toTweakdbid: (id: string) => id.endsWith('bad') ? '2' : '1', toCname: () => '0' },
    GetPlayer: () => ({ GetWorldPosition: () => ({ x: 10, y: 20, z: 30 }),
      GetWorldForward: () => ({ x: 0, y: 1, z: 0 }), GetWorldYaw: () => 90 }),
    ScriptGameInstance: { FindEntityByID: native.find },
  },
} }));

import { createLocalAdminTools } from '../src/admin-tools';
const list = ['good', 'bad', 'other'].map(id => ({ id, appearance: '' }));
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  native.spawn.mockImplementation(id => id === 2n ? 0 : 123);
  native.find.mockReturnValue({});
});
afterEach(() => vi.useRealTimers());

it('logs the failed model and despawns every created handle, eight metres ahead', async () => {
  const log = vi.fn();
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), log);
  const pending = tools.checkVehicles(list, 0);
  await vi.runAllTimersAsync();
  await expect(pending).resolves.toBe(true);
  expect(log).toHaveBeenCalledWith('CyberRP: [vehcheck] FAIL bad');
  expect(log).toHaveBeenLastCalledWith('CyberRP: [vehcheck] done ok=2 fail=1 ids=bad');
  expect(native.despawn.mock.calls).toEqual([[123], [123]]);
  expect(native.spawn).toHaveBeenCalledWith(1n, 0n, 10, 28, 30.25, 0, 0, 90, false);
});

it('times out at 2.4 seconds, frees missing entities and refuses overlapping runs', async () => {
  native.find.mockReturnValue(undefined);
  const log = vi.fn();
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), log);
  const pending = tools.checkVehicles([list[0]!], 0);
  await expect(tools.checkVehicles(list, 0)).resolves.toBe(false);
  await vi.advanceTimersByTimeAsync(2399);
  expect(native.despawn).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(301);
  await pending;
  expect(native.despawn).toHaveBeenCalledExactlyOnceWith(123);
  expect(log).toHaveBeenLastCalledWith('CyberRP: [vehcheck] done ok=0 fail=1 ids=good');
});

it.each(['stop', 'character'] as const)('cancels on %s and frees the current handle', async reason => {
  native.find.mockReturnValue(undefined);
  let characterId = 14;
  const tools = createLocalAdminTools(() => ({ characterId, name: 'V', locale: 'fr' }), vi.fn());
  const pending = tools.checkVehicles(list, 0);
  if (reason === 'stop') tools.stopVehicleCheck();
  else characterId++;
  await vi.runAllTimersAsync();
  await pending;
  expect(native.spawn).toHaveBeenCalledTimes(1);
  expect(native.despawn).toHaveBeenCalledExactlyOnceWith(123);
});

it('logs absolute progress every 25 entries when resuming a sliced list', async () => {
  const log = vi.fn();
  const tools = createLocalAdminTools(() => ({ characterId: 14, name: 'V', locale: 'fr' }), log);
  const pending = tools.checkVehicles(Array.from({ length: 26 }, (_, i) => ({ id: `car${i}`, appearance: '' })), 25);
  await vi.runAllTimersAsync();
  await pending;
  expect(log).toHaveBeenCalledWith('CyberRP: [vehcheck] 50/51');
  expect(native.despawn).toHaveBeenCalledTimes(26);
});
