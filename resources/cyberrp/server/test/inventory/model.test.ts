import { describe, expect, it } from 'vitest';
import json from '../../../shared/inventory-catalog.json';
import { createCatalog } from '../../src/inventory/catalog';
import { applyOps, planAdd, planRemove, planRemoveEntry, weightOf, type InvEntry } from '../../src/inventory/model';

const catalog = createCatalog(json, { defaultItemWeight: 0.5, moneyWeightPerUnit: 0.0001 });
const opts = { catalog };
const row = (changes: Partial<InvEntry> = {}): InvEntry => ({
  id: 1, item: 'Items.FoodTest', quantity: 2, quality: null, parts: [], worn: false,
  equipSlot: null, metadata: null, ...changes,
});
describe('inventory model', () => {
  it('stackable add merges into one row', () => {
    const entries = [row()];
    const result = planAdd(entries, catalog.get(entries[0].item), 3, opts, 60);
    expect(result).toEqual({ ok: true, ops: [{ kind: 'update', id: 1, quantity: 5 }] });
    if (result.ok) expect(applyOps(entries, result.ops)).toEqual([row({ quantity: 5 })]);
    expect(entries).toEqual([row()]);
  });
  it('unique add makes one row per copy', () => {
    const result = planAdd([], catalog.get('Items.Preset_Lexington_Default'), 2, opts, 60);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const entries = applyOps([], result.ops);
    expect(entries.map(e => e.quantity)).toEqual([1, 1]);
    expect(new Set(entries.map(e => e.id)).size).toBe(2);
    expect(entries.every(e => e.id < 0)).toBe(true);
  });
  it('add over maxWeight is refused with weight', () => {
    expect(planAdd([row()], catalog.get('Items.Preset_Test'), 1, opts, 3)).toEqual({ ok: false, reason: 'weight' });
  });
  it('worn items count in weight', () => {
    expect(weightOf([row({ item: 'Items.Q000_Nomad_Vest', quantity: 1, worn: true })], catalog)).toBe(1);
  });
  it('remove more than owned is missing and changes nothing', () => {
    const entries = [row()];
    expect(planRemove(entries, entries[0].item, 3)).toEqual({ ok: false, reason: 'missing' });
    expect(entries).toEqual([row()]);
  });
  it('remove prefers rows not worn or equipped', () => {
    const entries = [row({ id: 1, worn: true }), row({ id: 2, equipSlot: 'WeaponRight' }), row({ id: 3 })];
    expect(planRemove(entries, entries[0].item, 1)).toEqual({ ok: true, ops: [{ kind: 'update', id: 3, quantity: 1 }] });
  });
  it('cash 1e9 cap gives stack', () => {
    expect(planAdd([row({ item: 'cash', quantity: 1e9 })], catalog.get('cash'), 1, opts, Infinity)).toEqual({ ok: false, reason: 'stack' });
  });
  it('quality, parts, metadata, worn and equipped copies never merge', () => {
    for (const extra of [{ quality: 'Rare' }, { parts: [{ slot: 'scope', item: 'scope' }] }, { metadata: {} }, { worn: true }, { equipSlot: 'WeaponRight' }]) {
      const result = planAdd([row()], catalog.get('Items.FoodTest'), 2, { ...opts, ...extra }, 60);
      expect(result.ok).toBe(true);
      if (result.ok) expect(applyOps([], result.ops).map(e => e.quantity)).toEqual([1, 1]);
    }
  });
  it('rejects invalid add quantities and removes a whole entry by default', () => {
    for (const n of [0, -1, 1.5, NaN, Infinity]) expect(planAdd([], catalog.get('cash'), n, opts, 60)).toEqual({ ok: false, reason: 'invalid' });
    expect(planRemoveEntry([row()], 1)).toEqual({ ok: true, ops: [{ kind: 'delete', id: 1 }] });
    expect(planRemoveEntry([row()], 1, 3)).toEqual({ ok: false, reason: 'missing' });
  });
  it('allocates below existing temporary ids and deep copies patches', () => {
    const result = planAdd([row({ id: -5 })], catalog.get('Items.Preset_Test'), 1, opts, 60);
    if (!result.ok) throw new Error(result.reason);
    expect(applyOps([], result.ops)[0].id).toBe(-6);
    const metadata = { nested: ['original'] };
    const entries = [row()];
    const next = applyOps(entries, [{ kind: 'patch', id: 1, worn: true, equipSlot: null, metadata }]);
    metadata.nested[0] = 'changed';
    expect(next[0].metadata).toEqual({ nested: ['original'] });
    expect(entries[0].worn).toBe(false);
  });
});

describe('unique inventory metadata', () => {
  const plate = 'NC-0001-AA';
  it('defines the built-in chip with localized labels and uniqueness by plate', () => {
    expect(catalog.get('vehicle_chip')).toMatchObject({ category: 'misc', weight: 0.05, stackable: false,
      maxStack: 1, uniqueBy: 'plate', labels: { fr: 'Puce · {plate}', en: 'Chip · {plate}' } });
  });
  it('refuses another chip of the same plate regardless of serial or lock, but allows another plate', () => {
    const entries = [row({ item: 'vehicle_chip', quantity: 1, metadata: { plate, serial: 'old', lock: 1 } })];
    const before = structuredClone(entries);
    expect(planAdd(entries, catalog.get('vehicle_chip'), 1, { catalog, metadata: { plate, serial: 'new', lock: 2 } }, 60))
      .toEqual({ ok: false, reason: 'duplicate' });
    expect(planAdd(entries, catalog.get('vehicle_chip'), 1, { catalog, metadata: { plate: 'NC-0002-AA' } }, 60).ok).toBe(true);
    expect(entries).toEqual(before);
  });
  it('refuses duplicates within a single addition', () => {
    expect(planAdd([], catalog.get('vehicle_chip'), 2, { catalog, metadata: { plate } }, 60))
      .toEqual({ ok: false, reason: 'duplicate' });
  });
  it('preserves uniqueBy on SDK definitions and scopes uniqueness to the item', () => {
    catalog.define({ id: 'test:key', category: 'misc', weight: 0, stackable: false, maxStack: 1, uniqueBy: 'door' }, 'test');
    const def = catalog.get('test:key');
    const entries = [row({ item: def.id, metadata: { door: 7 } })];
    expect(planAdd(entries, def, 1, { catalog, metadata: { door: 7 } }, 60)).toEqual({ ok: false, reason: 'duplicate' });
    expect(planAdd(entries, catalog.get('vehicle_chip'), 1, { catalog, metadata: { plate } }, 60).ok).toBe(true);
  });
});
