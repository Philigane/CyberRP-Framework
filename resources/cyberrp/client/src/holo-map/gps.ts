import type { MpClient } from '@cybermp/client-types';
import { gamedataMappinVariant } from '@cybermp/client-types/enums';
import type { gameNewMappinID } from '@cybermp/client-types/game';

export type MappinId = number; // gameNewMappinID.value

type Pos = { x: number; y: number; z: number };

export interface MappinPort {
  register(at: Pos): MappinId;
  exists(id: MappinId): boolean; // GetMappin(id) non-null
  track(id: MappinId): void; // CyberMP TrackMappin
  untrack(): void;
  unregister(id: MappinId): void;
  trackedId(): MappinId | undefined; // GetManuallyTrackedMappinID, 0 → undefined
  position(id: MappinId): Pos | undefined;
}

export interface GpsClock {
  now(): number;
  every(ms: number, fn: () => void): () => void;
}

export type GpsDestination = Pos & { mine: boolean; state: 'pending' | 'active' };

export const GPS_POLL_MS = 16;
export const GPS_TIMEOUT_MS = 3000;
// The game may report the tracked id late after TrackMappin; refresh ignores a mismatch for this long.
export const GPS_TRACK_GRACE_MS = 1000;

export function createGps(port: MappinPort, clock: GpsClock, onChange: (d: GpsDestination | null) => void) {
  let own: { id: MappinId; at: Pos; state: 'pending' | 'active'; trackedAt?: number } | undefined;
  let stopPoll: (() => void) | undefined;
  let lastKey = 'null';

  const current = (): GpsDestination | null => {
    if (own) return { ...own.at, mine: true, state: own.state };
    const id = port.trackedId();
    const pos = id === undefined ? undefined : port.position(id);
    return pos ? { x: pos.x, y: pos.y, z: pos.z, mine: false, state: 'active' } : null;
  };

  // Native id of the destination current() reports (ours, pending or active, or the foreign tracked one).
  const destinationId = (): MappinId | undefined => {
    if (own) return own.id;
    const id = port.trackedId();
    return id !== undefined && port.position(id) ? id : undefined;
  };

  const emit = () => {
    const d = current();
    const key = JSON.stringify(d);
    if (key === lastKey) return;
    lastKey = key;
    onChange(d);
  };

  const stopPolling = () => {
    stopPoll?.();
    stopPoll = undefined;
  };

  // Drops our pin; only untracks when it is the tracked one.
  const release = () => {
    stopPolling();
    if (!own) return;
    if (own.state === 'active' && port.trackedId() === own.id) port.untrack();
    port.unregister(own.id);
    own = undefined;
  };

  return {
    set(at: Pos): void {
      release();
      const mine = { id: port.register(at), at: { x: at.x, y: at.y, z: at.z }, state: 'pending' as const };
      own = mine;
      const start = clock.now();
      emit();
      stopPoll = clock.every(GPS_POLL_MS, () => {
        if (own !== mine) return;
        if (port.exists(mine.id)) {
          stopPolling();
          port.track(mine.id);
          own = { ...mine, state: 'active', trackedAt: clock.now() };
          emit();
        } else if (clock.now() - start >= GPS_TIMEOUT_MS) {
          stopPolling();
          port.unregister(mine.id);
          own = undefined;
          emit();
        }
      });
    },
    clearMine(): boolean {
      if (!own) return false;
      release();
      emit();
      return true;
    },
    current,
    destinationId,
    refresh(): void {
      if (
        own?.state === 'active' &&
        port.trackedId() !== own.id &&
        clock.now() - (own.trackedAt ?? 0) >= GPS_TRACK_GRACE_MS
      ) {
        port.unregister(own.id);
        own = undefined;
      }
      emit();
    },
    dispose(): void {
      const had = own !== undefined;
      release();
      if (had) emit();
    },
  };
}

export function createNativeMappinPort(mp: MpClient): MappinPort & {
  /** a custom position pin of another variant (resource map points) */
  registerAs(at: Pos, variant: gamedataMappinVariant, visibleThroughWalls: boolean): MappinId;
} {
  const ids = new Map<number, gameNewMappinID>();
  const system = () => mp.game.ScriptGameInstance.GetMappinSystem();
  const registerAs = (at: Pos, variant: gamedataMappinVariant, visibleThroughWalls: boolean): MappinId => {
    const data = new mp.game.gamemappinsMappinData();
    data.mappinType = 'Mappins.CustomPositionMappinDefinition';
    data.variant = variant;
    data.active = true;
    data.visibleThroughWalls = visibleThroughWalls;
    const id = system().RegisterMappin(data, Object.assign(new mp.game.Vector4(), { x: at.x, y: at.y, z: at.z, w: 1 }));
    ids.set(id.value, id);
    return id.value;
  };
  return {
    register: at => registerAs(at, gamedataMappinVariant.CustomPositionVariant, true),
    registerAs,
    exists(id) {
      const native = ids.get(id);
      return !!native && !!system().GetMappin(native);
    },
    track(id) {
      const native = ids.get(id);
      // TrackMappin is a CyberMP extension the generated class does not declare.
      if (native) (system() as unknown as { TrackMappin(id: gameNewMappinID): void }).TrackMappin(native);
    },
    untrack() {
      system().UntrackMappin();
    },
    unregister(id) {
      const native = ids.get(id);
      if (!native) return;
      system().UnregisterMappin(native);
      ids.delete(id);
    },
    trackedId() {
      const native = system().GetManuallyTrackedMappinID();
      if (!native?.value) return undefined;
      if (!ids.has(native.value)) ids.set(native.value, native); // foreign pin: needed for position()
      return native.value;
    },
    position(id) {
      const native = ids.get(id);
      const pos = native ? system().GetMappin(native)?.GetWorldPosition() : undefined;
      return pos ? { x: pos.x, y: pos.y, z: pos.z } : undefined;
    },
  };
}
