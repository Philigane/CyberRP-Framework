import type { MpClient } from '@cybermp/client-types';
import { ELoadingScreenState, EPlayerGender } from '@cybermp/client-types/enums';
import type { CharacterInfo, Vector3 } from '@cyberrp/sdk/types';

const LOAD_POLL_MS = 100;
const LOAD_TIMEOUT_MS = 30_000;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function nativeLoadingState(game: MpClient['game']) {
  const system = game.ScriptGameInstance.GetLoadingScreenSystem?.();
  const state = system?.GetLoadingScreenState();
  return { system, active: state != null && Number(String(state)) !== ELoadingScreenState.Hidden };
}

async function waitForLoadingScreen(
  game: MpClient['game'],
  log: (message: string, error?: unknown) => void,
): Promise<void> {
  if (!nativeLoadingState(game).active) return;

  log('CyberRP: waiting for the active loading screen before spawning');
  const deadline = Date.now() + LOAD_TIMEOUT_MS;
  do {
    await wait(LOAD_POLL_MS);
    if (!nativeLoadingState(game).active) return;
  } while (Date.now() < deadline);
  throw new Error('loading screen did not close before character spawn');
}

/** Upper bound for OnPlayerGenderChanged: the map is torn down and the game session restarts in between. */
export const GENDER_CHANGE_TIMEOUT_MS = 20_000;

let genderWatcherInstalled = false;
let pendingGenderChange: ((gender: unknown) => void) | undefined;

/**
 * Must run while the script loads: CyberMP only installs observers registered from onInit
 * (one registered from onceGameLoaded never received the event).
 */
export function installGenderChangeWatcher(
  game: Pick<MpClient['game'], 'onInit' | 'observe'>,
  log: (message: string, error?: unknown) => void = () => {},
): void {
  game.onInit(() => {
    game.observe('gameuiICharacterCustomizationSystem', 'OnPlayerGenderChanged', (_self, gender) => {
      log(`CyberRP: OnPlayerGenderChanged received (${String(gender)})`);
      const resolve = pendingGenderChange;
      pendingGenderChange = undefined;
      resolve?.(gender);
    });
    genderWatcherInstalled = true;
  });
}

type GenderChangeWait = { promise: Promise<'changed' | 'timeout' | 'unwatched'>; cancel: () => void };

/** Arm before SetPlayerGender: the event may fire while that call is still running. */
function armGenderChange(timeoutMs: number): GenderChangeWait {
  if (!genderWatcherInstalled) return { promise: Promise.resolve('unwatched'), cancel: () => {} };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mine: ((gender: unknown) => void) | undefined;
  const promise = new Promise<'changed' | 'timeout'>((resolve) => {
    mine = () => {
      clearTimeout(timer);
      resolve('changed');
    };
    pendingGenderChange = mine;
    timer = setTimeout(() => {
      if (pendingGenderChange === mine) pendingGenderChange = undefined;
      resolve('timeout');
    }, timeoutMs);
  });
  return {
    promise,
    cancel: () => {
      clearTimeout(timer);
      if (pendingGenderChange === mine) pendingGenderChange = undefined;
    },
  };
}

/** Puts the local player into the world. Returns false when the runtime refused. */
export async function spawnAt(
  mp: Pick<MpClient, 'local' | 'game'>,
  position: { x: number; y: number; z: number },
  yaw: number,
  bodySex?: CharacterInfo['sex'],
  log: (message: string, error?: unknown) => void = () => {},
): Promise<boolean> {
  await waitForLoadingScreen(mp.game, log);
  if (bodySex) {
    let changed: GenderChangeWait | undefined;
    try {
      const customization = mp.game.ScriptGameInstance.GetCharacterCustomizationSystem();
      const male = bodySex === 'male';
      if (customization.GetState()?.IsBodyGenderMale() !== male) {
        // Changing the body can launch its own placement before spawnPlayer runs.
        // Give that transition the same destination as the explicit spawn.
        try {
          const target = Object.assign(new mp.game.Vector3(), position);
          mp.game.ScriptGameInstance.GetMultiplayerSystem().SetDefaultSpawnPosition(target, yaw);
          log(`CyberRP: prepared body-change spawn point at (${position.x}, ${position.y}, ${position.z}) yaw ${yaw}`);
        } catch (error) {
          log('CyberRP: could not set the body-change spawn point', error);
        }
        // The game deletes the map and restarts its session during the change: spawning
        // before OnPlayerGenderChanged leaves the server with a [0,0,0] position (CyberMP issue 26).
        const pending = armGenderChange(GENDER_CHANGE_TIMEOUT_MS);
        try {
          customization.SetPlayerGender(male ? EPlayerGender.Male : EPlayerGender.Female, false);
        } catch (error) {
          pending.cancel();
          throw error;
        }
        changed = pending;
        log('CyberRP: prepared ' + bodySex + ' body, waiting for OnPlayerGenderChanged before spawning');
      }
    } catch (error) {
      log('CyberRP: could not prepare the saved body before spawn', error);
    }
    if (changed) {
      const outcome = await changed.promise;
      if (outcome === 'timeout') {
        log(`CyberRP: no OnPlayerGenderChanged after ${GENDER_CHANGE_TIMEOUT_MS} ms, spawning anyway`);
      } else if (outcome === 'unwatched') {
        log('CyberRP: OnPlayerGenderChanged watcher not installed, spawning after a short settle');
        await wait(200);
      }
      await waitForLoadingScreen(mp.game, log);
    }
  }
  log(`CyberRP: spawning at (${position.x}, ${position.y}, ${position.z}) yaw ${yaw}`);
  return mp.local.spawnPlayer(position.x, position.y, position.z, yaw);
}

/** Moves the already spawned player (same call as freeroam's GTeleportService). */
export function teleportTo(
  mp: Pick<MpClient, 'game'>,
  position: { x: number; y: number; z: number },
  yaw?: number,
): void {
  const player = mp.game.GetPlayerObject();
  const heading = yaw ?? player.GetWorldYaw();
  const target = Object.assign(new mp.game.Vector4(), { ...position, w: 1 });
  const rotation = Object.assign(new mp.game.EulerAngles(), { roll: 0, pitch: 0, yaw: heading });
  mp.game.ScriptGameInstance.GetTeleportationFacility().Teleport(player, target, rotation);
}

/** Confirm a rescue only after a position read from the live player reaches the target. */
export async function unstuckAt(
  mp: Pick<MpClient, 'game'>,
  position: Vector3,
  yaw: number,
  isCurrent: () => boolean,
): Promise<Vector3 | undefined> {
  teleportTo(mp, position, yaw);
  return waitForArrival(mp.game, position, isCurrent);
}

export async function waitForArrival(
  game: MpClient['game'],
  position: Vector3,
  isCurrent: () => boolean,
  timeout = 12_000,
  trackLoading?: (progress?: number) => void,
): Promise<Vector3 | undefined> {
  const deadline = Date.now() + timeout;
  let arrivedOnce = false;
  while (isCurrent() && Date.now() < deadline) {
    await wait(200);
    if (!isCurrent()) break;
    if (trackLoading) {
      const { system, active } = nativeLoadingState(game);
      if (active) {
        arrivedOnce = false;
        trackLoading(system?.GetLoadingScreenProgress?.());
        continue;
      }
    }
    const actual = game.GetPlayer()?.GetWorldPosition();
    if (!actual || Math.hypot(actual.x - position.x, actual.y - position.y, actual.z - position.z) > 6) {
      arrivedOnce = false;
      continue;
    }
    if (arrivedOnce || !trackLoading) return { x: actual.x, y: actual.y, z: actual.z };
    arrivedOnce = true;
  }
  return undefined;
}
