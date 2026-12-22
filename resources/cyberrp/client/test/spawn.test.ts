import { ELoadingScreenState, EPlayerGender } from '@cybermp/client-types/enums';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type SpawnModule = typeof import('../src/spawn');

let spawnModule: SpawnModule;

beforeEach(async () => {
  // The watcher state is module-wide: every test starts from a fresh module.
  vi.resetModules();
  spawnModule = await import('../src/spawn');
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(options: { male: boolean; watch?: boolean; fireDuringSetGender?: boolean }) {
  const spawnPlayer = vi.fn(() => true);
  const setDefaultSpawnPosition = vi.fn();
  let loading = ELoadingScreenState.Hidden;
  let genderObserver: ((self: unknown, gender: EPlayerGender) => void) | undefined;
  const observe = vi.fn((cls: string, method: string, cb: (self: unknown, gender: EPlayerGender) => void) => {
    if (cls === 'gameuiICharacterCustomizationSystem' && method === 'OnPlayerGenderChanged') genderObserver = cb;
  });
  const fireGenderChanged = (gender: EPlayerGender) => genderObserver?.({}, gender);
  const setPlayerGender = vi.fn((gender: EPlayerGender) => {
    if (options.fireDuringSetGender) fireGenderChanged(gender);
  });
  const game = {
    onInit: (cb: () => void) => cb(),
    observe,
    Vector3: class {},
    ScriptGameInstance: {
      GetLoadingScreenSystem: () => ({ GetLoadingScreenState: () => loading }),
      GetMultiplayerSystem: () => ({ SetDefaultSpawnPosition: setDefaultSpawnPosition }),
      GetCharacterCustomizationSystem: () => ({
        SetPlayerGender: setPlayerGender,
        GetState: () => ({ IsBodyGenderMale: () => options.male }),
      }),
    },
  };
  const mp = { local: { spawnPlayer }, game } as unknown as Parameters<SpawnModule['spawnAt']>[0];
  const log = vi.fn();
  if (options.watch !== false) spawnModule.installGenderChangeWatcher(game as never, log);
  return {
    mp,
    log,
    spawnPlayer,
    setPlayerGender,
    setDefaultSpawnPosition,
    fireGenderChanged,
    setLoading: (state: ELoadingScreenState) => {
      loading = state;
    },
  };
}

it('spawns once, only after OnPlayerGenderChanged and the loading screen, when the body sex changes', async () => {
  const h = setup({ male: true });
  h.setLoading(ELoadingScreenState.Started);

  const spawn = spawnModule.spawnAt(h.mp, { x: 1, y: 2, z: 3 }, 90, 'female', h.log);
  await vi.advanceTimersByTimeAsync(300);
  expect(h.setPlayerGender).not.toHaveBeenCalled();

  h.setLoading(ELoadingScreenState.Hidden);
  await vi.advanceTimersByTimeAsync(100);
  expect(h.setDefaultSpawnPosition).toHaveBeenCalledExactlyOnceWith({ x: 1, y: 2, z: 3 }, 90);
  expect(h.setPlayerGender).toHaveBeenCalledExactlyOnceWith(EPlayerGender.Female, false);
  expect(h.setDefaultSpawnPosition).toHaveBeenCalledBefore(h.setPlayerGender);

  // The map is torn down and the session restarts: no spawn until the game says the change is done.
  await vi.advanceTimersByTimeAsync(spawnModule.GENDER_CHANGE_TIMEOUT_MS - 1000);
  expect(h.spawnPlayer).not.toHaveBeenCalled();

  h.setLoading(ELoadingScreenState.Started);
  h.fireGenderChanged(EPlayerGender.Female);
  await vi.advanceTimersByTimeAsync(300);
  expect(h.spawnPlayer).not.toHaveBeenCalled();

  h.setLoading(ELoadingScreenState.Hidden);
  await vi.runAllTimersAsync();
  expect(await spawn).toBe(true);
  expect(h.spawnPlayer).toHaveBeenCalledExactlyOnceWith(1, 2, 3, 90);
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('OnPlayerGenderChanged received'));
  expect(h.log).not.toHaveBeenCalledWith(expect.stringContaining('spawning anyway'));

  // A later event (another change, another resource) does not spawn again.
  h.fireGenderChanged(EPlayerGender.Female);
  await vi.runAllTimersAsync();
  expect(h.spawnPlayer).toHaveBeenCalledOnce();
});

it('catches an OnPlayerGenderChanged fired while SetPlayerGender is still running', async () => {
  const h = setup({ male: false, fireDuringSetGender: true });

  const spawn = spawnModule.spawnAt(h.mp, { x: 4, y: 5, z: 6 }, 10, 'male', h.log);
  await vi.advanceTimersByTimeAsync(0);
  expect(await spawn).toBe(true);
  expect(h.setPlayerGender).toHaveBeenCalledExactlyOnceWith(EPlayerGender.Male, false);
  expect(h.spawnPlayer).toHaveBeenCalledExactlyOnceWith(4, 5, 6, 10);
  expect(h.setPlayerGender).toHaveBeenCalledBefore(h.spawnPlayer);
});

it('keeps the direct path when the body sex already matches', async () => {
  const h = setup({ male: false });

  const spawn = spawnModule.spawnAt(h.mp, { x: 1, y: 2, z: 3 }, 90, 'female', h.log);
  await vi.advanceTimersByTimeAsync(0);
  expect(await spawn).toBe(true);
  expect(h.setPlayerGender).not.toHaveBeenCalled();
  expect(h.setDefaultSpawnPosition).not.toHaveBeenCalled();
  expect(h.spawnPlayer).toHaveBeenCalledExactlyOnceWith(1, 2, 3, 90);
});

it('keeps the direct path when no body sex is given', async () => {
  const h = setup({ male: true });

  const spawn = spawnModule.spawnAt(h.mp, { x: 1, y: 2, z: 3 }, 90, undefined, h.log);
  await vi.advanceTimersByTimeAsync(0);
  expect(await spawn).toBe(true);
  expect(h.setPlayerGender).not.toHaveBeenCalled();
  expect(h.spawnPlayer).toHaveBeenCalledExactlyOnceWith(1, 2, 3, 90);
});

it('spawns once after the timeout when OnPlayerGenderChanged never comes', async () => {
  const h = setup({ male: true });

  const spawn = spawnModule.spawnAt(h.mp, { x: 1, y: 2, z: 3 }, 90, 'female', h.log);
  await vi.advanceTimersByTimeAsync(spawnModule.GENDER_CHANGE_TIMEOUT_MS - 1);
  expect(h.spawnPlayer).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);
  expect(await spawn).toBe(true);
  expect(h.spawnPlayer).toHaveBeenCalledOnce();
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('spawning anyway'));

  h.fireGenderChanged(EPlayerGender.Female);
  await vi.runAllTimersAsync();
  expect(h.spawnPlayer).toHaveBeenCalledOnce();
});

it('does not hang when the watcher was never installed', async () => {
  const h = setup({ male: true, watch: false });

  const spawn = spawnModule.spawnAt(h.mp, { x: 1, y: 2, z: 3 }, 90, 'female', h.log);
  await vi.runAllTimersAsync();
  expect(await spawn).toBe(true);
  expect(h.spawnPlayer).toHaveBeenCalledOnce();
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('watcher not installed'));
});
