import { interactions, type InteractionState, type Place, type Vec3 } from '../../shared/interactions';
export type { InteractionState } from '../../shared/interactions';

const MAX_PLACE_DISTANCE = 2;
export function createInteractionState(d: {
  placesEnabled?(): boolean;
  dimension(id: number): number | undefined;
  position(id: number): Vec3 | undefined;
  viewers(): number[];
  publish(viewer: number, state: InteractionState): void;
  smokeStop?(id: number): void;
  log?(message: string): void;
}) {
  const active = new Map<number, { dimension: number; place: Place | null; smoking?: boolean }>();
  function snapshot(playerId: number): InteractionState {
    const entry = active.get(playerId);
    return { playerId, place: entry?.place ? { ...entry.place } : null, ...(entry?.smoking ? { smoking: true } : {}) };
  }
  function publish(playerId: number, dimension: number) {
    for (const viewer of d.viewers()) if (d.dimension(viewer) === dimension) d.publish(viewer, snapshot(playerId));
  }
  function stop(playerId: number) {
    const previous = active.get(playerId);
    if (!previous) return;
    active.delete(playerId); publish(playerId, previous.dimension);
  }
  function current(playerId: number) {
    const entry = active.get(playerId);
    if (entry && d.dimension(playerId) !== entry.dimension) { stop(playerId); return undefined; }
    return entry;
  }
  return {
    stop,
    set(playerId: number, place: Place | null): boolean {
      const previous = current(playerId);
      if (place === null) { stop(playerId); return true; }
      if (d.placesEnabled?.() === false) return false;
      const dimension = d.dimension(playerId), position = d.position(playerId);
      if (dimension === undefined || !position || !Object.hasOwn(interactions.places, place.kind) ||
        ![place.x, place.y, place.z, place.yaw, position.x, position.y, position.z].every(Number.isFinite) ||
        Math.hypot(place.x - position.x, place.y - position.y, place.z - position.z) > MAX_PLACE_DISTANCE) {
        d.log?.('CyberRP: place ' + place.kind + ' refused for player ' + playerId + ' (dimension=' + dimension +
          ' position=' + (position ? [position.x, position.y, position.z].map(v => v.toFixed(2)).join(',') : 'none') +
          ' place=' + [place.x, place.y, place.z].map(v => v.toFixed(2)).join(',') + ')');
        return false;
      }
      if (previous?.place && previous.place.kind === place.kind && previous.place.x === place.x &&
        previous.place.y === place.y && previous.place.z === place.z && previous.place.yaw === place.yaw) return true;
      active.set(playerId, { dimension, place: { ...place } }); publish(playerId, dimension); return true;
    },
    smoke(playerId: number, on: boolean): boolean {
      const existing = active.has(playerId);
      const entry = current(playerId);
      if (!entry) {
        const dimension = d.dimension(playerId);
        if (existing || !on || dimension === undefined) return false;
        active.set(playerId, { dimension, place: null, smoking: true });
        publish(playerId, dimension);
        return true;
      }
      if (!entry.place && !on) { stop(playerId); return true; }
      if (on && (entry.place?.kind === 'rail' || entry.place?.kind === 'wall')) return false;
      if (!!entry.smoking !== on) {
        if (on) entry.smoking = true; else delete entry.smoking;
        publish(playerId, entry.dimension);
      }
      return true;
    },
    /** The player threw the cigarette and stays where they are (seated smoking). */
    smokeStop(playerId: number): boolean { d.smokeStop?.(playerId); return true; },
    isSmoking(playerId: number) { return !!current(playerId)?.smoking; },
    isLeaning(playerId: number) {
      const kind = current(playerId)?.place?.kind;
      return kind === 'rail' || kind === 'wall';
    },
    isSeated(playerId: number): boolean {
      const kind = current(playerId)?.place?.kind;
      return kind === 'bench' || kind === 'couch';
    },
    list(viewer: number): InteractionState[] {
      for (const playerId of active.keys()) current(playerId);
      const dimension = d.dimension(viewer);
      if (dimension === undefined) return [];
      return [...active].filter(([, entry]) => entry.dimension === dimension).map(([id]) => snapshot(id));
    },
  };
}
