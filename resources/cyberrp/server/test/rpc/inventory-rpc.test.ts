import { expect, it, vi } from 'vitest';
// rpc-core resolves its environment at import time from the global mp object.
vi.hoisted(() => { (globalThis as { mp?: unknown }).mp ??= { isServer: () => true, events: { on() {}, emit() {} } }; });
import { procedure, type RpcRouter } from '@cybermp/rpc-router/server';
import { MpEnv, type RpcServerContext } from '@cybermp/rpc-server';
import { createInventoryRpc } from '../../src/inventory/rpc';
import { uiActionSchema } from '../../src/inventory/schemas';
import { buildRouter } from '../../src/rpc/router';
import type { RpcHandlers } from '../../src/rpc/handlers';
import { setup } from '../inventory/harness';
async function ready() {
  const h = await setup();
  const mirror = vi.fn();
  const changed = vi.fn();
  const use = vi.fn();
  const rpc = createInventoryRpc(h.service, h.config, { mirror, changed, use }, h.world);
  return { ...h, rpc, mirror, changed, use };
}
it('wear refuses a second item on the same area', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Hat_One', 1);
  h.api.of(1).add('Items.Hat_Two', 1);
  const [a, b] = h.api.of(1).list();
  expect(h.rpc.action(1, { action: 'wear', entryId: a!.id }).result.ok).toBe(true);
  expect(h.rpc.action(1, { action: 'wear', entryId: b!.id }).result).toEqual({ ok: false, reason: 'inventory.areaTaken' });
});
it('action returns the fresh view', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Hat_One', 1);
  const id = h.api.of(1).list()[0]!.id;
  const reply = h.rpc.action(1, { action: 'wear', entryId: id });
  expect(reply.view.entries[0]?.worn).toBe(true);
  expect(reply.view).toEqual(h.rpc.view(1));
  expect(reply.view.ground).toEqual([]);
});
it('report from the browser env is refused', () => {
  const report = vi.fn();
  // Use the real procedure builder; transport registration is unnecessary for a source check.
  const r = { procedure: procedure.context<RpcServerContext>() } as RpcRouter<RpcServerContext>;
  const h = { inventory: { report } } as unknown as RpcHandlers;
  const handler = buildRouter(r, h).inventory.report['~crpc'].handler[0]!;
  const context = { packet: { source: { env: MpEnv.BROWSER } }, player: { id: 1 },
    data: { spawnId: 1, seq: 1, kind: 'loot', item: 'Items.money', n: 1 } };
  expect(() => handler(context as unknown as Parameters<typeof handler>[0], async () => {})).toThrow(/invalid inventory report source/);
  expect(report).not.toHaveBeenCalled();
});
it('validates ground actions and rejects ambiguous selectors', async () => {
  const h = await ready();
  for (const input of [{ action: 'give', targetId: 2, entryId: undefined, item: 'cash', n: 1 },
    { action: 'drop', entryId: -1, n: 1 }, { action: 'pickupGround', pileId: 1 }]) {
    const action = uiActionSchema.parse(input);
    expect(h.rpc.action(1, action).result).toEqual({ ok: false,
      reason: action.action === 'pickupGround' ? 'inventory.tooFar' : 'inventory.invalidAction' });
  }
  expect(uiActionSchema.safeParse({ action: 'drop', entryId: 1, item: 'cash', n: 1 }).success).toBe(false);
  expect(uiActionSchema.safeParse({ action: 'equip', entryId: 1, slot: 4 }).success).toBe(false);
});
it('puts an inhaler or an injector in the heal slot, a grenade in the throwable slot', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 3);
  h.api.of(1).add('Items.BonesMcCoy70V1', 1);
  h.api.of(1).add('Items.GrenadeFragRegular', 3);
  h.rpc.ready(1);
  h.rpc.view(1);
  expect(h.rpc.view(1).quick).toEqual({ heal: null, throw: null });
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: 'Items.FirstAidWhiffV0' }).view.quick).toEqual({ heal: 'Items.FirstAidWhiffV0', throw: null });
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: 'Items.BonesMcCoy70V1' }).view.quick.heal).toBe('Items.BonesMcCoy70V1');
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'throw', item: 'Items.GrenadeFragRegular' }).view.quick)
    .toEqual({ heal: 'Items.BonesMcCoy70V1', throw: 'Items.GrenadeFragRegular' });
  expect(h.rpc.view(1).catalog['Items.GrenadeFragRegular']).toBeDefined();
});
it('refuses an item that is not in the inventory or not of the slot type', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 3);
  h.api.of(1).add('Items.GrenadeFragRegular', 3);
  h.api.of(1).add('Items.Food_Test', 3);
  const refused = { ok: false, reason: 'inventory.invalidAction' };
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: 'Items.GrenadeFragRegular' }).result).toEqual(refused);
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'throw', item: 'Items.FirstAidWhiffV0' }).result).toEqual(refused);
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: 'Items.Food_Test' }).result).toEqual(refused);
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: 'Items.FirstAidWhiffV1' }).result).toEqual(refused);
  expect(h.rpc.view(1).quick).toEqual({ heal: null, throw: null });
  expect(uiActionSchema.safeParse({ action: 'quickSet', slot: 'other', item: null }).success).toBe(false);
  expect(uiActionSchema.safeParse({ action: 'quickSet', index: 0, item: null }).success).toBe(false);
  expect(uiActionSchema.safeParse({ action: 'quickActive', index: 0 }).success).toBe(false);
});
it('persists quick slots and only pushes views while open', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 5);
  h.rpc.ready(1);
  h.rpc.view(1);
  const reply = h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: 'Items.FirstAidWhiffV0' });
  expect(reply.view.quick.heal).toBe('Items.FirstAidWhiffV0');
  expect(h.mirror).toHaveBeenCalled();
  expect(h.changed).toHaveBeenCalled();
  h.rpc.close(1);
  h.changed.mockClear();
  expect(h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: null }).view.quick.heal).toBeNull();
  expect(h.changed).not.toHaveBeenCalled();
  await h.service.drain(1);
  const writes = h.calls.filter(c => c.sql.startsWith('INSERT INTO character_quickslots'));
  expect(writes.map(c => c.params.slice(1))).toEqual([['["Items.FirstAidWhiffV0",null]'], ['[null,null]']]);
});
it('use calls the registered handler and localizes missing usage', async () => {
  const h = await ready();
  h.api.of(1).add('cash', 1);
  const id = h.api.of(1).list()[0]!.id;
  expect(h.rpc.action(1, { action: 'use', entryId: id }).result).toEqual({ ok: false, reason: 'inventory.notUsable' });
  const used = vi.fn();
  h.api.registerUsable('cash', used);
  expect(h.rpc.action(1, { action: 'use', entryId: id }).result.ok).toBe(true);
  expect(used).toHaveBeenCalledTimes(1);
});

it('use takes one food from the stack and has the client play the game effect, once', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Food_Test', 3);
  const entry = h.api.of(1).list()[0]!;
  const used = vi.fn();
  h.emitter.on('inventory:item:used', used);
  expect(h.rpc.action(1, { action: 'use', entryId: entry.id }).result).toEqual({ ok: true });
  expect(h.api.of(1).count('Items.Food_Test')).toBe(2);
  expect(h.use).toHaveBeenCalledTimes(1);
  expect(h.use).toHaveBeenCalledWith(1, 'Items.Food_Test');
  expect(used).toHaveBeenCalledWith(expect.objectContaining({ item: 'Items.Food_Test', source: 'ui' }));
});
it('use takes the last of a stack and then refuses an entry that is gone', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Drink_Test', 1);
  const entry = h.api.of(1).list()[0]!;
  expect(h.rpc.action(1, { action: 'use', entryId: entry.id }).result.ok).toBe(true);
  expect(h.api.of(1).count('Items.Drink_Test')).toBe(0);
  expect(h.rpc.action(1, { action: 'use', entryId: entry.id }).result).toEqual({ ok: false, reason: 'inventory.invalidAction' });
  expect(h.use).toHaveBeenCalledTimes(1);
});
it('a usage registered by a resource keeps priority over the default use', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Food_Test', 3);
  const entry = h.api.of(1).list()[0]!;
  const handler = vi.fn();
  h.api.registerUsable('Items.Food_Test', handler);
  expect(h.rpc.action(1, { action: 'use', entryId: entry.id }).result.ok).toBe(true);
  expect(handler).toHaveBeenCalledTimes(1);
  expect(h.api.of(1).count('Items.Food_Test')).toBe(3);
  expect(h.use).not.toHaveBeenCalled();
});
it('use is refused for heal items, grenades and what is not a consumable of the game', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 2);
  h.api.of(1).add('Items.BonesMcCoy70V0', 2);
  h.api.of(1).add('Items.GrenadeFragRegular', 2);
  h.api.of(1).add('Items.Hat_One', 1);
  h.api.defineItem({ id: 'res:snack', category: 'consumable', weight: 1, stackable: true, maxStack: 5 });
  h.api.of(1).add('res:snack', 2);
  for (const e of h.api.of(1).list()) {
    if (e.item === 'cash') continue;
    expect(h.rpc.action(1, { action: 'use', entryId: e.id }).result, e.item).toEqual({ ok: false, reason: 'inventory.notUsable' });
  }
  expect(h.use).not.toHaveBeenCalled();
  expect(h.api.of(1).count('Items.FirstAidWhiffV0')).toBe(2);
  expect(h.api.of(1).count('res:snack')).toBe(2);
});

it('replenishes a consumed capped mirror and rejects its replay', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 10);
  h.rpc.action(1, { action: 'quickSet', slot: 'heal', item: 'Items.FirstAidWhiffV0' });
  const initial = h.rpc.ready(1);
  const report = { spawnId: initial.spawnId, seq: 1, kind: 'consumed' as const, item: 'Items.FirstAidWhiffV0', n: 1 as const };
  expect(h.rpc.report(1, report).ok).toBe(true);
  expect(h.mirror).toHaveBeenCalledWith(1, expect.objectContaining({ quick: initial.quick }));
  expect(h.rpc.report(1, report).ok).toBe(false);
  expect(h.api.of(1).count('Items.FirstAidWhiffV0')).toBe(9);
});
it('rolls quick-slot changes back with a failed batch', async () => {
  const h = await ready();
  const before = h.rpc.view(1).quick;
  expect(h.api.batch(() => {
    h.service.inventoryInternal.setQuick(1, { heal: 'Items.FirstAidWhiffV0', throw: null });
    h.api.of(1).remove('cash', 100);
  }).ok).toBe(false);
  expect(h.rpc.view(1).quick).toEqual(before);
});
it('has no quick-slot cycle any more', async () => {
  const h = await ready();
  expect('cycleQuick' in h.rpc).toBe(false);
  expect('cycleKey' in h.rpc).toBe(false);
});
it('names the category and RP labels of every item in the view', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Food_Test', 1);
  expect(h.rpc.view(1).catalog['Items.Food_Test']).toEqual(expect.objectContaining({ category: 'consumable' }));
});
it('give moves the item and notices the receiver', async () => {
  const h = await ready();
  h.api.of(1).add('cash', 5);
  expect(h.rpc.view(1).nearby).toEqual([{ id: 2, name: h.b.name }]);
  const sources: string[] = [];
  h.emitter.on('inventory:changed', event => sources.push(event.source));
  expect(h.rpc.action(1, { action: 'give', targetId: 2, entryId: undefined, item: 'cash', n: 2 }).result).toEqual({ ok: true });
  expect(h.api.of(1).count('cash')).toBe(3);
  expect(h.api.of(2).count('cash')).toBe(2);
  expect(h.notice).toHaveBeenCalledExactlyOnceWith(2, h.a.name + ' gave you 2 item(s).');
  expect(sources).toEqual(['ui', 'ui']);
  await h.service.drain(2);
});

it('refreshes open screens when piles change and includes ground catalog entries', async () => {
  const h = await ready();
  const { createGround } = await import('../../src/inventory/ground');
  const ground = createGround({ db: h.db, inventory: h.service, ttlMinutes: 1, onChange: () => h.rpc.refreshOpen() });
  h.world.ground = ground;
  h.rpc.view(1);
  h.rpc.view(2);
  h.rpc.close(2);
  h.api.of(2).add('Items.Food_Test', 1);
  h.changed.mockClear();
  expect(h.rpc.action(2, { action: 'drop', entryId: undefined, item: 'Items.Food_Test', n: 1 }).result.ok).toBe(true);
  expect(h.changed).toHaveBeenCalledExactlyOnceWith(1, expect.objectContaining({
    ground: [expect.objectContaining({ items: [expect.objectContaining({ item: 'Items.Food_Test', quantity: 1 })] })],
    catalog: expect.objectContaining({ 'Items.Food_Test': expect.objectContaining({ category: 'consumable' }) }),
  }));
  const pileId = ground.near({ x: 0, y: 0, z: 0 }, 2)[0]!.id;
  h.positions.set(1, { x: 0, y: 0, z: 3 });
  expect(h.rpc.action(1, { action: 'pickupGround', pileId }).result).toEqual({ ok: false, reason: 'inventory.tooFar' });
  expect(ground.get(pileId)).toBeDefined();
  await h.service.drain(2);
});

it('accepts holster records only for equipped inventory weapons, including duplicate counts', async () => {
  const h = await ready();
  const record = 'Items.Preset_Ajax_Default';
  h.api.of(1).add(record, 1);
  const entry = h.api.of(1).list().find(e => e.item === record)!;
  expect(h.rpc.acceptsHolster(1, [record])).toBe(false);
  expect(h.rpc.action(1, { action: 'equip', entryId: entry.id, slot: 1 }).result.ok).toBe(true);
  expect(h.rpc.acceptsHolster(1, [record])).toBe(true);
  expect(h.rpc.acceptsHolster(1, [record, record])).toBe(false);
  expect(h.rpc.acceptsHolster(2, [record])).toBe(false);
  expect(h.rpc.acceptsHolster(999, [record])).toBe(false);
  expect(h.rpc.acceptsHolster(1, ['Items.Missing'])).toBe(false);
  h.rpc.action(1, { action: 'unequip', entryId: entry.id });
  expect(h.rpc.acceptsHolster(1, [record])).toBe(false);
});
it('refuses browser holster reports and reports rejected by inventory', async () => {
  const { createHolsterState } = await import('../../src/holster');
  const holster = createHolsterState({ dimension: () => 0, viewers: () => [2], publish: vi.fn() });
  const acceptsHolster = vi.fn(() => false);
  const r = { procedure: procedure.context<RpcServerContext>() } as RpcRouter<RpcServerContext>;
  const h = { inventory: { acceptsHolster } } as unknown as RpcHandlers;
  const handler = buildRouter(r, h, undefined, undefined, undefined, undefined, holster).holster.set['~crpc'].handler[0]!;
  const data = { weapons: [{ record: 'Items.Rifle', family: 'rifle', slot: 'backLeftTilted',
    meshes: [{ hash: '123', appearance: '', mask: '0' }] }], drawn: null };
  const context = { packet: { source: { env: MpEnv.BROWSER } }, player: { id: 1 }, data };
  await handler(context as unknown as Parameters<typeof handler>[0], async () => {});
  expect(acceptsHolster).not.toHaveBeenCalled();
  expect(holster.list(2)).toEqual([]);
  context.packet.source.env = MpEnv.CLIENT;
  await handler(context as unknown as Parameters<typeof handler>[0], async () => {});
  expect(acceptsHolster).toHaveBeenCalledWith(1, ['Items.Rifle']);
  expect(holster.list(2)).toEqual([]);
  acceptsHolster.mockReturnValue(true);
  await handler(context as unknown as Parameters<typeof handler>[0], async () => {});
  expect(holster.list(2)).toEqual([{ playerId: 1, report: data }]);
});

it('money.press from the browser env is refused, from the client it reaches the handler', () => {
  const pressMachine = vi.fn();
  const r = { procedure: procedure.context<RpcServerContext>() } as RpcRouter<RpcServerContext>;
  const h = { pressMachine } as unknown as RpcHandlers;
  const handler = buildRouter(r, h).money.press['~crpc'].handler[0]!;
  const data = { machineId: 'dp:0', button: 'start', seq: 1 };
  const call = (env: MpEnv) => handler({ packet: { source: { env } }, player: { id: 7 }, data } as unknown as Parameters<typeof handler>[0], async () => {});
  expect(() => call(MpEnv.BROWSER)).toThrow(/invalid money press source/);
  expect(pressMachine).not.toHaveBeenCalled();
  call(MpEnv.CLIENT);
  expect(pressMachine).toHaveBeenCalledWith(7, data);
});

it('returns a localized duplicate reason for chip gifts, and keeps chips off the ground', async () => {
  const h = await ready();
  const metadata = { plate: 'NC-0001-AA', serial: 'CH-0000-0001', lock: 1 };
  h.api.of(1).add('vehicle_chip', 1, { metadata });
  h.api.of(2).add('vehicle_chip', 1, { metadata: { ...metadata, serial: 'CH-0000-0002' } });
  await h.service.drain(1);
  await h.service.drain(2);
  const entryId = h.api.of(2).list()[0]!.id;
  expect(h.rpc.action(2, { action: 'give', targetId: 1, entryId, item: undefined, n: 1 }).result)
    .toEqual({ ok: false, reason: 'inventory.duplicate' });
  expect(h.ground.drop(2, { entryId }, 1, { x: 0, y: 0, z: 0 }, 0)).toEqual({ ok: false, reason: 'inventory.noDrop' });
  expect(h.ground.near({ x: 0, y: 0, z: 0 }, 2)).toEqual([]);
});
