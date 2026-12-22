import type { GroundPile } from '../inventory/schemas';

/** The inventory.bags contract caps the list. */
const MAX_PILES = 256;
type Position = { x: number; y: number; z: number };

/** Sends each player the piles around it, only when that set or a pile's content changed. */
export function createBagFeed(d: {
  piles(): GroundPile[];
  players(): number[];
  position(id: number): Position | undefined;
  dimension(id: number): number | undefined;
  radius: number;
  send(id: number, piles: GroundPile[]): void;
  log?(message: string): void;
}) {
  const last = new Map<number, string>();
  const lastIds = new Map<number, string>();
  const skipped = new Set<number>();
  const say = (m: string): void => { try { d.log?.(m); } catch { /* diagnostics only */ } };
  const around = (id: number, all: GroundPile[]): GroundPile[] | undefined => {
    const pos = d.position(id);
    const dimension = d.dimension(id);
    if (!pos || dimension === undefined) {
      if (!skipped.has(id)) { skipped.add(id); say(`CyberRP: [bags] player ${id} skipped: no position`); }
      return undefined;
    }
    skipped.delete(id);
    const dist = (p: GroundPile) => Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z);
    return all.filter(p => p.dimension === dimension && dist(p) <= d.radius)
      .sort((a, b) => dist(a) - dist(b)).slice(0, MAX_PILES)
      .sort((a, b) => a.id - b.id);
  };
  const push = (id: number, all: GroundPile[], force: boolean): void => {
    const piles = around(id, all);
    if (!piles) return;
    const signature = JSON.stringify(piles);
    if (!force && signature === (last.get(id) ?? '[]')) return;
    last.set(id, signature);
    const ids = piles.map(p => p.id).join(',');
    if (ids !== (lastIds.get(id) ?? '')) {
      lastIds.set(id, ids);
      say(`CyberRP: [bags] player ${id} gets ${piles.length} pile(s): ${ids}`);
    }
    d.send(id, piles);
  };
  const sync = (): void => {
    const all = d.piles();
    const present = d.players();
    for (const id of [...last.keys()]) if (!present.includes(id)) { last.delete(id); lastIds.delete(id); skipped.delete(id); }
    for (const id of present) push(id, all, false);
  };
  return {
    tick: sync,
    dirty: sync,
    arrived(id: number): void { push(id, d.piles(), true); },
    forget(id: number): void { last.delete(id); lastIds.delete(id); skipped.delete(id); },
  };
}
