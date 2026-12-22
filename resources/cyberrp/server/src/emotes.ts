import { getWorkspot, isEmote, type EmoteId, type EmoteState } from '../../shared/emotes';

interface EmotePeers {
  consumablesEnabled?(): boolean;
  dimension(id: number): number | undefined;
  viewers(): number[];
  publish(viewer: number, state: EmoteState): void;
}

export function createEmoteState(d: EmotePeers) {
  const active = new Map<number, { emote: EmoteId; dimension: number; loop: boolean }>();

  function publish(state: EmoteState, dimension: number) {
    for (const viewer of d.viewers()) {
      if (d.dimension(viewer) === dimension) d.publish(viewer, state);
    }
  }

  function stop(playerId: number) {
    const previous = active.get(playerId);
    if (!previous) return;
    active.delete(playerId);
    publish({ playerId, emote: null }, previous.dimension);
  }

  return {
    stop,
    set(playerId: number, emote: string | null, loop = false) {
      if (emote && getWorkspot(emote)?.consumable && d.consumablesEnabled?.() === false) return false;
      const dimension = d.dimension(playerId);
      if (dimension === undefined || (emote !== null && (!isEmote(emote) || (loop && !getWorkspot(emote))))) return false;
      if (emote === null) {
        stop(playerId);
      } else if (active.get(playerId)?.emote !== emote || active.get(playerId)?.dimension !== dimension || active.get(playerId)?.loop !== loop) {
        if (active.get(playerId)?.dimension !== dimension) stop(playerId);
        active.set(playerId, { emote, dimension, loop });
        publish({ playerId, emote, ...(loop ? { loop } : {}) }, dimension);
      }
      return true;
    },
    list(viewer: number): EmoteState[] {
      const dimension = d.dimension(viewer);
      if (dimension === undefined) return [];
      const states: EmoteState[] = [];
      for (const [playerId, entry] of active) {
        if (d.dimension(playerId) !== entry.dimension) {
          stop(playerId);
        } else if (entry.dimension === dimension) {
          states.push({ playerId, emote: entry.emote, ...(entry.loop ? { loop: true } : {}) });
        }
      }
      return states;
    },
  };
}
