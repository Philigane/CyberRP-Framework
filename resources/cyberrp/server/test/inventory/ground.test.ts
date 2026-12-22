import { expect, it, vi } from 'vitest';
import { createGround } from '../../src/inventory/ground';
import { createInventoryRpc } from '../../src/inventory/rpc';
import { setup } from './harness';
import type { GroundItem } from '../../src/inventory/schemas';
import { deferred } from './fake-db';

const origin = { x: 0, y: 0, z: 0 };
const rpcFor = (h: Awaited<ReturnType<typeof setup>>) =>
  createInventoryRpc(h.service, h.config, { mirror: vi.fn(), changed: vi.fn() }, h.world);

it('give beyond giveDistance is refused', async () => {
  const h = await setup();
  h.positions.set(2, { x: 5, y: 0, z: 0 });
  h.api.of(1).add('cash', 2);
  const rpc = rpcFor(h);
  expect(h.config.giveDistance).toBe(3);
  expect(rpc.action(1, { action: 'give', targetId: 2, entryId: undefined, item: 'cash', n: 1 }).result)
    .toEqual({ ok: false, reason: 'inventory.tooFar' });
  expect(h.api.of(1).count('cash')).toBe(2);
  expect(h.api.of(2).count('cash')).toBe(0);
  expect(rpc.view(1).nearby).toEqual([]);
  expect(h.notice).not.toHaveBeenCalled();
  await h.service.drain(1);
});

it('give over receiver weight is refused and nothing moves', async () => {
  const h = await setup();
  h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: h.config.maxWeight * 0.9, stackable: false, maxStack: 1 });
  expect(h.api.of(1).add('res:heavy', 1).ok).toBe(true);
  expect(h.api.of(2).add('res:heavy', 1).ok).toBe(true);
  await h.service.drain(1);
  await h.service.drain(2);
  const before = [h.api.of(1).list(), h.api.of(2).list()];
  const transactions = h.state.transactions;
  expect(rpcFor(h).action(1, { action: 'give', targetId: 2, entryId: undefined, item: 'res:heavy', n: 1 }).result)
    .toEqual({ ok: false, reason: 'inventory.receiverFull' });
  expect([h.api.of(1).list(), h.api.of(2).list()]).toEqual(before);
  expect(h.state.transactions).toBe(transactions);
  expect(h.notice).not.toHaveBeenCalled();
});

it('drop then pickup restores the entry with quality and parts', async () => {
  const h = await setup();
  const details = { quality: 'Rare', parts: [{ slot: 'Scope', item: 'Items.Scope' }], metadata: { serial: 'test' } };
  h.api.of(1).add('Items.Preset_Test', 1, details);
  await h.service.drain(1);
  const entry = h.api.of(1).list()[0]!;
  const transactions = h.state.transactions;
  expect(h.ground.drop(1, { entryId: entry.id }, 1, origin, 0)).toEqual({ ok: true });
  expect(h.api.of(1).list()).toEqual([]);
  const [pile] = h.ground.near(origin, 2);
  expect(pile?.items).toEqual([{ item: entry.item, quantity: 1, ...details }]);
  await h.service.drain(1);
  expect(h.state.transactions).toBe(transactions + 1);
  const insert = h.calls.find(c => c.sql.startsWith('INSERT INTO inventory_ground'))!;
  const remove = h.calls.find(c => c.sql.startsWith('DELETE FROM character_items'))!;
  expect(insert.transaction).toBe(transactions + 1);
  expect(remove.transaction).toBe(insert.transaction);
  expect(h.ground.pickup(1, pile!.id)).toEqual({ ok: true });
  expect(h.onRemove).toHaveBeenCalledExactlyOnceWith(pile!.id, 'pickup');
  expect(h.api.of(1).list()).toEqual([expect.objectContaining({ item: entry.item, quantity: 1,
    ...details, worn: false, equipSlot: null })]);
  expect(h.ground.near(origin, 2)).toEqual([]);
  await h.service.drain(1);
  expect(h.state.transactions).toBe(transactions + 2);
  const deletion = h.calls.find(c => c.sql === 'DELETE FROM inventory_ground WHERE id = ?')!;
  const additions = h.calls.filter(c => c.sql.startsWith('INSERT INTO character_items'));
  expect(deletion.transaction).toBe(transactions + 2);
  expect(additions[additions.length - 1]!.transaction).toBe(deletion.transaction);
  expect(h.state.ground).toEqual([]);
});

it('two pickups of one pile give it once', async () => {
  const h = await setup();
  h.api.of(1).add('cash', 1);
  h.ground.drop(1, { item: 'cash' }, 1, origin, 0);
  const pile = h.ground.near(origin, 2)[0]!;
  // The second player picks up before the first player's drop has reached SQL.
  expect(h.ground.pickup(2, pile.id)).toEqual({ ok: true });
  expect(h.ground.pickup(1, pile.id)).toEqual({ ok: false, reason: 'inventory.pileGone' });
  expect(h.api.of(1).count('cash') + h.api.of(2).count('cash')).toBe(1);
  await h.service.drain(2);
  expect(h.state.ground).toEqual([]);
});

it('expired pile is swept', async () => {
  const h = await setup();
  let time = 1_000;
  const onChange = vi.fn();
  const ground = createGround({ db: h.db, inventory: h.service, ttlMinutes: 1, now: () => time, onChange, onRemove: h.onRemove });
  h.api.of(1).add('cash', 1);
  ground.drop(1, { item: 'cash' }, 1, origin, 0);
  await h.service.drain(1);
  const pile = ground.near(origin, 2)[0]!;
  time += 60_001;
  expect(ground.take(2, pile.id, 'cash', 1)).toEqual({ ok: false, reason: 'inventory.pileGone' });
  expect(ground.pickup(2, pile.id)).toEqual({ ok: false, reason: 'inventory.pileGone' });
  await ground.sweep();
  expect(ground.near(origin, 2)).toEqual([]);
  expect(ground.get(pile.id)).toBeUndefined();
  expect(h.state.ground).toEqual([]);
  expect(h.calls).toContainEqual({ sql: 'DELETE FROM inventory_ground WHERE expires_at <= ?', params: [new Date(time)] });
  expect(onChange).toHaveBeenCalledTimes(2);
  expect(h.onRemove).toHaveBeenCalledExactlyOnceWith(pile.id, 'expired');
});

it('restart reloads the dimension', async () => {
  const h = await setup();
  const items = [{ item: 'cash', quantity: 3, quality: null, parts: [], metadata: null }];
  h.state.ground = [
    { id: 7, ...origin, dimension: 5, items: JSON.stringify(items), expires_at: new Date(100_000) },
    { id: 10, x: 1, y: 0, z: 0, dimension: 0, items, expires_at: new Date(100_000) },
    { id: 8, ...origin, dimension: 5, items: 'bad json', expires_at: new Date(100_000) },
    { id: 9, ...origin, dimension: 5, items: JSON.stringify([{ item: 'cash' }]), expires_at: new Date(100_000) },
    { id: 6, ...origin, dimension: 5, items, expires_at: new Date(0) },
  ];
  const ground = createGround({ db: h.db, inventory: h.service, ttlMinutes: 1, now: () => 1_000 });
  await ground.load();
  expect(ground.near(origin, 2)).toEqual([
    { id: 7, ...origin, dimension: 5, items }, { id: 10, x: 1, y: 0, z: 0, dimension: 0, items },
  ]);
  expect(ground.near({ x: 0, y: 0, z: 3 }, 2)).toEqual([]);
  h.api.of(1).add('cash', 1);
  expect(ground.drop(1, { item: 'cash' }, 1, origin, 0).ok).toBe(true);
  expect(ground.get(11)?.items[0]?.quantity).toBe(1);
  await h.service.drain(1);
  expect(h.state.ground.some(row => row.id === 11)).toBe(true);
});

it('pickup rolls back every item when the whole pile is too heavy', async () => {
  const h = await setup();
  h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: h.config.maxWeight, stackable: false, maxStack: 1 });
  h.api.of(2).add('res:heavy', 1);
  await h.service.drain(2);
  const items = [{ item: 'cash', quantity: 1, quality: null, parts: [], metadata: null },
    { item: 'res:heavy', quantity: 1, quality: null, parts: [], metadata: null }];
  h.state.ground = [{ id: 1, ...origin, dimension: 0, items, expires_at: new Date(Date.now() + 60_000) }];
  await h.ground.load();
  const before = h.api.of(2).list();
  const transactions = h.state.transactions;
  expect(rpcFor(h).action(2, { action: 'pickupGround', pileId: 1 }).result)
    .toEqual({ ok: false, reason: 'inventory.tooHeavy' });
  expect(h.api.of(2).list()).toEqual(before);
  expect(h.ground.get(1)?.items).toEqual(items);
  expect(h.state.transactions).toBe(transactions);
});

it('pickup waits for a pending drop from another character', async () => {
  const h = await setup();
  h.api.of(1).add('cash', 1);
  await h.service.drain(1);
  const gate = deferred();
  h.state.beforeExecute = () => gate.promise;
  h.ground.drop(1, { item: 'cash' }, 1, origin, 0);
  const pile = h.ground.near(origin, 2)[0]!;
  h.ground.pickup(2, pile.id);
  await Promise.resolve();
  await Promise.resolve();
  expect(h.calls.some(c => c.sql === 'DELETE FROM inventory_ground WHERE id = ?')).toBe(false);
  gate.resolve();
  await h.service.drain(2);
  expect(h.state.ground).toEqual([]);
  const writes = h.calls.filter(c => c.sql.includes('inventory_ground'));
  expect(writes.map(c => c.sql.split(' ')[0])).toEqual(['INSERT', 'DELETE']);
});

it('locks the pile during synchronous inventory notifications', async () => {
  const h = await setup();
  h.api.of(1).add('cash', 1);
  h.ground.drop(1, { item: 'cash' }, 1, origin, 0);
  const pile = h.ground.near(origin, 2)[0]!;
  const attempted = vi.fn();
  h.emitter.on('inventory:item:added', () => attempted(h.ground.pickup(1, pile.id)));
  expect(h.ground.pickup(2, pile.id)).toEqual({ ok: true });
  expect(attempted).toHaveBeenCalledExactlyOnceWith({ ok: false, reason: 'inventory.pileGone' });
  expect(h.api.of(1).count('cash') + h.api.of(2).count('cash')).toBe(1);
  await h.service.drain(2);
});


it('a failed drop write fires onRemove failed', async () => {
  const h = await setup();
  const onChange = vi.fn();
  const ground = createGround({ db: h.db, inventory: h.service, ttlMinutes: 30, onChange, onRemove: h.onRemove });
  h.api.of(1).add('cash', 1);
  await h.service.drain(1);
  h.state.beforeExecute = async () => {
    if (h.calls.at(-1)?.sql.startsWith('INSERT INTO inventory_ground')) throw new Error('drop offline');
  };
  expect(ground.drop(1, { item: 'cash' }, 1, origin, 0)).toEqual({ ok: true });
  const pile = ground.near(origin, 2)[0]!;
  expect(pile).toBeDefined();
  onChange.mockClear();
  await expect(h.service.drain(1)).rejects.toThrow('drop offline');
  expect.soft(ground.near(origin, 2)).toEqual([]);
  expect.soft(ground.get(pile.id)).toBeUndefined();
  expect(onChange).toHaveBeenCalled();
  expect(h.onRemove).toHaveBeenCalledExactlyOnceWith(pile.id, 'failed');
  expect(h.state.ground).toEqual([]);
});

it('a pickup after a failed drop write does not chain on the failed write', async () => {
  const h = await setup();
  h.api.of(1).add('cash', 1);
  h.api.of(2).add('cash', 2);
  await h.service.drain(1);
  await h.service.drain(2);
  h.state.beforeExecute = async () => {
    if (h.calls.at(-1)?.sql.startsWith('INSERT INTO inventory_ground')) throw new Error('drop offline');
  };
  expect(h.ground.drop(1, { item: 'cash' }, 1, origin, 0)).toEqual({ ok: true });
  const failedId = h.ground.near(origin, 2)[0]!.id;
  await expect(h.service.drain(1)).rejects.toThrow('drop offline');
  expect(h.kick).toHaveBeenCalledWith(1, expect.any(String));
  h.state.beforeExecute = async () => {};
  // Reload the empty ground table so the next drop reuses the failed pile id.
  // A different id would never exercise the rejected ground tail.
  await h.ground.load();
  expect(h.ground.drop(2, { item: 'cash' }, 2, origin, 0)).toEqual({ ok: true });
  const pile = h.ground.near(origin, 2)[0]!;
  expect(pile.id).toBe(failedId);
  expect(h.ground.pickup(2, pile.id)).toEqual({ ok: true });
  await expect(h.service.drain(2)).resolves.toBeUndefined();
  expect(h.api.of(2).count('cash')).toBe(2);
  expect(h.state.ground).toEqual([]);
  expect(h.kick.mock.calls.map(call => call[0])).toEqual([1]);
  expect(h.api.of(2).add('cash', 1)).toEqual({ ok: true });
  await h.service.drain(2);
});

const groundItem = (item: string, quantity = 1) => ({ item, quantity, quality: null, parts: [], metadata: null });
async function loadItems(h: Awaited<ReturnType<typeof setup>>, items: GroundItem[] = [groundItem('Items.X'), groundItem('Items.Y')]) {
  h.state.ground = [{ id: 1, ...origin, dimension: 0, items, expires_at: new Date(Date.now() + 60_000) }];
  await h.ground.load();
}
it('take moves one item and keeps the rest of the pile', async () => {
  const h = await setup();
  await loadItems(h);
  expect(h.ground.take(h.b, 1, 'Items.X', 1)).toEqual({ ok: true });
  expect(h.api.of(h.b).count('Items.X')).toBe(1);
  expect(h.ground.get(1)?.items).toEqual([groundItem('Items.Y')]);
  expect(h.onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 1, items: [groundItem('Items.Y')] }));
  await h.service.drain(2);
  const update = h.calls.at(-1)!;
  expect(update.sql).toBe('UPDATE inventory_ground SET items = ? WHERE id = ?');
  expect(update.params).toEqual([JSON.stringify([groundItem('Items.Y')]), 1]);
  expect(h.calls.find(c => c.sql.startsWith('INSERT INTO character_items'))?.transaction).toBe(update.transaction);
});
it('take of the last item removes the pile', async () => {
  const h = await setup();
  await loadItems(h, [groundItem('Items.X')]);
  expect(h.ground.take(h.b, 1, 'Items.X', 1)).toEqual({ ok: true });
  expect(h.ground.get(1)).toBeUndefined();
  expect(h.onRemove).toHaveBeenCalledExactlyOnceWith(1, 'empty');
  expect(h.onUpdate).not.toHaveBeenCalled();
  await h.service.drain(2);
  expect(h.calls.at(-1)?.sql).toBe('DELETE FROM inventory_ground WHERE id = ?');
});
it('two takes of the last item give it once', async () => {
  const h = await setup();
  await loadItems(h, [groundItem('Items.X')]);
  expect(h.ground.take(h.b, 1, 'Items.X', 1)).toEqual({ ok: true });
  expect(h.ground.take(h.b, 1, 'Items.X', 1)).toEqual({ ok: false, reason: 'inventory.pileGone' });
  expect(h.api.of(h.b).count('Items.X')).toBe(1);
  await h.service.drain(2);
});
it('take over the weight is refused and the pile is unchanged', async () => {
  const h = await setup();
  h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: h.config.maxWeight + 1, stackable: false, maxStack: 1 });
  await loadItems(h, [groundItem('res:heavy')]);
  const before = h.ground.get(1);
  expect(h.ground.take(h.b, 1, 'res:heavy', 1)).toEqual({ ok: false, reason: 'weight' });
  expect(h.ground.get(1)).toEqual(before);
  expect(h.api.of(h.b).list()).toEqual([]);
  expect(h.onUpdate).not.toHaveBeenCalled();
  expect(h.onRemove).not.toHaveBeenCalled();
});
it('remove returns the pile and fires onRemove removed', async () => {
  const h = await setup();
  await loadItems(h);
  const pile = h.ground.all()[0]!;
  expect(h.ground.remove(1)).toEqual(pile);
  expect(h.ground.get(1)).toBeUndefined();
  expect(h.onRemove).toHaveBeenCalledExactlyOnceWith(1, 'removed');
  expect(h.ground.remove(1)).toBeUndefined();
  await vi.waitFor(() => expect(h.state.ground).toEqual([]));
  expect(h.calls.filter(c => c.transaction).map(c => c.sql)).toEqual(['DELETE FROM inventory_ground WHERE id = ?']);
});
it('drop stores the dimension and near filters by it', async () => {
  const h = await setup();
  h.api.of(h.a).add('cash', 1);
  expect(h.ground.drop(h.a, { item: 'cash' }, 1, origin, 5)).toEqual({ ok: true });
  expect(h.ground.near(origin, 2, 5)).toHaveLength(1);
  expect(h.ground.near(origin, 2, 0)).toEqual([]);
  expect(h.ground.near(origin, 2)).toHaveLength(1);
  expect(h.onCreate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ dimension: 5 }));
  await h.service.drain(1);
  expect(h.state.ground[0]?.dimension).toBe(5);
});
it('take preserves details and only subtracts from the first matching item', async () => {
  const h = await setup();
  const first = { ...groundItem('Items.X', 2), quality: 'Rare', parts: [{ slot: 'scope', item: 'Items.Scope' }], metadata: { serial: 'first' } };
  const second = { ...groundItem('Items.X', 3), metadata: { serial: 'second' } };
  await loadItems(h, [first, second]);
  expect(h.ground.take(h.b, 1, 'Items.X', 3)).toEqual({ ok: false, reason: 'missing' });
  expect(h.ground.take(h.b, 1, 'Items.X', 1)).toEqual({ ok: true });
  expect(h.ground.get(1)?.items).toEqual([{ ...first, quantity: 1 }, second]);
  expect(h.api.of(h.b).list()).toEqual([expect.objectContaining({ ...first, quantity: 1 })]);
  await h.service.drain(2);
});
it('take refuses missing items and invalid quantities without changing the pile', async () => {
  const h = await setup();
  await loadItems(h);
  const before = h.ground.get(1);
  for (const n of [0, -1, 1.5, NaN]) expect(h.ground.take(h.b, 1, 'Items.X', n)).toEqual({ ok: false, reason: 'missing' });
  expect(h.ground.take(h.b, 1, 'Items.Absent', 1)).toEqual({ ok: false, reason: 'missing' });
  expect(h.ground.get(1)).toEqual(before);
});
it('take shares the pickup lock during synchronous notifications', async () => {
  const h = await setup();
  await loadItems(h, [groundItem('Items.X')]);
  const attempted = vi.fn();
  h.emitter.on('inventory:item:added', () => {
    attempted(h.ground.take(h.a, 1, 'Items.X', 1));
    attempted(h.ground.pickup(h.a, 1));
  });
  expect(h.ground.take(h.b, 1, 'Items.X', 1)).toEqual({ ok: true });
  expect(attempted.mock.calls).toEqual([[{ ok: false, reason: 'inventory.pileGone' }], [{ ok: false, reason: 'inventory.pileGone' }]]);
  await h.service.drain(2);
});
it('RPC drops and lists piles in the player dimension and rejects cross-dimension pickup', async () => {
  const h = await setup();
  h.dimensions.set(1, 5);
  h.api.of(h.a).add('cash', 1);
  const rpc = rpcFor(h);
  expect(rpc.action(1, { action: 'drop', item: 'cash', entryId: undefined, n: 1 }).result).toEqual({ ok: true });
  expect(rpc.view(1).ground[0]?.dimension).toBe(5);
  expect(rpc.view(2).ground).toEqual([]);
  const pile = h.ground.all()[0]!;
  expect(rpc.action(2, { action: 'pickupGround', pileId: pile.id }).result).toEqual({ ok: false, reason: 'inventory.tooFar' });
  await h.service.drain(1);
});

it('all returns independent public pile snapshots', async () => {
  const h = await setup();
  await loadItems(h);
  const piles = h.ground.all();
  expect(piles).toEqual([{ id: 1, ...origin, dimension: 0, items: [groundItem('Items.X'), groundItem('Items.Y')] }]);
  piles[0]!.items[0]!.quantity = 99;
  expect(h.ground.get(1)?.items[0]?.quantity).toBe(1);
});
it('remove waits for a pending drop without touching an inventory', async () => {
  const h = await setup();
  h.api.of(h.a).add('cash', 1);
  await h.service.drain(1);
  const gate = deferred();
  const started = deferred();
  h.state.beforeExecute = async () => { started.resolve(); await gate.promise; };
  h.ground.drop(h.a, { item: 'cash' }, 1, origin, 0);
  await started.promise;
  const pile = h.ground.all()[0]!;
  expect(h.ground.remove(pile.id)).toEqual(pile);
  gate.resolve();
  await h.service.drain(1);
  await vi.waitFor(() => expect(h.calls.filter(c => c.sql.includes('inventory_ground')).map(c => c.sql.split(' ')[0])).toEqual(['INSERT', 'DELETE']));
  expect(h.api.of(h.a).count('cash')).toBe(0);
});

it('RPC drop defaults an undefined player dimension to zero', async () => {
  const h = await setup();
  h.api.of(h.a).add('cash', 1);
  const reply = rpcFor(h).action(1, { action: 'drop', item: 'cash', entryId: undefined, n: 1 });
  expect(reply.result).toEqual({ ok: true });
  expect(reply.view.ground[0]?.dimension).toBe(0);
  await h.service.drain(1);
});

it('refuses to put a vehicle chip on the ground (a native bag cannot show it)', async () => {
  const h = await setup();
  h.service.inventoryInternal.add(1, 'vehicle_chip', 1, { metadata: { plate: 'NC-0001-AA', serial: 'CH-1', lock: 1 } }, 'api:vehicles');
  await h.service.drain(1);
  const entry = h.api.of(1).list()[0]!;
  expect(h.ground.drop(1, { entryId: entry.id }, 1, origin, 0)).toEqual({ ok: false, reason: 'inventory.noDrop' });
  expect(h.ground.drop(1, { item: 'vehicle_chip' }, 1, origin, 0)).toEqual({ ok: false, reason: 'inventory.noDrop' });
  expect(h.api.of(1).list()).toHaveLength(1);
});
