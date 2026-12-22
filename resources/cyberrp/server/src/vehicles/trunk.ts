import type { InventoryAddOptions, RPPlayer } from '@cyberrp/sdk/types';
import models from '../../../shared/admin-catalog.json';
import type { CyberRPConfig } from '../config/config';
import type { Db } from '../db/db';
import type { Catalog } from '../inventory/catalog';
import { applyOps, planAdd, planRemoveEntry, weightOf, type InvEntry, type Op } from '../inventory/model';
import { entrySchema, type InvView } from '../inventory/schemas';
import type { InventoryService } from '../inventory/service';
import type { MoneyService } from '../money/service';
import { sql } from './repo';
import { trunkCapacity } from './rules';
import type { VehicleService, VehResult } from './service';
import type { VehicleWorld } from './world';

export type TrunkItem = InvEntry;
export interface TrunkView { plate: string; label: string; weight: number; capacity: number; items: TrunkItem[]; inventory: InvView }
interface Deps {
  inventory: InventoryService; vehicles: VehicleService; world: Pick<VehicleWorld, 'poseOf' | 'playerPose'>;
  catalog: Catalog; config: Pick<CyberRPConfig, 'vehicles' | 'inventory'>; db: Db; queue: MoneyService['writeQueue']; now?: () => number;
}
const no = (reason: Extract<VehResult, { ok: false }>['reason']): VehResult => ({ ok: false, reason });
const refusal = (reason: string): VehResult => no(reason === 'weight' || reason === 'stack' ? 'full' : reason === 'duplicate' ? 'duplicate' : reason === 'missing' ? 'notFound' : 'invalid');
export function createTrunks(d: Deps) {
  const contents = new Map<string, TrunkItem[]>();
  const busy = new Set<string>();
  const sessions = new Map<number, { plate: string; player: RPPlayer }>();
  const pending = new Set<Promise<void>>();
  let nextId = 1;
  const now = d.now ?? Date.now;
  const list = (plate: string): TrunkItem[] => structuredClone(contents.get(plate) ?? []);
  function capacity(plate: string) {
    const v = d.vehicles.get(plate); const model = models.vehicles.find(m => m.id === v?.model);
    return trunkCapacity(model?.category, d.config.vehicles.trunkCapacity);
  }
  function snapshot(player: RPPlayer | number) {
    try { return d.inventory.inventoryInternal.snapshot(player); } catch { return undefined; }
  }
  function allowed(player: RPPlayer, plate: string): boolean {
    const v = d.vehicles.get(plate); const position = d.world.poseOf(plate); const p = d.world.playerPose(player.id);
    return !!v && v.location === 'world' && !!position && !!p && p.dimension === position.dimension
      && Math.hypot(p.x - position.x, p.y - position.y, p.z - position.z) <= d.config.vehicles.trunkRange
      && (!v.locked || d.vehicles.access(player.character.id, plate, 'trunk', now()));
  }
  const modelName = (id: string | undefined) => id && models.vehicles.find(m => m.id === id)?.name;
  function view(player: RPPlayer, plate: string): TrunkView {
    const data = d.inventory.inventoryInternal.snapshot(player);
    const catalog: InvView['catalog'] = {};
    for (const e of [...data.entries, ...list(plate)]) { const def = d.catalog.get(e.item); catalog[e.item] = { category: def.category, labels: def.labels }; }
    return { plate, label: modelName(d.vehicles.get(plate)?.model) ?? plate, weight: weightOf(list(plate), d.catalog), capacity: capacity(plate), items: list(plate),
      inventory: { entries: data.entries, quick: data.quick, catalog, weight: weightOf(data.entries, d.catalog), max: d.config.inventory.maxWeight, ground: [], nearby: [] } };
  }
  function statements(plate: string, ops: Op[]) {
    const vehicleId = d.vehicles.get(plate)!.id;
    return ops.map(op => {
      if (op.kind === 'insert') {
        const e = op.entry;
        return sql('INSERT INTO vehicle_items (id, vehicle_id, item, quantity, quality, parts, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)',
          e.id, vehicleId, e.item, e.quantity, e.quality, JSON.stringify(e.parts), JSON.stringify(e.metadata));
      }
      if (op.kind === 'update') return sql('UPDATE vehicle_items SET quantity = ? WHERE id = ? AND vehicle_id = ?', op.quantity, op.id, vehicleId);
      if (op.kind === 'delete') return sql('DELETE FROM vehicle_items WHERE id = ? AND vehicle_id = ?', op.id, vehicleId);
      throw new Error('Unsupported trunk operation');
    });
  }
  function remap(ops: Op[]): Op[] {
    return ops.map(op => op.kind === 'insert' ? { ...op, entry: { ...op.entry, id: nextId++, worn: false, equipSlot: null } } : op);
  }
  function track(plate: string, promise: Promise<void>) {
    const done = promise.catch(() => {}).finally(() => { busy.delete(plate); pending.delete(done); }); pending.add(done);
  }
  function commit(plate: string, ops: Op[], player?: RPPlayer, inventoryOps: Op[] = []): VehResult {
    if (busy.has(plate)) return no('busy');
    const before = list(plate); const next = applyOps(before, ops); const extra = statements(plate, ops);
    busy.add(plate); contents.set(plate, next);
    const undo = () => { contents.set(plate, before); };
    if (player) {
      try {
        const result = d.inventory.inventoryInternal.mutate(player.character.id, inventoryOps, 'api:vehicles', extra, undo);
        if (!result.ok) { undo(); busy.delete(plate); return refusal(result.reason); }
      } catch (error) { undo(); busy.delete(plate); throw error; }
      track(plate, d.inventory.drain(player.character.id));
    } else { d.queue.enqueue(extra, undo); track(plate, d.queue.drain()); }
    return { ok: true };
  }
  function current(player: RPPlayer | number, plate: string) {
    const data = snapshot(player); if (!data) return undefined;
    const session = sessions.get(data.player.id);
    return session?.plate === plate && session.player === data.player && allowed(data.player, plate) ? data : undefined;
  }
  return {
    async load() {
      const rows = await d.db.query<InvEntry & { vehicle_id: number }>('SELECT id, vehicle_id, item, quantity, quality, parts, metadata FROM vehicle_items ORDER BY id');
      contents.clear();
      for (const row of rows) {
        const v = d.vehicles.byId(Number(row.vehicle_id)); if (!v) continue;
        const decode = (value: unknown) => typeof value === 'string' ? JSON.parse(value) : value;
        const entry = entrySchema.parse({ ...row, id: Number(row.id), quantity: Number(row.quantity), quality: row.quality ?? null,
          parts: decode(row.parts) ?? [], metadata: decode(row.metadata) ?? null, worn: false, equipSlot: null });
        contents.set(v.plate, [...(contents.get(v.plate) ?? []), entry]); nextId = Math.max(nextId, entry.id + 1);
      }
    },
    list, capacity, weight: (plate: string) => weightOf(list(plate), d.catalog),
    open(player: RPPlayer | number, plate: string): VehResult & { view?: TrunkView } {
      const data = snapshot(player); if (!data || !allowed(data.player, plate)) return no('denied');
      sessions.set(data.player.id, { plate, player: data.player }); return { ok: true, view: view(data.player, plate) };
    },
    close(player: RPPlayer | number): void { sessions.delete(typeof player === 'number' ? player : player.id); },
    take(player: RPPlayer | number, plate: string, itemRowId: number, n: number): VehResult {
      const data = current(player, plate); if (!data) return no('denied'); if (busy.has(plate)) return no('busy');
      const entries = list(plate); const entry = entries.find(e => e.id === itemRowId); if (!entry) return no('notFound');
      const removal = planRemoveEntry(entries, itemRowId, n); if (!removal.ok) return refusal(removal.reason);
      const addition = planAdd(data.entries, d.catalog.get(entry.item), n, { ...entry, worn: false, equipSlot: null, catalog: d.catalog }, d.config.inventory.maxWeight);
      if (!addition.ok) return refusal(addition.reason);
      return commit(plate, removal.ops, data.player, addition.ops);
    },
    put(player: RPPlayer | number, plate: string, entryId: number, n: number): VehResult {
      const data = current(player, plate); if (!data) return no('denied'); if (busy.has(plate)) return no('busy');
      const entry = data.entries.find(e => e.id === entryId); if (!entry) return no('notFound');
      const removal = planRemoveEntry(data.entries, entryId, n); if (!removal.ok) return refusal(removal.reason);
      const addition = planAdd(list(plate), d.catalog.get(entry.item), n, { ...entry, worn: false, equipSlot: null, catalog: d.catalog }, capacity(plate));
      if (!addition.ok) return refusal(addition.reason);
      return commit(plate, remap(addition.ops), data.player, removal.ops);
    },
    add(plate: string, item: string, n: number, opts: InventoryAddOptions = {}): VehResult {
      if (!d.vehicles.get(plate)) return no('notFound'); if (busy.has(plate)) return no('busy');
      const result = planAdd(list(plate), d.catalog.get(item), n, { ...opts, worn: false, catalog: d.catalog }, capacity(plate));
      return result.ok ? commit(plate, remap(result.ops)) : refusal(result.reason);
    },
    remove(plate: string, rowId: number, n: number): VehResult {
      if (!d.vehicles.get(plate)) return no('notFound'); if (busy.has(plate)) return no('busy');
      const result = planRemoveEntry(list(plate), rowId, n);
      return result.ok ? commit(plate, result.ops) : refusal(result.reason);
    },
    canCarry(plate: string, item: string, n: number): boolean {
      if (!d.vehicles.get(plate) || !item || !Number.isSafeInteger(n) || n <= 0) return false;
      return planAdd(list(plate), d.catalog.get(item), n, { worn: false, catalog: d.catalog }, capacity(plate)).ok;
    },
    async drain() { while (pending.size) await Promise.all([...pending]); },
  };
}
export type Trunks = ReturnType<typeof createTrunks>;
