import { expect, it, vi } from 'vitest';
import { createReports } from '../../src/inventory/reports';
import { setup } from './harness';
async function ready() {
  const h = await setup();
  const reports = createReports(h.service, h.config, h.world);
  const spawnId = reports.newSpawn(1);
  return { ...h, reports, spawnId };
}
it('ignores a report from a previous spawn and a replayed seq', async () => {
  const h = await ready();
  const r = { spawnId: h.spawnId, seq: 1, kind: 'loot' as const, item: 'Items.money', n: 1 };
  expect(h.reports.handle(1, r).ok).toBe(true);
  expect(h.reports.handle(1, r).ok).toBe(false);
  expect(h.reports.newSpawn(1)).toBeGreaterThan(h.spawnId);
  expect(h.reports.handle(1, { ...r, seq: 2 }).ok).toBe(false);
  expect(h.api.of(1).count('cash')).toBe(1);
});
it('looted Items.money becomes cash', async () => {
  const h = await ready();
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 1, kind: 'loot', item: 'Items.money', n: 5 }).ok).toBe(true);
  expect(h.api.of(1).count('cash')).toBe(5);
  expect(h.api.of(1).count('Items.money')).toBe(0);
});
it('loot of 150 eddies with the default config is accepted', async () => {
  const h = await ready();
  expect(h.config.lootLimits).toEqual({ perMinute: 30, perItemPerMinute: 10 });
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 1, kind: 'loot', item: 'Items.money', n: 150 }))
    .toEqual({ ok: true });
  expect(h.api.of(1).count('cash')).toBe(150);
  await h.service.drain(1);
  expect(h.calls).toContainEqual(expect.objectContaining({
    sql: expect.stringContaining('INSERT INTO character_items'),
    params: [1, 'cash', 150, null, '[]', 0, null, 'null'],
  }));
});
it('loot limits count reports, not units', async () => {
  const h = await setup();
  let now = 0;
  const reports = createReports(h.service, h.config, h.world, () => now);
  let spawnId = reports.newSpawn(1);
  expect(h.config.lootLimits.perItemPerMinute).toBe(10);
  const report = { kind: 'loot' as const, item: 'Items.money' };
  let total = 0;
  for (let seq = 1; seq <= 10; seq++) {
    const n = seq * 15;
    expect(reports.handle(1, { ...report, spawnId, seq, n })).toEqual({ ok: true });
    total += n;
  }
  for (const n of [1, 150]) {
    expect(reports.handle(1, { ...report, spawnId, seq: 11, n }).ok).toBe(false);
  }
  expect(h.api.of(1).count('cash')).toBe(total);
  // A new spawn does not reset this character's minute budget.
  spawnId = reports.newSpawn(1);
  expect(reports.handle(1, { ...report, spawnId, seq: 1, n: 1 }).ok).toBe(false);
  now = 60_000;
  expect(reports.handle(1, { ...report, spawnId, seq: 1, n: 150 })).toEqual({ ok: true });
  expect(h.api.of(1).count('cash')).toBe(total + 150);
  await h.service.drain(1);
});
it('picked weapon gets default quality and parts unless weaponParts is client', async () => {
  const h = await ready();
  const parts = [{ slot: 'Scope', item: 'Items.Scope' }];
  const r = { spawnId: h.spawnId, seq: 1, kind: 'pickup' as const, item: 'Items.Preset_Unity_Default', n: 1, quality: 'Rare', parts };
  expect(h.reports.handle(1, r).ok).toBe(true);
  expect(h.api.of(1).list()[0]).toMatchObject({ quality: null, parts: [] });
  h.config.worldPickup.weaponParts = 'client';
  h.config.worldPickup.weaponQuality = 'client';
  expect(h.reports.handle(1, { ...r, seq: 2 }).ok).toBe(true);
  expect(h.api.of(1).list()[1]).toMatchObject({ quality: 'Rare', parts });
});
it('ammoSpent beyond mirrored amount is refused', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Preset_Unity_Default', 1);
  h.api.of(1).add('Items.HandgunAmmo', 200);
  const gun = h.api.of(1).list()[0]!;
  h.service.inventoryInternal.mutate(1, [{ kind: 'patch', id: gun.id, equipSlot: '1' }], 'ui');
  h.reports.sent(1, h.reports.mirror(1));
  const r = { spawnId: h.spawnId, seq: 1, kind: 'ammoSpent' as const, item: 'Items.HandgunAmmo', n: 121 };
  expect(h.reports.handle(1, r).ok).toBe(false);
  expect(h.reports.handle(1, { ...r, n: 100 }).ok).toBe(true);
  expect(h.reports.handle(1, { ...r, seq: 2, n: 21 }).ok).toBe(false);
});
it('consumed emits item:used with game:consume', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 4);
  const used = vi.fn();
  h.emitter.on('inventory:item:used', used);
  h.reports.sent(1, { ...h.reports.mirror(1), quick: { heal: { item: 'Items.FirstAidWhiffV0', quantity: 3 }, throw: null } });
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 1, kind: 'consumed', item: 'Items.FirstAidWhiffV0', n: 1 }).ok).toBe(true);
  expect(used).toHaveBeenCalledWith(expect.objectContaining({ item: 'Items.FirstAidWhiffV0', source: 'game:consume' }));
  expect(h.api.of(1).count('Items.FirstAidWhiffV0')).toBe(3);
});

it('a consumed report passes for the item of the heal slot and for the item of the throwable slot, each within its own allowance', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 4);
  h.api.of(1).add('Items.GrenadeFragRegular', 4);
  h.reports.sent(1, { ...h.reports.mirror(1), quick: {
    heal: { item: 'Items.FirstAidWhiffV0', quantity: 3 }, throw: { item: 'Items.GrenadeFragRegular', quantity: 4 } } });
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 1, kind: 'consumed', item: 'Items.FirstAidWhiffV0', n: 1 }).ok).toBe(true);
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 2, kind: 'consumed', item: 'Items.GrenadeFragRegular', n: 1 }).ok).toBe(true);
  expect(h.api.of(1).count('Items.FirstAidWhiffV0')).toBe(3);
  expect(h.api.of(1).count('Items.GrenadeFragRegular')).toBe(3);
});

it('a consumed report for anything outside the two quick slots is refused, and the allowance is not exceeded', async () => {
  const h = await ready();
  h.api.of(1).add('Items.FirstAidWhiffV0', 4);
  h.api.of(1).add('Items.GrenadeFragRegular', 4);
  h.api.of(1).add('Items.Food_Test', 4);
  h.reports.sent(1, { ...h.reports.mirror(1), quick: {
    heal: { item: 'Items.FirstAidWhiffV0', quantity: 1 }, throw: { item: 'Items.GrenadeFragRegular', quantity: 4 } } });
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 1, kind: 'consumed', item: 'Items.Food_Test', n: 1 }).ok).toBe(false);
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 2, kind: 'consumed', item: 'Items.FirstAidWhiffV1', n: 1 }).ok).toBe(false);
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 3, kind: 'consumed', item: 'Items.FirstAidWhiffV0', n: 1 }).ok).toBe(true);
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 4, kind: 'consumed', item: 'Items.FirstAidWhiffV0', n: 1 }).ok).toBe(false);
  expect(h.api.of(1).count('Items.Food_Test')).toBe(4);
});

it('refuses world pickups when disabled and allows a fresh minute', async () => {
  const h = await setup();
  let now = 0;
  h.config.worldPickup.enabled = false;
  const reports = createReports(h.service, h.config, h.world, () => now);
  const spawnId = reports.newSpawn(1);
  const report = { spawnId, seq: 1, kind: 'pickup' as const, item: 'Items.money', n: 10 };
  expect(reports.handle(1, report).ok).toBe(false);
  expect(reports.handle(1, { ...report, kind: 'loot' }).ok).toBe(true);
  now = 60_000;
  expect(reports.handle(1, { ...report, seq: 2, kind: 'loot' }).ok).toBe(true);
});
const groundItem = (item: string, quantity = 1) => ({ item, quantity, quality: null, parts: [], metadata: null });
async function pileAt(h: Awaited<ReturnType<typeof ready>>, x: number, items = [groundItem('Items.X')], dimension = 0) {
  h.state.ground = [{ id: 1, x, y: 0, z: 0, dimension, items, expires_at: new Date(Date.now() + 60_000) }];
  await h.ground.load();
  return { spawnId: h.spawnId, seq: 1, kind: 'groundTake' as const, pileId: 1, item: items[0]!.item, n: 1 };
}
it('groundTake within reach moves the item', async () => {
  const h = await ready();
  const report = await pileAt(h, 2.5);
  expect(h.reports.handle(1, report)).toEqual({ ok: true });
  expect(h.api.of(1).count('Items.X')).toBe(1);
  expect(h.ground.get(1)).toBeUndefined();
  await h.service.drain(1);
});
it('groundTake beyond reach is refused', async () => {
  const h = await ready();
  const report = await pileAt(h, 4);
  const before = h.ground.get(1);
  expect(h.reports.handle(1, report)).toEqual({ ok: false, reason: 'inventory.tooFar' });
  expect(h.ground.get(1)).toEqual(before);
  expect(h.api.of(1).count('Items.X')).toBe(0);
});
it('groundTake in another dimension is refused', async () => {
  const h = await ready();
  const report = await pileAt(h, 1, [groundItem('Items.X')], 5);
  expect(h.reports.handle(1, report)).toEqual({ ok: false, reason: 'inventory.tooFar' });
  expect(h.ground.get(1)).toBeDefined();
});
it('groundTake on a removed pile is refused', async () => {
  const h = await ready();
  const report = await pileAt(h, 1);
  h.ground.remove(1);
  expect(h.reports.handle(1, report)).toEqual({ ok: false, reason: 'inventory.pileGone' });
});
it('groundTake over the weight is refused', async () => {
  const h = await ready();
  h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: h.config.maxWeight + 1, stackable: false, maxStack: 1 });
  const report = await pileAt(h, 1, [groundItem('res:heavy')]);
  expect(h.reports.handle(1, report)).toEqual({ ok: false, reason: 'inventory.tooHeavy' });
  expect(h.ground.get(1)?.items).toEqual([groundItem('res:heavy')]);
});
it('groundTake does not count against loot limits', async () => {
  const h = await ready();
  for (let seq = 1; seq <= h.config.lootLimits.perMinute; seq++) {
    expect(h.reports.handle(1, { spawnId: h.spawnId, seq, kind: 'loot', item: `Items.L${seq}`, n: 1 }).ok).toBe(true);
  }
  expect(h.reports.handle(1, { spawnId: h.spawnId, seq: 99, kind: 'loot', item: 'Items.Z', n: 1 }).ok).toBe(false);
  const report = { ...(await pileAt(h, 1)), seq: 100 };
  expect(h.reports.handle(1, report)).toEqual({ ok: true });
  expect(h.api.of(1).count('Items.X')).toBe(1);
});
