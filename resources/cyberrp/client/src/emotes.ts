import type { MpClient } from '@cybermp/client-types';
import type { gameObject } from '@cybermp/client-types/game';
import { getWorkspot, loopWorkspotPath, type EmoteId, type EmoteState } from '../../shared/emotes';
import { createWorkspotPlayback } from './workspots';

type Props = { hold(record: string, slot: string): void; drop(): void };
export function createEmotePlayer(mp: MpClient, log: (message: string, error?: unknown) => void, beforeLocalPlay: () => boolean | void = () => {},
  propsFor?: (id: number, actor: gameObject) => Props,
  meals: { enabled?(): boolean; interaction?(started: boolean): void } = {}) {
  const workspots = createWorkspotPlayback(mp, log, (id, actor, entry) => {
    const item = entry.consumable;
    if (!item || !propsFor) return;
    const props = propsFor(id, actor);
    let held = false;
    const attach = setTimeout(() => {
      try { props.hold(item.prop, item.slot); held = true; }
      catch (error) { log('CyberRP: emote prop unavailable', error); }
    }, item.propDelayMs);
    const jump = item.jump;
    const bite = jump && setTimeout(() => {
      try { workspots.jump(id, jump.tag, true); }
      catch (error) { log('CyberRP: emote bite failed', error); }
    }, jump.atMs);
    return () => {
      clearTimeout(attach);
      clearTimeout(bite);
      try { if (held) props.drop(); }
      catch (error) { log('CyberRP: emote prop cleanup failed', error); }
    };
  }, (id, started) => {
    if (id === localId()) meals.interaction?.(started);
  });
  const localId = () => mp.network.getLocalPlayerId();

  function stop(id: number) {
    workspots.stop(id);
  }

  function play(id: number, emote: EmoteId, actor: gameObject, loop = false, replacingIdle = false): boolean | Promise<boolean> {
    const catalogued = getWorkspot(emote);
    if (!catalogued || (catalogued.consumable && meals.enabled?.() === false)) return false;
    // A looping copy loops inside the game (no idle between two cycles); it only ends when stopped.
    const native = loop && catalogued.loops;
    const workspot = native ? { ...catalogued, workspot: loopWorkspotPath(emote), seconds: Infinity } : catalogued;
    loop = loop && !native;
    if (workspots.matches(id, workspot, loop)) return true;
    const replacingWorkspot = workspots.isPlaying(id);
    stop(id);
    return workspots.start(id, actor, workspot, loop, replacingWorkspot || replacingIdle);
  }

  function update({ playerId, emote, loop }: EmoteState) {
    if (playerId === localId()) return;
    if (!emote) {
      stop(playerId);
      return;
    }
    if (!getWorkspot(emote)) return;

    try {
      const hash = mp.network.getPlayerGameId(playerId);
      if (!hash || hash === -1) return;
      const id = Object.assign(new mp.game.entEntityID(), { hash });
      const actor = mp.game.ScriptGameInstance.FindEntityByID(id) as gameObject | undefined;
      if (actor) void Promise.resolve(play(playerId, emote, actor, loop))
        .catch((error) => log('CyberRP: remote ' + emote + ' animation failed', error));
    } catch (error) {
      log('CyberRP: remote ' + emote + ' animation failed', error);
    }
  }

  function clear() {
    workspots.clear();
  }

  mp.events.on('remotePlayerStreamOut', (id) => stop(id));
  mp.events.on('resourceStop', clear);

  return {
    clear,
    update,
    isPlaying: (id = localId()) => workspots.isPlaying(id),
    select(emote: EmoteId | null, loop = false) {
      const id = localId();
      try {
        if (!emote) {
          stop(id);
          return true;
        }
        const player = mp.game.GetPlayerObject();
        if (!player || player.IsDead() || mp.game.GetMountedVehicle(player)) return false;
        const replacingIdle = beforeLocalPlay() === true;
        const result = play(id, emote, player, loop, replacingIdle);
        return typeof result === 'boolean' ? result : result.catch((error) => {
          log('CyberRP: local ' + emote + ' animation failed', error);
          return false;
        });
      } catch (error) {
        log('CyberRP: local ' + emote + ' animation failed', error);
        return false;
      }
    },
  };
}
