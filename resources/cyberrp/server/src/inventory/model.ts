import { OUTFIT, outfitData } from '../outfit/model';
import type { JsonValue } from '@cyberrp/sdk/types';
import type { Catalog, ItemDef } from './catalog';

export interface InvEntry {
  id: number;
  item: string;
  quantity: number;
  quality: string | null;
  parts: { slot: string; item: string }[];
  worn: boolean;
  equipSlot: string | null;
  metadata: Record<string, JsonValue> | null;
}
export type Op =
  | { kind: 'insert'; entry: InvEntry }
  | { kind: 'update'; id: number; quantity: number }
  | { kind: 'delete'; id: number }
  | { kind: 'move'; id: number; toCharacterId: number }
  | ({ kind: 'patch'; id: number } & Partial<Pick<InvEntry, 'worn' | 'equipSlot' | 'metadata'>>);
export type AddOptions = Partial<Pick<InvEntry, 'quality' | 'parts' | 'worn' | 'equipSlot' | 'metadata'>> & { catalog: Catalog };
type Success = { ok: true; ops: Op[] };
type RemoveResult = Success | { ok: false; reason: 'missing' };
const validQuantity = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 0xffffffff;
const plain = (entry: InvEntry) => entry.quality === null && entry.parts.length === 0 &&
  entry.metadata === null && !entry.worn && entry.equipSlot === null;

export function weightOf(entries: readonly InvEntry[], catalog: Catalog): number {
  return entries.reduce((weight, entry) => weight + catalog.get(entry.item).weight * entry.quantity, 0);
}

/** Temporary ids are local to these entries; callers combining plans must remap collisions. */
export function planAdd(
  entries: readonly InvEntry[], def: ItemDef, n: number, opts: AddOptions, maxWeight: number,
): Success | { ok: false; reason: 'weight' | 'stack' | 'invalid' | 'duplicate' } {
  if (def.id === OUTFIT) {
    const metadata = outfitData(opts.metadata);
    if (!metadata || opts.worn || opts.equipSlot) return { ok: false, reason: 'invalid' };
    opts = { ...opts, metadata };
  }
  if (!validQuantity(n) || !Number.isFinite(def.weight) || def.weight < 0 ||
      !validQuantity(def.maxStack) || Number.isNaN(maxWeight) || maxWeight < 0) {
    return { ok: false, reason: 'invalid' };
  }
  const uniqueBy = def.uniqueBy;
  if (uniqueBy && (n > 1 || entries.some(e => e.item === def.id
    && e.metadata?.[uniqueBy] === opts.metadata?.[uniqueBy]))) return { ok: false, reason: 'duplicate' };
  const entry: InvEntry = {
    id: 0, item: def.id, quantity: 1, quality: opts.quality ?? null,
    parts: structuredClone(opts.parts ?? []), worn: opts.worn ?? false,
    equipSlot: opts.equipSlot ?? null, metadata: structuredClone(opts.metadata ?? null),
  };
  const stackable = def.stackable && plain(entry);
  const stacks = stackable ? entries.filter(e => e.item === def.id && plain(e)) : [];
  const quantity = stacks.reduce((sum, e) => sum + e.quantity, n);
  if (stackable && quantity > def.maxStack) return { ok: false, reason: 'stack' };
  if (weightOf(entries, opts.catalog) + def.weight * n > maxWeight) return { ok: false, reason: 'weight' };
  let tempId = entries.reduce((lowest, e) => Math.min(lowest, e.id), 0) - 1;
  if (!Number.isSafeInteger(tempId - (stackable ? 0 : n - 1))) return { ok: false, reason: 'invalid' };
  const ops: Op[] = [];
  if (stackable) {
    if (stacks.length) {
      ops.push({ kind: 'update', id: stacks[0].id, quantity });
      for (const duplicate of stacks.slice(1)) ops.push({ kind: 'delete', id: duplicate.id });
    } else ops.push({ kind: 'insert', entry: { ...entry, id: tempId, quantity } });
  } else {
    for (let i = 0; i < n; i++) ops.push({ kind: 'insert', entry: { ...structuredClone(entry), id: tempId-- } });
  }
  return { ok: true, ops };
}

export function planRemove(entries: readonly InvEntry[], item: string, n: number): RemoveResult {
  const candidates = entries.filter(e => e.item === item).sort((a, b) =>
    Number(a.worn || a.equipSlot !== null) - Number(b.worn || b.equipSlot !== null));
  if (!validQuantity(n) || candidates.reduce((sum, e) => sum + e.quantity, 0) < n) {
    return { ok: false, reason: 'missing' };
  }
  const ops: Op[] = [];
  let remaining = n;
  for (const entry of candidates) {
    if (remaining === 0) break;
    const removed = Math.min(entry.quantity, remaining);
    ops.push(removed === entry.quantity ? { kind: 'delete', id: entry.id } :
      { kind: 'update', id: entry.id, quantity: entry.quantity - removed });
    remaining -= removed;
  }
  return { ok: true, ops };
}

export function planRemoveEntry(entries: readonly InvEntry[], id: number, n?: number): RemoveResult {
  const entry = entries.find(e => e.id === id);
  return entry ? planRemove([entry], entry.item, n ?? entry.quantity) : { ok: false, reason: 'missing' };
}

export function applyOps(entries: readonly InvEntry[], ops: readonly Op[]): InvEntry[] {
  let result = entries.map(entry => structuredClone(entry));
  for (const op of ops) {
    if (op.kind === 'insert') result.push(structuredClone(op.entry));
    else if (op.kind === 'delete' || op.kind === 'move') result = result.filter(entry => entry.id !== op.id);
    else result = result.map(entry => {
      if (entry.id !== op.id) return entry;
      if (op.kind === 'update') return { ...entry, quantity: op.quantity };
      return { ...entry,
        ...(op.worn !== undefined ? { worn: op.worn } : {}),
        ...(op.equipSlot !== undefined ? { equipSlot: op.equipSlot } : {}),
        ...(op.metadata !== undefined ? { metadata: structuredClone(op.metadata) } : {}),
      };
    });
  }
  return result;
}
