import { expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as { mp?: unknown }).mp ??= { isServer: () => true, events: { on() {}, emit() {} } }; });
import { setup } from './inventory/harness';
import { createInventoryRpc } from '../src/inventory/rpc';
import { OUTFIT } from '../src/outfit/model';

async function ready() {
  const h = await setup();
  const send = vi.fn(), blocked = vi.fn(() => false);
  let now = 0;
  const rpc = createInventoryRpc(h.service, h.config, { mirror: vi.fn(), changed: vi.fn() },
    { ...h.world, t: (_, key) => key }, { send, blocked, token: () => 'a'.repeat(32), now: () => now });
  const inv = h.api.of(1);
  const list = () => inv.list();
  const id = () => list().find(e => e.item === OUTFIT)!.id;
  const create = () => rpc.action(1, { action: 'outfitCreate', name: 'Uniforme' }).result;
  const init = async () => {
    inv.add('Items.Jacket_Test', 1, { worn: true });
    expect(create().ok).toBe(true);
    await h.service.drain(1);
  };
  return { ...h, rpc, o: rpc.outfits, inv, list, id, create, init, send, blocked, tick: (ms: number) => now += ms };
}
it('requires clothes, creates without stripping, validates rename', async () => {
  const h = await ready();
  expect(h.create()).toEqual({ ok: false, reason: 'outfit.nothingWorn' });
  await h.init();
  expect(h.list()[0]?.worn).toBe(true);
  for (const name of [' ', 'x'.repeat(33)]) expect(h.o.rename(1, h.id(), name).ok).toBe(false);
  expect(h.rpc.action(1, { action: 'outfitRename', entryId: h.id(), name: ' Civils ' }).result.ok).toBe(true);
  expect(h.list()[1]?.metadata).toMatchObject({ name: 'Civils', garments: [{ item: 'Items.Jacket_Test' }] });
});
it('delays an atomic swap, rejects concurrent uses and replay', async () => {
  const h = await ready(); await h.init(); h.create();
  const second = h.list().at(-1)!;
  h.rpc.action(1, { action: 'unwear', entryId: h.list()[0]!.id });
  h.inv.add('Items.Jacket_Old', 1, { worn: true });
  const before = h.list();
  expect(h.rpc.action(1, { action: 'use', entryId: h.id() }).result.ok).toBe(true);
  expect(h.send).toHaveBeenCalledWith(1, { token: expect.any(String), ms: 3000 });
  for (const id of [second.id, h.id()]) expect(h.o.use(1, id)).toBe(false);
  const token = h.send.mock.calls[0]![1].token;
  expect(h.o.finish(1, token).ok).toBe(false);
  expect(h.list()).toEqual(before);
  h.tick(3000);
  const mutate = vi.spyOn(h.service.inventoryInternal, 'mutate');
  expect(h.o.finish(1, token).ok).toBe(true);
  expect(mutate).toHaveBeenCalledOnce();
  expect(h.list().filter(e => e.worn).map(e => e.item)).toEqual(['Items.Jacket_Test']);
  expect(h.o.finish(1, token).ok).toBe(false);
});
it.each(['timeout', 'cancel', 'disconnect', 'wrong', 'blocked'])('leaves inventory intact on %s', async mode => {
  const h = await ready(); await h.init();
  h.o.use(1, h.id());
  const token = h.send.mock.calls[0]![1].token;
  h.tick(mode === 'timeout' ? 10001 : 3000);
  if (mode === 'cancel') h.o.cancel(1, token);
  if (mode === 'disconnect') h.rpc.forget(1);
  if (mode === 'blocked') h.blocked.mockReturnValue(true);
  expect(h.o.finish(1, mode === 'wrong' ? 'wrong' : token).ok).toBe(false);
  expect(h.list()[0]?.worn).toBe(true);
  h.rpc.forget(1);
});
it('explains blocked or entirely missing clothes', async () => {
  const h = await ready(); await h.init();
  h.blocked.mockReturnValueOnce(true);
  expect(h.o.use(1, h.id())).toBe(false);
  expect(h.notice).toHaveBeenCalledWith(1, 'outfit.blocked');
  h.inv.removeEntry(h.list()[0]!.id, 1);
  expect(h.o.use(1, h.id())).toBe(false);
  expect(h.notice).toHaveBeenCalledWith(1, 'outfit.nothingToWear');
  expect(h.rpc.view(1).catalog['Items.Jacket_Test']?.category).toBe('clothing');
});
it.each(['give', 'drop'] as const)('moves exactly one worn copy with the outfit on %s', async action => {
  const h = await ready(); await h.init();
  h.inv.add('Items.Jacket_Test', 1);
  h.inv.add('Items.Jacket_Old', 1);
  const worn = h.list()[0]!;
  h.service.inventoryInternal.mutate(1, [{ kind: 'patch', id: h.id(), metadata: {
    ...h.list()[1]!.metadata, previous: [{ area: 'outer_chest', item: 'Items.Jacket_Old', quality: null }],
  } }], 'ui');
  expect(h.rpc.action(1, { action, targetId: 2, entryId: h.id(), item: undefined, n: 1 }).result.ok).toBe(true);
  expect(h.list().map(e => e.item)).toEqual(['Items.Jacket_Test', 'Items.Jacket_Old']);
  expect(h.list().some(e => e.id === worn.id)).toBe(false);
  if (action === 'drop') {
    expect(h.ground.all()[0]?.items).toHaveLength(2);
    expect(h.ground.pickup(2, h.ground.all()[0]!.id).ok).toBe(true);
  }
  expect(h.api.of(2).list().map(e => [e.item, e.worn])).toEqual([[OUTFIT, false], ['Items.Jacket_Test', false]]);
});

it('rolls back the outfit if the receiver cannot carry the jacket', async () => {
  const h = await ready(); await h.init();
  h.api.defineItem({ id: 'res:load', category: 'misc', weight: h.config.maxWeight - 0.02, stackable: false, maxStack: 1 });
  h.api.of(2).add('res:load', 1);
  const before = h.list();
  expect(h.service.inventoryInternal.transfer(1, 2, h.id(), 1).ok).toBe(false);
  expect(h.list()).toEqual(before);
  expect(h.api.of(2).count(OUTFIT)).toBe(0);
});
it('cannot create an empty shortcut by direct grant', async () => {
  const h = await ready();
  expect(h.inv.add(OUTFIT, 1).ok).toBe(false);
});

it('keeps the same outfit through the database id remap during playback', async () => {
  const h = await ready();
  h.inv.add('Items.Jacket_Test', 1, { worn: true });
  h.create();
  expect(h.id()).toBeLessThan(0);
  expect(h.o.use(1, h.id())).toBe(true);
  await h.service.drain(1);
  expect(h.id()).toBeGreaterThan(0);
  h.tick(3000);
  expect(h.o.finish(1, h.send.mock.calls[0]![1].token).ok).toBe(true);
  // A fresh outfit made from the worn clothes is put on, not taken off.
  expect(h.list()[0]?.worn).toBe(true);
});
it('applies the whole outfit every time and empties areas it leaves empty', async () => {
  const h = await ready();
  h.inv.add('Items.Jacket_Test', 1, { worn: true });
  h.create();
  await h.service.drain(1);
  h.rpc.action(1, { action: 'unwear', entryId: h.list()[0]!.id });
  h.inv.add('Items.Boots_03_old_01', 1, { worn: true });
  const use = () => {
    expect(h.o.use(1, h.id())).toBe(true);
    h.tick(3000);
    expect(h.o.finish(1, h.send.mock.calls.at(-1)![1].token).ok).toBe(true);
  };
  for (let i = 0; i < 3; i++) {
    use();
    expect(h.list().filter(e => e.worn).map(e => e.item)).toEqual(['Items.Jacket_Test']);
  }
});

it('allows movement and only one relay during a pending change', async () => {
  const h = await ready(); await h.init();
  expect(h.o.claimRelay(1)).toBe(false);
  expect(h.o.use(1, h.id())).toBe(true);
  expect(h.o.claimRelay(1)).toBe(true);
  expect(h.o.claimRelay(1)).toBe(false);
  h.positions.set(1, { x: 12, y: 7, z: 1 });
  h.tick(3000);
  expect(h.o.finish(1, h.send.mock.calls[0]![1].token).ok).toBe(true);
  expect(h.list()[0]?.worn).toBe(true);
  expect(h.o.claimRelay(1)).toBe(false);
  expect(h.o.use(1, h.id())).toBe(true);
  h.tick(10001);
  expect(h.o.claimRelay(1)).toBe(false);
  h.rpc.forget(1);
});
