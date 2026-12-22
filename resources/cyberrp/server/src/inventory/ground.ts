import { CHIP_ITEM } from '../../../shared/vehicles';
import type { InvResult, RPPlayer } from '@cyberrp/sdk/types';
import type { Db } from '../db/db';
import type { InventoryService } from './service';
import { groundItemSchema, type GroundPile } from './schemas';
export type { GroundPile } from './schemas';

type Position = { x: number; y: number; z: number };
interface Deps {
  db: Db; inventory: InventoryService; ttlMinutes: number;
  now?: () => number; onChange?: () => void;
  onCreate?(pile: GroundPile): void;
  onUpdate?(pile: GroundPile): void;
  onRemove?(pileId: number, reason: 'empty' | 'pickup' | 'expired' | 'removed' | 'failed'): void;
}
interface Row extends Position { id: number; dimension: number; items: unknown; expires_at: Date | string }
const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function createGround({ db, inventory, ttlMinutes, now = () => Date.now(), onChange = () => {},
  onCreate = () => {}, onUpdate = () => {}, onRemove = () => {} }: Deps) {
  const piles = new Map<number, GroundPile & { expiresAt: Date }>();
  const taking = new Set<number>();
  const snapshot = ({ expiresAt: _, ...pile }: GroundPile & { expiresAt: Date }): GroundPile => structuredClone(pile);
  let nextId = 1;
  return {
    async load(): Promise<void> {
      await db.execute('DELETE FROM inventory_ground WHERE expires_at <= ?', [new Date(now())]);
      const rows = await db.query<Row>('SELECT id, x, y, z, dimension, items, expires_at FROM inventory_ground');
      piles.clear();
      nextId = 1;
      for (const row of rows) {
        nextId = Math.max(nextId, row.id + 1);
        let raw = row.items;
        if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { continue; } }
        const items = groundItemSchema.array().safeParse(raw);
        if (!items.success) continue;
        piles.set(row.id, { id: row.id, x: row.x, y: row.y, z: row.z, dimension: row.dimension,
          items: items.data, expiresAt: new Date(row.expires_at instanceof Date ? row.expires_at.getTime() : row.expires_at) });
      }
    },
    drop(player: RPPlayer | number, sel: { entryId?: number; item?: string }, n: number, pos: Position, dimension: number): InvResult {
      // RP-only items (a vehicle chip) have no game item: a native bag would show them empty.
      let target = sel.item;
      if (target === undefined) { try { target = inventory.inventoryInternal.snapshot(player).entries.find(e => e.id === sel.entryId)?.item; } catch { target = undefined; } }
      if (target === CHIP_ITEM) return { ok: false, reason: 'inventory.noDrop' };
      const place = { id: nextId++, ...pos, dimension, expiresAt: new Date(now() + ttlMinutes * 60_000) };
      const result = inventory.inventoryInternal.toGround(player, sel, n, place, () => {
        if (piles.delete(place.id)) { onRemove(place.id, 'failed'); onChange(); }
      });
      if (!result.ok) return result;
      const pile = { ...place, items: structuredClone(result.items) };
      piles.set(place.id, pile);
      onCreate(snapshot(pile));
      onChange();
      return { ok: true };
    },
    near(pos: Position, r: number, dimension?: number): GroundPile[] {
      const time = now();
      return [...piles.values()].filter(pile => (dimension === undefined || pile.dimension === dimension) && pile.expiresAt.getTime() > time && distance(pile, pos) <= r)
        .sort((a, b) => distance(a, pos) - distance(b, pos))
        .map(snapshot);
    },
    pickup(player: RPPlayer | number, pileId: number): InvResult {
      const pile = piles.get(pileId);
      if (!pile || taking.has(pileId) || pile.expiresAt.getTime() <= now()) return { ok: false, reason: 'inventory.pileGone' };
      taking.add(pileId);
      try {
        const result = inventory.inventoryInternal.fromGround(player, pile);
        if (result.ok) { piles.delete(pileId); onRemove(pileId, 'pickup'); onChange(); }
        return result;
      } finally { taking.delete(pileId); }
    },
    take(player: RPPlayer | number, pileId: number, item: string, n: number): InvResult {
      const pile = piles.get(pileId);
      if (!pile || taking.has(pileId) || pile.expiresAt.getTime() <= now()) return { ok: false, reason: 'inventory.pileGone' };
      taking.add(pileId);
      try {
        const result = inventory.inventoryInternal.takeFromGround(player, pile, item, n);
        if (!result.ok) return result;
        if (result.items.length) {
          pile.items = structuredClone(result.items);
          onUpdate(snapshot(pile));
        } else {
          piles.delete(pileId);
          onRemove(pileId, 'empty');
        }
        onChange();
        return { ok: true };
      } finally { taking.delete(pileId); }
    },
    remove(pileId: number): GroundPile | undefined {
      const pile = piles.get(pileId);
      if (!pile || taking.has(pileId)) return undefined;
      piles.delete(pileId);
      inventory.inventoryInternal.removeGround(pileId);
      onRemove(pileId, 'removed');
      onChange();
      return snapshot(pile);
    },
    all(): GroundPile[] { return [...piles.values()].map(snapshot); },
    async sweep(): Promise<void> {
      const time = now();
      let removed = false;
      for (const [id, pile] of piles) if (pile.expiresAt.getTime() <= time) { piles.delete(id); onRemove(id, 'expired'); removed = true; }
      try { await db.execute('DELETE FROM inventory_ground WHERE expires_at <= ?', [new Date(time)]); }
      finally { if (removed) onChange(); }
    },
    get(pileId: number) {
      const pile = piles.get(pileId);
      return pile && structuredClone(pile);
    },
  };
}
export type Ground = ReturnType<typeof createGround>;
