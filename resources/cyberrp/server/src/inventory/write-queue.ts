import type { Db } from '../db/db';
import type { GroundItem } from './schemas';
import type { Op } from './model';
import { storedQuick, type Quick } from './quick';
import { applyOpsTx } from './repo';

/** Raw statement run in the write's transaction after its ops (bank deltas paired with cash moves). */
export type ExtraSql = { sql: string; params: unknown[] };
export type Write = {
  extra?: ExtraSql[];
  ground?: { insert?: { id: number; x: number; y: number; z: number; dimension: number; items: GroundItem[]; expiresAt: Date }; update?: { id: number; items: GroundItem[] }; delete?: number };
} & (
  | { characterId: number; ops: Op[]; quick?: Quick }
  | { characterId?: never; ops: []; quick?: never }
);
interface QueueOptions {
  db: Db;
  /** Maximum attempts, including the first (zero still attempts once). */
  retries: number;
  onFatal(characterId: number, err: unknown): void;
}

export function createWriteQueue({ db, retries, onFatal }: QueueOptions) {
  if (!Number.isSafeInteger(retries) || retries < 0) throw new Error('Invalid inventory write retries');
  const tails = new Map<number, Promise<void>>();
  // A receiver can pick up before another character’s queued drop has committed.
  const groundTails = new Map<number, Promise<void>>();
  const failures = new Map<number, unknown>();
  // Retained for operations queued before the caller replaces temporary ids.
  const resolved = new Map<number, Map<number, number>>();

  function fatal(characterIds: number[], error: unknown): never {
    for (const id of characterIds) {
      if (failures.has(id)) continue;
      failures.set(id, error);
      try { onFatal(id, error); } catch { /* Keep the original persistence failure. */ }
    }
    throw error;
  }

  function enqueue(writes: Write[]): Promise<Map<number, number>> {
    const batch = structuredClone(writes);
    // A flat result Map requires batch-wide uniqueness, even across characters.
    const inserts = new Set<number>();
    for (const write of batch) for (const op of write.ops) {
      if (op.kind !== 'insert') continue;
      if (inserts.has(op.entry.id)) return Promise.reject(new Error('Temporary insert ids must be distinct across a batch'));
      inserts.add(op.entry.id);
    }
    const characterIds = [...new Set(batch.flatMap(w => [w.characterId,
      ...w.ops.flatMap(op => op.kind === 'move' ? [op.toCharacterId] : []),
    ]).filter((id): id is number => id !== undefined))];
    const groundIds = [...new Set(batch.flatMap(w => [w.ground?.insert?.id, w.ground?.update?.id, w.ground?.delete]
      .filter((id): id is number => id !== undefined)))];
    const predecessors = [...characterIds.map(id => tails.get(id) ?? Promise.resolve()),
      ...groundIds.map(id => groundTails.get(id) ?? Promise.resolve())];
    const pending = (async () => {
      try {
        await Promise.all(predecessors);
        for (const id of characterIds) if (failures.has(id)) throw failures.get(id);
      } catch (error) { return fatal(characterIds, error); }
      for (let attempt = 0; attempt < Math.max(1, retries); attempt++) {
        try {
          const result = await db.transaction(async tx => {
            const mappings = new Map<number, Map<number, number>>();
            const created = new Map<number, number>();
            for (const write of batch) {
              if (write.characterId !== undefined) {
                if (write.quick) await tx.execute(
                  'INSERT INTO character_quickslots (character_id, slots, active) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE slots = VALUES(slots), active = 0',
                  [write.characterId, JSON.stringify(storedQuick(write.quick))],
                );
                const ids = mappings.get(write.characterId) ?? new Map(resolved.get(write.characterId));
                mappings.set(write.characterId, ids);
                // One op at a time also resolves references between writes in this batch.
                for (const op of write.ops) {
                  if (op.kind === 'insert') ids.delete(op.entry.id);
                  const translated: Op = op.kind === 'insert' ? op : { ...op, id: ids.get(op.id) ?? op.id };
                  const inserted = await applyOpsTx(tx, write.characterId, [translated]);
                  for (const [temp, real] of inserted) { ids.set(temp, real); created.set(temp, real); }
                  if (translated.kind === 'move') {
                    const target = mappings.get(translated.toCharacterId) ?? new Map(resolved.get(translated.toCharacterId));
                    mappings.set(translated.toCharacterId, target);
                    for (const [temp, real] of ids) if (real === translated.id) {
                      target.set(temp, real);
                      ids.delete(temp);
                    }
                  }
                  if (translated.kind === 'delete') {
                    for (const [temp, real] of ids) if (real === translated.id) ids.delete(temp);
                  }
                }
              }
              for (const stmt of write.extra ?? []) await tx.execute(stmt.sql, stmt.params);
              if (write.ground?.insert) {
                const pile = write.ground.insert;
                await tx.execute('INSERT INTO inventory_ground (id, x, y, z, dimension, items, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                  [pile.id, pile.x, pile.y, pile.z, pile.dimension, JSON.stringify(pile.items), pile.expiresAt]);
              }
              if (write.ground?.update) await tx.execute(
                'UPDATE inventory_ground SET items = ? WHERE id = ?',
                [JSON.stringify(write.ground.update.items), write.ground.update.id]);
              if (write.ground?.delete !== undefined) await tx.execute(
                'DELETE FROM inventory_ground WHERE id = ?', [write.ground.delete]);
            }
            return { mappings, created };
          });
          // Publish mappings only after commit; retries start from committed state.
          for (const [id, ids] of result.mappings) resolved.set(id, ids);
          return result.created;
        } catch (error) {
          if (attempt + 1 >= Math.max(1, retries)) return fatal(characterIds, error);
          await new Promise<void>(resolve => setTimeout(resolve, [100, 500, 2000][Math.min(attempt, 2)]));
        }
      }
      throw new Error('Unreachable inventory retry state');
    })();
    const tail = pending.then(() => undefined);
    for (const id of characterIds) tails.set(id, tail);
    for (const id of groundIds) groundTails.set(id, tail);
    // Attach a rejection handler even when the caller handles only enqueue's promise.
    const cleanup = () => {
      for (const id of characterIds) if (tails.get(id) === tail) tails.delete(id);
      for (const id of groundIds) if (groundTails.get(id) === tail) groundTails.delete(id);
    };
    void tail.then(cleanup, cleanup);
    return pending;
  }

  async function drain(characterId: number): Promise<void> {
    // Include writes appended while waiting, not just the first observed tail.
    while (tails.has(characterId)) await tails.get(characterId);
    if (failures.has(characterId)) throw failures.get(characterId);
  }
  function forget(characterId: number, onClear: () => void) {
    const clear = () => { failures.delete(characterId); resolved.delete(characterId); onClear(); };
    const previous = tails.get(characterId);
    if (!previous) { clear(); return; }
    // Keep pending writes ordered before a fresh load, even if disconnect precedes failure.
    const recovery = previous.catch(() => {}).then(clear);
    tails.set(characterId, recovery);
    void recovery.then(() => { if (tails.get(characterId) === recovery) tails.delete(characterId); });
  }
  return {
    enqueue, drain, forget,
    resolveEntryId: (characterId: number, id: number) => resolved.get(characterId)?.get(id) ?? id,
  };
}
