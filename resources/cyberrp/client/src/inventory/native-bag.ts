import { OUTFIT } from '../../../shared/outfit';
import type { MpClient } from '@cybermp/client-types';
import type { GroundPile } from '../../../server/src/inventory/schemas';
import type { BagAdapter } from './bags';
import { toGame } from './game';

/** A server bag is matched to a pile when it stands this close (metres) to the pile's position. */
const MATCH_DISTANCE = 0.75;

/** The attached server bag a pile is bound to; `attach` tells apart two attachments of one entity. */
export interface NativeBag { entity: string; object: any; attach: number; pileId: number; records: Set<string> }

type Tracker = {
  bags: Map<string, { object: any; attach: number }>;
  /** Which pile each bag attachment is bound to, by entity. */
  owners: Map<string, { pileId: number; attach: number }>;
  onAttached: (() => void) | undefined;
  /** Never reset: every attachment gets a fresh number, even for an object that comes back. */
  seq: number;
};
type Session = typeof globalThis & { __cyberrpGroundBagHooks?: Tracker };
const session = globalThis as Session;

/**
 * Hybrid path: the server creates the bags (gameItemDropObject), the client never does. This adapter
 * follows the ones that get attached and fills the one standing at a pile's position.
 * A GiveItem into a bag never reaches the player's add hook, so no add expectation is registered.
 * Hooks cannot be uninstalled: they are installed once per JS realm and share one tracker.
 */
export function createNativeBags(mp: MpClient, log: (m: string, e?: unknown) => void,
  onAttached: () => void): BagAdapter<NativeBag> {
  const game = mp.game;
  const tracker: Tracker = session.__cyberrpGroundBagHooks ?? { bags: new Map(), owners: new Map(), onAttached: undefined, seq: 0 };
  tracker.onAttached = onAttached;
  if (!session.__cyberrpGroundBagHooks) {
    session.__cyberrpGroundBagHooks = tracker;
    const hook = (method: string, body: (self: any) => void, after: boolean) => {
      try {
        const observe = (after ? game.observeAfter : game.observeBefore) as unknown as (
          name: string, method: string, callback: (self: any) => void) => void;
        observe.call(game, 'gameItemDropObject', method, (self: any) => {
          try { body(self); } catch (e) { log('CyberRP: ground bag hook ' + method + ' failed', e); }
        });
      } catch (e) { log('CyberRP: ground bag hook ' + method + ' not installed', e); }
    };
    hook('OnGameAttached', self => {
      const key = String(self.GetEntityID().hash);
      tracker.bags.set(key, { object: self, attach: ++tracker.seq });
      let where = '?';
      try { const p = self.GetWorldPosition(); where = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`; } catch { /* position unreadable */ }
      try { log(`CyberRP: [bags] drop object attached ${key} at ${where}`); } catch { /* diagnostics only */ }
      tracker.onAttached?.();
    }, true);
    // No OnDetach hook: `self` is already invalid there. Stale bags are dropped by `positionOf` when they no longer resolve.
  }
  const transactions = () => game.ScriptGameInstance.GetTransactionSystem();
  const idOf = (record: string) => game.gameItemID.FromTDBID(record);
  /** Position of an attached bag; one that no longer resolves is forgotten. */
  const positionOf = (key: string, object: any) => {
    try { return object.GetWorldPosition() as { x: number; y: number; z: number }; }
    catch { tracker.bags.delete(key); return undefined; }
  };
  const alive = (bag: NativeBag) => {
    const now = tracker.bags.get(bag.entity);
    return !!now && now.object === bag.object && now.attach === bag.attach && positionOf(bag.entity, bag.object) !== undefined;
  };
  const wanted = (pile: GroundPile) => {
    const stacks = new Map<string, number>();
    for (const g of pile.items) {
      if (g.item === OUTFIT) continue; // RP-only shortcut, picked up from the inventory screen.
      stacks.set(toGame(g.item), (stacks.get(toGame(g.item)) ?? 0) + g.quantity);
    }
    return stacks;
  };
  /** Brings the bag's real content (not a local memory of it) to `target`: gives the missing, removes the excess. */
  const fill = (bag: NativeBag, target: Map<string, number>) => {
    for (const record of target.keys()) bag.records.add(record);
    for (const record of bag.records) {
      const id = idOf(record);
      const diff = (target.get(record) ?? 0) - Number(transactions().GetItemQuantity(bag.object, id));
      if (diff > 0) transactions().GiveItem(bag.object, id, diff);
      else if (diff < 0) transactions().RemoveItem(bag.object, id, -diff);
    }
  };
  return {
    show(pile) {
      let best: { key: string; entry: { object: any; attach: number }; distance: number } | undefined;
      for (const [key, entry] of [...tracker.bags]) {
        const owner = tracker.owners.get(key);
        if (owner && owner.attach === entry.attach && owner.pileId !== pile.id) continue;
        const p = positionOf(key, entry.object);
        if (!p) continue;
        const distance = Math.hypot(p.x - pile.x, p.y - pile.y, p.z - pile.z);
        if (distance <= MATCH_DISTANCE && (!best || distance < best.distance)) best = { key, entry, distance };
      }
      if (!best) return undefined;
      const bag: NativeBag = { entity: best.key, object: best.entry.object, attach: best.entry.attach, pileId: pile.id, records: new Set() };
      fill(bag, wanted(pile));
      tracker.owners.set(best.key, { pileId: pile.id, attach: bag.attach });
      return bag;
    },
    update(bag, pile) {
      if (!alive(bag)) return undefined;
      fill(bag, wanted(pile));
      return bag;
    },
    hide(bag) {
      const owner = tracker.owners.get(bag.entity);
      if (owner && owner.pileId === bag.pileId) tracker.owners.delete(bag.entity);
      // The server destroys the object; only empty it when it is still attached.
      if (alive(bag)) fill(bag, new Map());
    },
    describe(pile) {
      let nearest: number | undefined;
      for (const [key, entry] of [...tracker.bags]) {
        const p = positionOf(key, entry.object);
        if (!p) continue;
        const distance = Math.hypot(p.x - pile.x, p.y - pile.y, p.z - pile.z);
        if (nearest === undefined || distance < nearest) nearest = distance;
      }
      return `tracked=${tracker.bags.size} nearest=${nearest === undefined ? 'none' : nearest.toFixed(2)}`;
    },
    entityOf: bag => bag.entity,
    alive,
  };
}
