import { z } from 'zod';
import type { Db } from '../db/db';
import type { InvEntry, Op } from './model';
import { normalizeQuick, type Quick } from './quick';

const partsSchema = z.array(z.object({ slot: z.string(), item: z.string() }));
const metadataSchema = z.record(z.string(), z.json());
const slotsSchema = z.array(z.string().nullable());
function decode(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value) as unknown; } catch { return undefined; }
}
interface ItemRow {
  id: number; item: string; quantity: number; quality: string | null;
  parts: unknown; worn: number | boolean; equip_slot: string | null; metadata: unknown;
}

/** Call queue.drain(characterId) before loading a reconnecting character. */
export async function loadInventory(db: Db, characterId: number): Promise<{
  entries: InvEntry[]; quick: Quick;
}> {
  const rows = await db.query<ItemRow>(
    "SELECT id, item, quantity, quality, parts, worn, equip_slot, metadata FROM character_items WHERE character_id = ? AND container = 'main' ORDER BY id",
    [characterId],
  );
  const quickRows = await db.query<{ slots: unknown }>(
    'SELECT slots FROM character_quickslots WHERE character_id = ?', [characterId],
  );
  // Slot 0 is the heal slot, slot 1 the throwable; the old active slot and slots 2-3 are not read.
  const parsedSlots = slotsSchema.safeParse(decode(quickRows[0]?.slots));
  return {
    entries: rows.map(row => {
      const parts = partsSchema.safeParse(decode(row.parts));
      const metadata = metadataSchema.safeParse(decode(row.metadata));
      return {
        id: row.id, item: row.item, quantity: row.quantity, quality: row.quality ?? null,
        parts: parts.success ? parts.data : [], worn: row.worn === true || row.worn === 1,
        equipSlot: row.equip_slot ?? null, metadata: metadata.success ? metadata.data : null,
      };
    }),
    quick: normalizeQuick(parsedSlots.success ? parsedSlots.data : undefined),
  };
}

/** The caller owns the transaction; temporary references resolve within this call. */
export async function applyOpsTx(tx: Db, characterId: number, ops: readonly Op[]): Promise<Map<number, number>> {
  const ids = new Map<number, number>();
  const where = " WHERE id = ? AND character_id = ? AND container = 'main'";
  for (const op of ops) {
    if (op.kind === 'insert') {
      const e = op.entry;
      if (!Number.isSafeInteger(e.id) || e.id >= 0 || ids.has(e.id)) throw new Error('Invalid or duplicate temporary inventory id');
      const result = await tx.execute(
        "INSERT INTO character_items (character_id, container, item, quantity, quality, parts, worn, equip_slot, metadata) VALUES (?, 'main', ?, ?, ?, ?, ?, ?, ?)",
        [characterId, e.item, e.quantity, e.quality, JSON.stringify(e.parts), e.worn ? 1 : 0, e.equipSlot, JSON.stringify(e.metadata)],
      );
      if (!Number.isSafeInteger(result.insertId) || result.insertId <= 0) throw new Error('Invalid inventory insertId');
      ids.set(e.id, result.insertId);
      continue;
    }
    const id = ids.get(op.id) ?? op.id;
    if (id < 0) throw new Error('Unresolved temporary inventory id');
    if (op.kind === 'move') await tx.execute('UPDATE character_items SET character_id = ?, worn = 0, equip_slot = NULL' + where, [op.toCharacterId, id, characterId]);
    else if (op.kind === 'delete') await tx.execute('DELETE FROM character_items' + where, [id, characterId]);
    else if (op.kind === 'update') await tx.execute('UPDATE character_items SET quantity = ?' + where, [op.quantity, id, characterId]);
    else {
      const sets: string[] = [];
      const params: unknown[] = [];
      if (op.worn !== undefined) { sets.push('worn = ?'); params.push(op.worn ? 1 : 0); }
      if (op.equipSlot !== undefined) { sets.push('equip_slot = ?'); params.push(op.equipSlot); }
      if (op.metadata !== undefined) { sets.push('metadata = ?'); params.push(JSON.stringify(op.metadata)); }
      if (sets.length) await tx.execute('UPDATE character_items SET ' + sets.join(', ') + where, [...params, id, characterId]);
    }
  }
  return ids;
}
