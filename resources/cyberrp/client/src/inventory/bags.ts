import type { GroundPile } from '../../../server/src/inventory/schemas';

/** Game side of a ground bag; `Handle` is whatever the adapter needs to find its bag again. */
export interface BagAdapter<Handle> {
  /** undefined = the bag is not there (yet) or filling failed. */
  show(pile: GroundPile): Handle | undefined;
  /** May destroy and respawn the bag; undefined = it could not be updated. */
  update(handle: Handle, pile: GroundPile): Handle | undefined;
  hide(handle: Handle): void;
  /** The entity id the drop-object hooks report for this handle. */
  entityOf(handle: Handle): string;
  /** False once the bag the handle is bound to detached (or attached again); the pile is then pending. */
  alive?(handle: Handle): boolean;
  /** Why a pile finds no bag, for the "not shown yet" log. */
  describe?(pile: GroundPile): string;
}

type Log = (message: string, error?: unknown) => void;
const signature = (pile: GroundPile) => JSON.stringify(pile.items);

/** Keeps the nearby piles the server announced and fills the bag of each through the adapter. */
export function createBags<Handle>(adapter: BagAdapter<Handle>, log: Log) {
  /** `shown` is the signature the bag was last filled with. */
  const piles = new Map<number, { pile: GroundPile; handle?: Handle; shown?: string; warned?: boolean }>();
  const attempt = <T>(what: string, run: () => T): T | undefined => {
    try { return run(); } catch (e) { log('CyberRP: ground bag ' + what + ' failed', e); return undefined; }
  };
  const describe = (pile: GroundPile) => {
    if (!adapter.describe) return '';
    try { return ' (' + adapter.describe(pile) + ')'; } catch { return ''; }
  };
  function show(id: number, quiet: boolean) {
    const entry = piles.get(id)!;
    const handle = attempt('show ' + id, () => adapter.show(entry.pile));
    if (handle === undefined) {
      if (!quiet && !entry.warned) log('CyberRP: ground bag ' + id + ' not shown yet' + describe(entry.pile));
      entry.warned = true;
      return;
    }
    entry.handle = handle;
    entry.shown = signature(entry.pile);
    entry.warned = false;
  }
  function refresh(id: number) {
    const entry = piles.get(id)!;
    if (entry.handle === undefined) return show(id, false);
    const handle = attempt('update ' + id, () => adapter.update(entry.handle!, entry.pile));
    if (handle === undefined) {
      log('CyberRP: ground bag ' + id + ' could not be updated');
      entry.handle = undefined; entry.shown = undefined;
      return;
    }
    entry.handle = handle;
    entry.shown = signature(entry.pile);
  }
  function hideEntry(entry: { handle?: Handle }) {
    const handle = entry.handle;
    if (handle !== undefined) attempt('hide', () => adapter.hide(handle));
  }
  /** Piles whose bag went away go back to pending. */
  function revalidate() {
    if (!adapter.alive) return;
    for (const entry of piles.values()) {
      const handle = entry.handle;
      if (handle !== undefined && !attempt('alive', () => adapter.alive!(handle))) { entry.handle = undefined; entry.shown = undefined; }
    }
  }
  return {
    receive(received: GroundPile[]) {
      revalidate();
      const ids = new Set(received.map(p => p.id));
      for (const [id, entry] of piles) if (!ids.has(id)) { hideEntry(entry); piles.delete(id); }
      for (const pile of received) {
        const entry = piles.get(pile.id);
        if (!entry) { piles.set(pile.id, { pile }); show(pile.id, false); continue; }
        entry.pile = pile;
        if (entry.handle === undefined || entry.shown !== signature(pile)) refresh(pile.id);
      }
    },
    pileOf(entity: string): GroundPile | undefined {
      for (const entry of piles.values()) {
        const handle = entry.handle;
        if (handle !== undefined && attempt('entity', () => adapter.entityOf(handle)) === entity) return entry.pile;
      }
      return undefined;
    },
    /** Server refusal: rebuild that bag from the last pile received. */
    rebuild(pileId: number) { if (piles.has(pileId)) refresh(pileId); },
    clear() {
      for (const entry of piles.values()) hideEntry(entry);
      piles.clear();
    },
    /** A bag got attached: show again the piles still waiting for theirs. */
    retry() { revalidate(); for (const [id, entry] of piles) if (entry.handle === undefined) show(id, true); },
  };
}
export type Bags = ReturnType<typeof createBags>;
