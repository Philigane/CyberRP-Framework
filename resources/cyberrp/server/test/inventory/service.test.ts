import { describe, expect, it, vi } from 'vitest';
import { CyberRPStaleHandle } from '@cyberrp/sdk/errors';
import type { CyberRPEvents } from '@cyberrp/sdk/types';
import { CharacterSaver } from '../../src/core/character-saver';
import { Emitter } from '../../src/core/emitter';
import { ExtensionRegistry } from '../../src/core/extension-registry';
import { PlayerRegistry } from '../../src/core/player-registry';
import { I18n } from '../../src/i18n/i18n';
import { en } from '../../src/i18n/locales/en';
import { fr } from '../../src/i18n/locales/fr';
import { createCatalog } from '../../src/inventory/catalog';
import { createInventoryService } from '../../src/inventory/service';
import { makeCharacter, makeConfig } from '../session/harness';
import { setup as inventoryHarness } from './harness';
import { deferred, fakeDb } from './fake-db';

async function setup() {
  const fake = fakeDb();
  const kick = vi.fn();
  const players = new PlayerRegistry({ getMpPosition: () => ({ x: 0, y: 0, z: 0 }),
    teleport: () => {}, kick, save: async () => {}, });
  const emitter = new Emitter<CyberRPEvents>();
  const config = makeConfig().inventory;
  const catalog = createCatalog({ rules: [], items: {} }, config);
  const i18n = new I18n('en');
  i18n.register('', { fr, en }, 'cyberrp');
  const service = createInventoryService({ db: fake.db, players, emitter, catalog, config, i18n, log: vi.fn() });
  const extensions = new ExtensionRegistry({ db: fake.db, players: () => players.states() });
  await extensions.register(service.extension, 'cyberrp');
  async function player(id: number) {
    return players.add({ mpPlayerId: id, accountId: id, character: makeCharacter(id),
      locale: 'en', valid: true, ext: await extensions.loadAll(id) });
  }
  const a = await player(1);
  const b = await player(2);
  const api = service.forOwner('res');
  return { ...fake, players, emitter, service, api, a, b, player, catalog, kick, extensions };
}

describe('inventory service', () => {
  it('add emits item:added then changed with source api:res', async () => {
    const h = await setup();
    const events: string[] = [];
    h.emitter.on('inventory:item:added', e => {
      expect(e).toMatchObject({ player: h.a, item: 'cash', delta: 5, total: 5, source: 'api:res' });
      expect(h.api.of(h.a).count('cash')).toBe(5);
      events.push('added');
    });
    h.emitter.on('inventory:changed', e => { expect(e.source).toBe('api:res'); events.push('changed'); });
    expect(h.api.of(h.a).add('cash', 5)).toEqual({ ok: true });
    expect(events).toEqual(['added', 'changed']);
    await h.service.drain(1);
    expect(h.api.of(h.a).list()[0]?.id).toBeGreaterThan(0);
  });

  it('batch with one failing op applies nothing', async () => {
    const h = await setup();
    const changed = vi.fn();
    h.emitter.on('inventory:changed', changed);
    expect(h.api.batch(() => {
      h.api.of(h.a).add('cash', 10);
      h.api.of(h.b).add('cash', 4);
      h.api.of(h.a).remove('cash', 11);
    })).toEqual({ ok: false, reason: 'missing' });
    expect(h.api.of(h.a).list()).toEqual([]);
    expect(h.api.of(h.b).list()).toEqual([]);
    expect(changed).not.toHaveBeenCalled();
    expect(h.state.transactions).toBe(0);
  });

  it('transfer moves a unique entry keeping its id', async () => {
    const h = await setup();
    h.api.of(h.a).add('Items.Preset_Test', 1, { quality: 'Rare', parts: [{ slot: 'Scope', item: 'Items.Scope' }] });
    await h.service.drain(1);
    const entry = h.api.of(h.a).list()[0]!;
    const transactions = h.state.transactions;
    expect(h.api.transfer(h.a, h.b, entry.id, 1)).toEqual({ ok: true });
    expect(h.api.of(h.a).list()).toEqual([]);
    expect(h.api.of(h.b).list()).toEqual([entry]);
    await h.service.drain(2);
    expect(h.state.transactions).toBe(transactions + 1);
    expect(h.calls.find(c => c.sql.startsWith('UPDATE character_items SET character_id'))?.params)
      .toEqual([2, entry.id, 1]);
    expect(h.calls.filter(c => c.sql.startsWith('INSERT INTO character_items'))).toHaveLength(1);
  });

  it('transfer to a stale player leaves the giver untouched', async () => {
    const h = await setup();
    h.api.of(h.a).add('cash', 10);
    await h.service.drain(1);
    h.players.remove(h.b.id);
    const replacement = await h.player(h.b.id);
    expect(() => h.api.transfer(h.a, h.b, 'cash', 5)).toThrow(CyberRPStaleHandle);
    expect(h.api.of(h.a).count('cash')).toBe(10);
    expect(h.api.of(replacement).count('cash')).toBe(0);
    expect(h.state.transactions).toBe(1);
  });

  it('of(stale player) throws CyberRPStaleHandle', async () => {
    const h = await setup();
    const retained = h.api.of(h.a);
    h.players.remove(h.a.id);
    await h.player(h.a.id);
    expect(() => h.api.of(h.a)).toThrow(CyberRPStaleHandle);
    expect(() => retained.add('cash', 1)).toThrow(CyberRPStaleHandle);
    expect(() => retained.list()).toThrow(CyberRPStaleHandle);
  });

  it('commits multiple characters in one transaction and keeps caught failures atomic', async () => {
    const h = await setup();
    expect(h.api.batch(() => {
      h.api.of(h.a).add('cash', 10);
      h.api.of(h.b).add('cash', 5);
    })).toEqual({ ok: true });
    await h.service.drain(1);
    expect(h.state.transactions).toBe(1);
    expect(h.api.of(h.a).list()[0]?.id).not.toBe(h.api.of(h.b).list()[0]?.id);
    expect(h.api.batch(() => {
      h.api.of(h.a).add('cash', 1);
      try { h.api.of(h.b).remove('cash', 99); } catch { /* Caller cannot undo the failed batch. */ }
    })).toEqual({ ok: false, reason: 'missing' });
    expect(h.api.of(h.a).count('cash')).toBe(10);
  });

  it('resolves pending ids across transfers and subsequent receiver mutations', async () => {
    const h = await setup();
    const gate = deferred();
    h.state.beforeExecute = () => gate.promise;
    h.api.of(h.a).add('Items.Test', 1);
    const id = h.api.of(h.a).list()[0]!.id;
    h.api.transfer(h.a, h.b, id, 1);
    h.api.of(h.b).removeEntry(id);
    gate.resolve();
    await h.service.drain(2);
    expect(h.api.of(h.a).list()).toEqual([]);
    expect(h.api.of(h.b).list()).toEqual([]);
    expect(h.calls.find(c => c.sql.startsWith('UPDATE character_items SET character_id'))?.params).toEqual([2, 100, 1]);
    expect(h.calls.find(c => c.sql.startsWith('DELETE FROM character_items'))?.params).toEqual([100, 2]);
  });

  it('drains before loading and kicks on fatal writes with the localized reason', async () => {
    const h = await setup();
    const gate = deferred();
    h.state.beforeExecute = () => gate.promise;
    h.api.of(h.a).add('cash', 1);
    let loaded = false;
    const load = h.service.extension.load(1, h.db).then(() => { loaded = true; });
    await Promise.resolve();
    expect(loaded).toBe(false);
    gate.resolve();
    await load;
    h.state.beforeExecute = async () => { throw new Error('offline'); };
    h.api.of(h.b).add('cash', 1);
    await expect(h.service.drain(2)).rejects.toThrow('offline');
    expect(h.kick).toHaveBeenCalledWith(2, en['inventory.saveFailed']);
    expect(h.api.of(h.b).add('cash', 1)).toEqual({ ok: false, reason: 'saveFailed' });
  });

  it('waits for inventory writes before completing a character save', async () => {
    const h = await setup();
    const gate = deferred();
    h.state.beforeExecute = () => gate.promise;
    const persist = vi.fn(async () => {});
    const saver = new CharacterSaver({ db: h.db, players: h.players, emitter: h.emitter,
      extensions: h.extensions, drainInventory: h.service.drain, saveCharacterState: persist });
    h.api.of(h.a).add('cash', 2);
    const saving = saver.save(h.a.id);
    await Promise.resolve();
    await Promise.resolve();
    expect(persist).not.toHaveBeenCalled();
    gate.resolve();
    await saving;
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('rejects an overweight transfer without changing either inventory', async () => {
    const h = await setup();
    h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: 40, stackable: false, maxStack: 1 });
    h.api.of(h.a).add('res:heavy', 1);
    h.api.of(h.b).add('res:heavy', 1);
    await h.service.drain(1);
    await h.service.drain(2);
    const before = [h.api.of(h.a).list(), h.api.of(h.b).list()];
    expect(h.api.transfer(h.a, h.b, 'res:heavy', 1)).toEqual({ ok: false, reason: 'weight' });
    expect([h.api.of(h.a).list(), h.api.of(h.b).list()]).toEqual(before);
    expect(h.state.transactions).toBe(2);
  });

  it('releases owned definitions and usages and returns detached snapshots', async () => {
    const h = await setup();
    h.api.defineItem({ id: 'res:food', category: 'consumable', weight: 2, stackable: true, maxStack: 10 });
    const handler = vi.fn();
    h.api.registerUsable('res:food', handler);
    h.api.of(h.a).add('res:food', 1, { metadata: { nested: { value: 1 } } });
    await h.service.drain(1);
    const entry = h.api.of(h.a).list()[0]!;
    h.service.releaseOwner('res');
    expect(h.catalog.get('res:food').weight).toBe(0.5);
    expect(h.service.inventoryInternal.use(h.a, entry.id, 'ui')).toEqual({ ok: false, reason: 'unusable' });
    expect(handler).not.toHaveBeenCalled();
    const nested = entry.metadata?.nested;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) nested.value = 2;
    expect(h.api.of(h.a).list()[0]?.metadata).toEqual({ nested: { value: 1 } });
  });
});

it('seed writes worn rows in the given transaction', async () => {
  const h = await setup();
  expect(h.players.byCharacterId(99)).toBeUndefined();
  await h.db.transaction(async tx => {
    const execute = vi.spyOn(tx, 'execute');
    expect(await h.api.seed(99, 'Items.Cap', 1, { worn: true, quality: 'Rare', parts: [], metadata: { starter: true } }, tx)).toEqual({ ok: true });
    expect(execute).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO character_items'),
      [99, 'Items.Cap', 1, 'Rare', '[]', 1, null, '{"starter":true}']);
  });
  expect(h.state.transactions).toBe(1);
  expect(h.calls.filter(c => c.sql.startsWith('INSERT INTO character_items'))[0]?.transaction).toBe(1);
});

it('seed refuses an item over the weight limit', async () => {
  const h = await setup();
  h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: 1000, stackable: false, maxStack: 1 });
  expect(await h.api.seed(99, 'res:heavy', 1, undefined, h.db)).toEqual({ ok: false, reason: 'weight' });
  expect(h.calls.some(c => c.sql.startsWith('INSERT INTO character_items'))).toBe(false);
});

it('seed counts rows already present in its transaction toward the weight limit', async () => {
  const h = await setup();
  h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: 40, stackable: false, maxStack: 1 });
  await h.db.transaction(async tx => {
    expect(await h.api.seed(99, 'res:heavy', 1, undefined, tx)).toEqual({ ok: true });
    h.state.rows.push({ id: 100, item: 'res:heavy', quantity: 1, worn: 0 });
    expect(await h.api.seed(99, 'res:heavy', 1, undefined, tx)).toEqual({ ok: false, reason: 'weight' });
  });
  expect(h.calls.filter(c => c.sql.startsWith('INSERT INTO character_items'))).toHaveLength(1);
});

it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('seed refuses invalid quantity %s', async n => {
  const h = await setup();
  expect(await h.api.seed(99, 'Items.Cap', n, undefined, h.db)).toEqual({ ok: false, reason: 'invalid' });
  expect(h.calls.some(c => c.sql.startsWith('INSERT INTO character_items'))).toBe(false);
});

it('seed refuses non-stackable quantities over maxStack', async () => {
  const h = await setup();
  h.api.defineItem({ id: 'res:cap', category: 'misc', weight: 1, stackable: false, maxStack: 1 });
  expect(await h.api.seed(99, 'res:cap', 2, undefined, h.db)).toEqual({ ok: false, reason: 'stack' });
});


it('a character whose save failed loads again from the database after it drops', async () => {
  const h = await inventoryHarness();
  h.state.beforeExecute = async () => { throw new Error('offline'); };
  expect(h.api.of(1).add('cash', 99)).toEqual({ ok: true });
  await expect(h.service.drain(1)).rejects.toThrow('offline');
  expect(h.kick).toHaveBeenCalledWith(1, en['inventory.saveFailed']);
  h.players.remove(1);
  h.emitter.emit('playerDropped', { playerId: 1, accountId: 1, characterId: 1 });
  h.state.beforeExecute = async () => {};
  // fakeDb does not persist character rows: supply the committed DB snapshot.
  h.state.rows = [{ id: 42, item: 'cash', quantity: 7, worn: 0, equip_slot: null }];
  h.calls.length = 0;
  await expect(h.service.drain(1)).resolves.toBeUndefined();
  const replacement = await h.player(1);
  expect(h.calls).toContainEqual({
    sql: expect.stringContaining('FROM character_items'), params: [1],
  });
  expect(h.api.of(replacement).count('cash')).toBe(7);
  expect(h.api.of(replacement).add('cash', 2)).toEqual({ ok: true });
  await expect(h.service.drain(1)).resolves.toBeUndefined();
  expect(h.api.of(replacement).count('cash')).toBe(9);
  expect(h.calls).toContainEqual(expect.objectContaining({
    sql: expect.stringContaining('SET quantity = ?'), params: [9, 42, 1],
  }));
  expect(h.kick).toHaveBeenCalledTimes(1);
});

it.each([
  ['a given worn garment arrives not worn', 'Items.Vest_02_rich_02', true, null],
  ['a given equipped weapon arrives unequipped', 'Items.Preset_Unity_Default', false, '1'],
] as const)('%s', async (_name, item, worn, equipSlot) => {
  const h = await inventoryHarness();
  expect(h.api.of(1).add(item, 1, { worn })).toEqual({ ok: true });
  await h.service.drain(1);
  const entry = h.api.of(1).list()[0]!;
  if (equipSlot) {
    expect(h.service.inventoryInternal.mutate(1, [{ kind: 'patch', id: entry.id, equipSlot }], 'ui')).toEqual({ ok: true });
    await h.service.drain(1);
  }
  expect(h.api.of(1).list()[0]).toMatchObject({ worn, equipSlot });
  h.calls.length = 0;
  expect(h.api.transfer(1, 2, entry.id, 1)).toEqual({ ok: true });
  expect(h.api.of(1).list()).toEqual([]);
  expect.soft(h.api.of(2).list()).toEqual([expect.objectContaining({ id: entry.id, item, worn: false, equipSlot: null })]);
  await h.service.drain(2);
  // Read SET assignments from recorded SQL, allowing inline constants or parameters
  // and a separate patch in the same transaction as the move.
  const assignments = new Map<string, unknown>();
  const writes = h.calls.filter(c => c.sql.startsWith('UPDATE character_items'));
  for (const call of writes) {
    let parameter = 0;
    for (const set of call.sql.split(' SET ')[1]!.split(' WHERE ')[0]!.split(',')) {
      const [column, raw] = set.trim().split(/\s*=\s*/);
      const value = raw === '?' ? call.params[parameter++] : raw?.toUpperCase() === 'NULL' ? null : Number(raw);
      assignments.set(column!, value);
    }
    expect(call.params.at(-2)).toBe(entry.id);
    expect([1, 2]).toContain(call.params.at(-1));
  }
  expect(new Set(writes.map(c => c.transaction)).size).toBe(1);
  expect(assignments.get('character_id')).toBe(2);
  expect(assignments.get('worn')).toBe(0);
  expect(assignments.has('equip_slot')).toBe(true);
  expect(assignments.get('equip_slot')).toBeNull();
});

describe('vehicle chips', () => {
  const item = 'vehicle_chip';
  const metadata = { plate: 'NC-0001-AA', serial: 'CH-0000-0001', lock: 1 };
  it('refuses a second add of the same plate, allowing a different plate', async () => {
    const h = await setup();
    expect(h.api.of(h.a).add(item, 1, { metadata })).toEqual({ ok: true });
    expect(h.api.of(h.a).add(item, 1, { metadata: { ...metadata, serial: 'CH-0000-0002', lock: 2 } }))
      .toEqual({ ok: false, reason: 'duplicate' });
    expect(h.api.of(h.a).add(item, 1, { metadata: { ...metadata, plate: 'NC-0002-AA' } })).toEqual({ ok: true });
    expect(h.api.of(h.a).count(item)).toBe(2);
    await h.service.drain(1);
  });
  it.each(['entry', 'item'])('refuses duplicate transfers by %s without moving anything', async mode => {
    const h = await setup();
    h.api.of(h.a).add(item, 1, { metadata });
    h.api.of(h.b).add(item, 1, { metadata: { ...metadata, serial: 'CH-0000-0002' } });
    await h.service.drain(1);
    await h.service.drain(2);
    const before = [h.api.of(h.a).list(), h.api.of(h.b).list()];
    const transactions = h.state.transactions;
    expect(h.api.transfer(h.a, h.b, mode === 'entry' ? before[0][0]!.id : item, 1)).toEqual({ ok: false, reason: 'duplicate' });
    expect([h.api.of(h.a).list(), h.api.of(h.b).list()]).toEqual(before);
    expect(h.state.transactions).toBe(transactions);
  });
  it('refuses takeFromGround and leaves both the pile and inventory untouched', async () => {
    const h = await setup();
    h.api.of(h.a).add(item, 1, { metadata });
    await h.service.drain(1);
    const pile = { id: 8, items: [{ item, quantity: 1, quality: null, parts: [], metadata: { ...metadata, serial: 'CH-0000-0002' } }] };
    const before = structuredClone(pile);
    const inventory = h.api.of(h.a).list();
    const transactions = h.state.transactions;
    expect(h.service.inventoryInternal.takeFromGround(h.a, pile, item, 1)).toEqual({ ok: false, reason: 'duplicate' });
    expect(h.service.inventoryInternal.fromGround(h.a, pile)).toEqual({ ok: false, reason: 'duplicate' });
    expect(pile).toEqual(before);
    expect(h.api.of(h.a).list()).toEqual(inventory);
    expect(h.state.transactions).toBe(transactions);
  });
});

it('restores the first failed batch and discards dependent optimistic changes with resolved ids', async () => {
  const h = await setup();
  h.api.of(h.a).add('cash', 5);
  const pendingId = h.api.of(h.a).list()[0]!.id;
  const undo = vi.fn();
  h.service.inventoryInternal.mutate(1, [{ kind: 'update', id: pendingId, quantity: 3 }], 'api:vehicles',
    [{ sql: 'FAIL TRUNK WRITE', params: [] }], undo);
  h.api.of(h.a).add('cash', 2);
  const original = h.db.transaction;
  h.db.transaction = fn => original(tx => fn({ ...tx, execute: async (sql, params) => {
    if (sql === 'FAIL TRUNK WRITE') throw new Error('trunk refused');
    return tx.execute(sql, params);
  } }));
  await expect(h.service.drain(1)).rejects.toThrow('trunk refused');
  expect(h.api.of(h.a).list()).toEqual([expect.objectContaining({ item: 'cash', quantity: 5, id: expect.any(Number) })]);
  expect(h.api.of(h.a).list()[0]!.id).toBeGreaterThan(0);
  expect(undo).toHaveBeenCalledOnce();
});
