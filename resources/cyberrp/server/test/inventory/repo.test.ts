import { describe, expect, it } from 'vitest';
import { applyOpsTx, loadInventory } from '../../src/inventory/repo';
import { coreMigrations } from '../../src/db/migrations';
import { runMigrations } from '../../src/db/migrator';
import { entry, fakeDb } from './fake-db';

describe('inventory repository', () => {
  it('loads JSON strings and objects with empty quick slots', async () => {
    for (const encoded of [false, true]) {
      const { db, state, calls } = fakeDb();
      const parts = [{ slot: 'scope', item: 'Items.Scope' }];
      const metadata = { source: 'test', nested: [1, null] };
      state.rows = [{ id: 7, item: 'Items.Preset_Test', quantity: 1, quality: 'Rare',
        parts: encoded ? JSON.stringify(parts) : parts, metadata: encoded ? JSON.stringify(metadata) : metadata,
        worn: 1, equip_slot: null }];
      expect(await loadInventory(db, 42)).toEqual({ entries: [{ ...entry(7), item: 'Items.Preset_Test', quantity: 1,
        quality: 'Rare', parts, metadata, worn: true }], quick: { heal: null, throw: null } });
      expect(calls[0].params).toEqual([42]);
      expect(calls[0].sql).toContain("container = 'main'");
    }
  });
  it('handles malformed optional JSON defensively', async () => {
    const { db, state } = fakeDb();
    state.rows = [{ id: 7, item: 'cash', quantity: 5, quality: null, parts: '{broken', metadata: [], worn: 0, equip_slot: null }];
    state.quick = [{ slots: '[1,{}]', active: 99 }];
    expect(await loadInventory(db, 1)).toEqual({ entries: [entry(7)], quick: { heal: null, throw: null } });
  });
  it('reads quick slot 0 as the heal slot and 1 as the throwable; a wrong type, the old slots and the active one are ignored', async () => {
    const { db, state } = fakeDb();
    state.quick = [{ slots: '["Items.FirstAidWhiffV0","Items.GrenadeFragRegular","Items.Food_Test","Items.FirstAidWhiffV1"]', active: 3 }];
    expect((await loadInventory(db, 1)).quick).toEqual({ heal: 'Items.FirstAidWhiffV0', throw: 'Items.GrenadeFragRegular' });
    state.quick = [{ slots: '["Items.Food_Test","Items.FirstAidWhiffV0"]', active: 1 }];
    expect((await loadInventory(db, 1)).quick).toEqual({ heal: null, throw: null });
    state.quick = [{ slots: ['Items.BonesMcCoy70V0', null], active: 0 }];
    expect((await loadInventory(db, 1)).quick).toEqual({ heal: 'Items.BonesMcCoy70V0', throw: null });
  });
  it('serializes JSON and scopes all mutations to the character and main container', async () => {
    const { db, calls } = fakeDb();
    const item = { ...entry(), parts: [{ slot: 'scope', item: 'Items.Scope' }], metadata: { tag: true } };
    expect(await applyOpsTx(db, 42, [
      { kind: 'insert', entry: item }, { kind: 'update', id: -1, quantity: 9 },
      { kind: 'patch', id: -1, worn: false, equipSlot: null, metadata: null }, { kind: 'delete', id: -1 },
    ])).toEqual(new Map([[-1, 100]]));
    expect(calls[0].params).toEqual([42, 'cash', 5, null, JSON.stringify(item.parts), 0, null, JSON.stringify(item.metadata)]);
    for (const call of calls.slice(1)) {
      expect(call.sql).toContain("character_id = ? AND container = 'main'");
      expect(call.params.slice(-2)).toEqual([100, 42]);
    }
    expect(calls[2].params).toEqual([0, null, 'null', 100, 42]);
  });
  it('rejects unresolved temporary ids', async () => {
    await expect(applyOpsTx(fakeDb().db, 1, [{ kind: 'delete', id: -9 }])).rejects.toThrow(/temporary/i);
  });
  it('migration 6 creates three tables through the existing migrator', async () => {
    const { db, calls } = fakeDb();
    const migration = coreMigrations.find(m => m.version === 6);
    expect(migration).toBeDefined();
    if (!migration) return;
    await runMigrations(db, 'cyberrp', [migration]);
    const statements = calls.filter(c => /^CREATE TABLE IF NOT EXISTS (character_items|inventory_ground|character_quickslots)/.test(c.sql));
    expect(statements).toHaveLength(3);
    expect(migration.sql).toContain('character_id INT UNSIGNED');
    expect(migration.sql).toContain('ON DELETE CASCADE');
  });
});
