import { gameWorkspotSlidingBehaviour } from '@cybermp/client-types/enums';
import type { Place } from '../../shared/interactions';
import type { MpClient } from '@cybermp/client-types';
import type { gameObject } from '@cybermp/client-types/game';
import { remoteWorkspotPath, type WorkspotEmote } from '../../shared/emotes';
import { CAMERA_SKIN } from './entry-scene';

export const componentName = 'arcadeMinigamePlayerWorkspot';
type Playback = { consuming?: boolean; cleanup?: (() => void) | undefined; object: number; actor: gameObject; key: string; requested: boolean; exiting?: boolean; monitor?: ReturnType<typeof setInterval> };
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createWorkspotPlayback(mp: MpClient, log: (message: string, error?: unknown) => void,
  onPlay?: (id: number, actor: gameObject, entry: WorkspotEmote) => (() => void) | undefined,
  onConsume?: (id: number, started: boolean) => void) {
  const active = new Map<number, Playback>();
  const system = () => mp.game.ScriptGameInstance.GetWorkspotSystem();

  function stop(playerId: number, finished = false) {
    const dance = active.get(playerId);
    if (!dance) return;
    active.delete(playerId);
    dance.cleanup?.();
    if (dance.consuming) onConsume?.(playerId, false);
    if (dance.monitor !== undefined) clearInterval(dance.monitor);
    if (dance.requested && !finished) {
      // StopInDevice alone takes V out at once (60 ms in game); a fast exit signal first would play the long exit animation.
      try {
        system().StopInDevice(dance.actor);
      } catch (error) {
        log('CyberRP: could not stop the emote workspot', error);
      }
    }
    try {
      mp.local.despawnObject(dance.object);
    } catch (error) {
      log('CyberRP: could not remove the emote support', error);
    }
  }

  async function start(playerId: number, actor: gameObject, entry: WorkspotEmote, loop: boolean, replacing = false, at?: Place): Promise<boolean> {
    if (active.has(playerId) || (!replacing && system().IsActorInWorkspot(actor))) return false;
    const position = at ?? actor.GetWorldPosition();
    const object = mp.local.spawnObject(mp.game.redResourceReferenceScriptToken.GetHash(CAMERA_SKIN),
      0, position.x, position.y, position.z, 0, 0, at?.yaw ?? actor.GetWorldYaw(), false);
    if (!object) {
      log('CyberRP: emote support spawn refused');
      return false;
    }
    const dance: Playback = { object, actor, requested: false, key: entry.workspot + ':' + loop };
    active.set(playerId, dance);
    let playing = false;
    try {
      const id = Object.assign(new mp.game.entEntityID(), { hash: object });
      const deadline = Date.now() + 1300;
      let device = mp.game.ScriptGameInstance.FindEntityByID(id);
      while (!device && active.get(playerId) === dance && Date.now() < deadline) {
        await wait(50);
        device = mp.game.ScriptGameInstance.FindEntityByID(id);
      }
      if (active.get(playerId) !== dance) return false;
      if (!device || typeof device.ReassembleWithComponents !== 'function') {
        log('CyberRP: emote support cannot be assembled');
        return false;
      }
      // A remote player is an NPC puppet: it needs the copy that carries the NPC skeletons.
      assembleWorkspot(mp, device as gameObject, actor.IsPlayer?.() === false ? remoteWorkspotPath(entry.workspot) : entry.workspot);
      await wait(150);
      const releaseDeadline = Date.now() + 500;
      while (replacing && active.get(playerId) === dance && system().IsActorInWorkspot(actor) && Date.now() < releaseDeadline) {
        await wait(50);
      }
      if (active.get(playerId) !== dance) return false;
      if (system().IsActorInWorkspot(actor)) return false;
      const play = () => at
        ? system().PlayInDeviceSimple(device as gameObject, actor, false, componentName, '', '', 1, gameWorkspotSlidingBehaviour.PlayAtResourcePosition)
        : system().PlayInDeviceSimple(device as gameObject, actor, true, componentName);
      dance.requested = true;
      play();
      const confirmation = Date.now() + 950;
      while (active.get(playerId) === dance && Date.now() < confirmation) {
        if (system().IsActorInWorkspot(actor)) {
          dance.cleanup = onPlay?.(playerId, actor, entry);
          playing = true;
          if (entry.consumable) { dance.consuming = true; onConsume?.(playerId, true); }
          if (dance.exiting) return true;
          log('CyberRP: emote workspot started for player ' + playerId + ' loop=' + loop + ' path=' + entry.workspot);
          const endsAt = Date.now() + entry.seconds * 1000;
          let waitingUntil = 0;
          dance.monitor = setInterval(() => {
            try {
              if (actor.IsDead?.() || mp.game.GetMountedVehicle?.(actor) || (!at && !loop && Date.now() >= endsAt)) {
                stop(playerId);
              } else if (system().IsActorInWorkspot(actor)) {
                waitingUntil = 0;
              } else if (at) {
                stop(playerId, true);
              } else if (!loop || (waitingUntil && Date.now() >= waitingUntil)) {
                stop(playerId);
              } else if (!waitingUntil) {
                waitingUntil = Date.now() + 950;
                dance.cleanup?.();
                play();
                dance.cleanup = onPlay?.(playerId, actor, entry);
              }
            } catch (error) {
              log('CyberRP: emote workspot stopped', error);
              stop(playerId);
            }
          }, 250);
          return true;
        }
        await wait(50);
      }
      if (active.get(playerId) === dance) log('CyberRP: emote workspot refused for player ' + playerId + ' path=' + entry.workspot);
      return false;
    } finally {
      if (!playing && active.get(playerId) === dance) stop(playerId);
    }
  }

  function exit(playerId: number, tag?: string) {
    const dance = active.get(playerId);
    if (!dance || dance.exiting) return;
    dance.exiting = true;
    // Assembly has not asked the game to enter yet: cancel it without starting a pose.
    if (!dance.requested) { stop(playerId); return; }
    if (dance.monitor !== undefined) clearInterval(dance.monitor);
    const deadline = Date.now() + 6000;
    try { if (!tag) system().SendForwardSignal(dance.actor); }
    catch (error) { log('CyberRP: place exit failed', error); stop(playerId); return; }
    dance.monitor = setInterval(() => {
      try {
        if (dance.actor.IsDead?.() || mp.game.GetMountedVehicle?.(dance.actor)) stop(playerId);
        else if (!system().IsActorInWorkspot(dance.actor)) stop(playerId, true);
        else if (Date.now() >= deadline) stop(playerId);
      } catch (error) { log('CyberRP: place exit monitor failed', error); stop(playerId); }
    }, 50);
  }

  function jump(playerId: number, tag: string, instant = false) {
    const dance = active.get(playerId);
    if (dance?.requested) system().SendJumpToTagCommandEnt(dance.actor, tag, instant);
  }

  function clear() {
    for (const playerId of active.keys()) stop(playerId);
  }

  return {
    start, stop, exit, jump, clear,
    isPlaying: (playerId: number) => active.has(playerId),
    matches: (playerId: number, entry: WorkspotEmote, loop: boolean) =>
      active.get(playerId)?.key === entry.workspot + ':' + loop,
  };
}

export function assembleWorkspot(mp: MpClient, device: gameObject, path: string) {
  const component = Object.assign(new mp.game.WorkspotResourceComponent(), {
    name: componentName,
    workspotResource: BigInt(mp.game.hashes.toResref(path)),
  });
  device.AddComponent(component);
  device.ReassembleWithComponents([component]);
}
