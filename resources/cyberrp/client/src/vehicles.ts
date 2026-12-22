/** Owned vehicles on this client: native lock, destruction reports, lock and trunk keys. */
export interface VehicleStateItem { netId: number; plate: string; locked: boolean; access: boolean }
export interface VehiclesState { keys: { lock: string; trunk: string }; items: VehicleStateItem[] }

/** What the game offers, kept small so the logic is testable without the game. */
export interface VehicleGame {
  /** The game entity of a streamed network vehicle, or undefined. */
  entity(netId: number): VehicleEntity | undefined;
}
export interface VehicleEntity {
  /** Native quest lock: the « Locked » prompt, never the « Break in » crack. */
  lock(): void;
  unlock(): void;
  destroyed(): boolean;
  /** The native trunk or hood (doors 4 and 5) is open: the player used the game's « Open ». */
  trunkOpen?(): boolean;
  /** Closes the native trunk and hood. */
  closeTrunk?(): void;
}

interface Deps {
  game: VehicleGame;
  /** A character is loaded and no screen has the focus. */
  free(): boolean;
  toggleLock(): Promise<{ ok: true; plate: string; locked: boolean } | { ok: false; reason: string }>;
  trunkAt(): Promise<string | null>;
  openTrunk(plate: string): void;
  reportDestroyed(netId: number): Promise<unknown>;
  notify(key: 'locked' | 'unlocked' | 'none'): void;
  setTimer(fn: () => void, ms: number): void;
  log(message: string, error?: unknown): void;
}

export const REAPPLY_MS = 500;

export function createVehicleLocks(d: Deps) {
  let keys = { lock: 'IK_L', trunk: 'IK_K' };
  const items = new Map<number, VehicleStateItem>();
  const reported = new Set<number>();
  const openTrunks = new Set<number>();
  let asking = false;
  const unseen = new Set<number>();

  function apply(item: VehicleStateItem): void {
    try {
      const entity = d.game.entity(item.netId);
      if (!entity) {
        if (!unseen.has(item.netId)) { unseen.add(item.netId); d.log(`CyberRP: [vehicles] ${item.plate} (net ${item.netId}) not in the game world here`); }
        return;
      }
      if (unseen.delete(item.netId)) d.log(`CyberRP: [vehicles] ${item.plate} (net ${item.netId}) now in the game world`);
      // Locked means locked for everyone, chip holders included: they unlock with the key.
      if (item.locked) entity.lock();
      else entity.unlock();
    } catch (error) { d.log('CyberRP: [vehicles] lock state failed for ' + item.plate, error); }
  }

  async function ask<T>(run: () => Promise<T>): Promise<T | undefined> {
    if (asking || !d.free()) return undefined;
    asking = true;
    try { return await run(); } catch (error) { d.log('CyberRP: [vehicles] key action failed', error); return undefined; }
    finally { asking = false; }
  }

  return {
    keys: () => keys,
    state(state: VehiclesState): void {
      keys = state.keys;
      const previous = new Map(items);
      items.clear();
      for (const item of state.items) {
        items.set(item.netId, item);
        const old = previous.get(item.netId);
        if (!old || old.locked !== item.locked || old.access !== item.access) apply(item);
      }
      for (const netId of reported) if (!items.has(netId)) reported.delete(netId);
    },
    streamIn(netId: number): void {
      if (!items.has(netId)) return;
      d.setTimer(() => { const item = items.get(netId); if (item) apply(item); }, REAPPLY_MS);
    },
    /** Called every few seconds: the first client to see a wreck tells the server. */
    pollDestroyed(): void {
      for (const item of items.values()) {
        if (reported.has(item.netId)) continue;
        let destroyed = false;
        try { destroyed = d.game.entity(item.netId)?.destroyed() === true; } catch { destroyed = false; }
        if (!destroyed) continue;
        reported.add(item.netId);
        void d.reportDestroyed(item.netId).catch(error => d.log('CyberRP: [vehicles] destruction report failed', error));
      }
    },
    /** Called often: a native trunk or hood that just opened shows our trunk screen (the server checks the reach). */
    pollTrunks(): void {
      for (const item of items.values()) {
        let open = false;
        try { open = d.game.entity(item.netId)?.trunkOpen?.() === true; } catch { open = false; }
        if (!open) { openTrunks.delete(item.netId); continue; }
        if (openTrunks.has(item.netId)) continue;
        openTrunks.add(item.netId);
        d.log('CyberRP: [vehicles] native trunk opened on ' + item.plate);
        void this.key(keys.trunk);
      }
    },
    async key(name: string): Promise<void> {
      if (name === keys.lock) {
        const reply = await ask(d.toggleLock);
        d.log('CyberRP: [vehicles] lock key: ' + JSON.stringify(reply ?? 'busy'));
        if (reply) d.notify(reply.ok ? (reply.locked ? 'locked' : 'unlocked') : 'none');
      } else if (name === keys.trunk) {
        const plate = await ask(d.trunkAt);
        d.log('CyberRP: [vehicles] trunk key: ' + (plate ?? 'no vehicle in range'));
        if (plate) d.openTrunk(plate);
      }
    },
    /** Our trunk screen closed: close the native trunk and hood of that vehicle too. */
    closeNative(plate: string): void {
      for (const item of items.values()) {
        if (item.plate !== plate) continue;
        try { d.game.entity(item.netId)?.closeTrunk?.(); } catch (error) { d.log('CyberRP: [vehicles] trunk close failed for ' + plate, error); }
      }
    },
    reset(): void { items.clear(); reported.clear(); openTrunks.clear(); },
  };
}
export type VehicleLocks = ReturnType<typeof createVehicleLocks>;
