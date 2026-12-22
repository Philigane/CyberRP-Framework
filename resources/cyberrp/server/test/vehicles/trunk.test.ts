import { describe, expect, it } from 'vitest';
import { createTrunks } from '../../src/vehicles/trunk';
import { makeConfig } from '../session/harness';
import { harness, pose } from './harness';
async function setup() {
  const h = await harness(); const v = await h.give(); await h.service.drain(1);
  const positions = new Map([[1, pose], [2, pose]]);
  const trunks = createTrunks({ inventory: h.service, vehicles: h.vehicles,
    world: { poseOf: () => pose, playerPose: id => positions.get(id) }, catalog: h.catalog,
    config: makeConfig(), db: h.db, queue: h.money.writeQueue });
  await trunks.load();
  return { ...h, v, trunks, positions };
}
describe('vehicle trunks', () => {
  it('refuses overweight deposits without changing either inventory', async () => {
    const h = await setup(); h.api.defineItem({ id: 'res:heavy', weight: 40, category: 'misc', stackable: false, maxStack: 1 });
    h.api.of(1).add('res:heavy', 1); await h.service.drain(1);
    expect(h.trunks.open(h.a, h.v.plate).ok).toBe(true);
    const before = h.api.of(1).list(); const entry = before.find(e => e.item === 'res:heavy')!;
    expect(h.trunks.put(h.a, h.v.plate, entry.id, 1)).toEqual({ ok: false, reason: 'full' });
    expect(h.api.of(1).list()).toEqual(before); expect(h.trunks.list(h.v.plate)).toEqual([]);
  });
  it('uses one SQL transaction for a deposit and one for a take, retaining metadata', async () => {
    const h = await setup(); h.api.of(1).add('res:object', 1, { quality: 'Rare', metadata: { tag: 'kept' } });
    await h.service.drain(1); h.trunks.open(h.a, h.v.plate);
    const entry = h.api.of(1).list().find(e => e.item === 'res:object')!; h.calls.length = 0;
    expect(h.trunks.put(h.a, h.v.plate, entry.id, 1)).toEqual({ ok: true }); await h.trunks.drain();
    const inventoryWrite = h.calls.find(c => c.sql.startsWith('DELETE FROM character_items'))!;
    const trunkWrite = h.calls.find(c => c.sql.startsWith('INSERT INTO vehicle_items'))!;
    expect(inventoryWrite.transaction).toBe(trunkWrite.transaction);
    expect(h.trunks.list(h.v.plate)[0]).toMatchObject({ metadata: { tag: 'kept' }, quality: 'Rare' });
    h.calls.length = 0; h.trunks.open(h.b, h.v.plate);
    expect(h.trunks.take(h.b, h.v.plate, h.trunks.list(h.v.plate)[0]!.id, 1)).toEqual({ ok: true });
    await h.trunks.drain();
    expect(h.calls.find(c => c.sql.startsWith('INSERT INTO character_items'))?.transaction)
      .toBe(h.calls.find(c => c.sql.startsWith('DELETE FROM vehicle_items'))?.transaction);
    expect(h.api.of(2).list()[0]).toMatchObject({ metadata: { tag: 'kept' }, quality: 'Rare' });
  });
  it('allows only one concurrent take of the last item', async () => {
    const h = await setup(); expect(h.trunks.add(h.v.plate, 'cash', 1)).toEqual({ ok: true }); await h.trunks.drain();
    h.trunks.open(h.a, h.v.plate); h.trunks.open(h.b, h.v.plate); const id = h.trunks.list(h.v.plate)[0]!.id;
    const results = [h.trunks.take(h.a, h.v.plate, id, 1), h.trunks.take(h.b, h.v.plate, id, 1)];
    expect(results.filter(r => r.ok)).toHaveLength(1); await h.trunks.drain();
    expect(h.trunks.list(h.v.plate)).toEqual([]); expect(h.api.of(1).count('cash') + h.api.of(2).count('cash')).toBe(1);
  });
  it.each(['put', 'take'] as const)('restores both sides when a %s transaction fails', async action => {
    const h = await setup();
    h.api.of(1).add('cash', 5); await h.service.drain(1);
    h.trunks.add(h.v.plate, 'cash', 5); await h.trunks.drain(); h.trunks.open(h.a, h.v.plate);
    const before = [h.api.of(1).list(), h.trunks.list(h.v.plate)];
    h.state.beforeExecute = async () => { throw new Error('offline'); };
    const id = action === 'put' ? before[0].find(e => e.item === 'cash')!.id : before[1][0]!.id;
    expect(h.trunks[action](h.a, h.v.plate, id, 2)).toEqual({ ok: true });
    await h.trunks.drain();
    expect([h.api.of(1).list(), h.trunks.list(h.v.plate)]).toEqual(before);
  });
  it('requires a current open session, proximity, dimension and lock access on every operation', async () => {
    const h = await setup(); h.trunks.add(h.v.plate, 'cash', 2); await h.trunks.drain(); const id = h.trunks.list(h.v.plate)[0]!.id;
    expect(h.trunks.take(h.b, h.v.plate, id, 1)).toEqual({ ok: false, reason: 'denied' });
    expect(h.trunks.open(h.b, h.v.plate).ok).toBe(true);
    await h.vehicles.setLocked(h.v.plate, true);
    expect(h.trunks.take(h.b, h.v.plate, id, 1)).toEqual({ ok: false, reason: 'denied' });
    expect(h.trunks.open(h.b, h.v.plate)).toEqual({ ok: false, reason: 'denied' });
    expect(h.trunks.open(h.a, h.v.plate).ok).toBe(true);
    h.positions.set(1, { ...pose, x: 100 }); expect(h.trunks.take(h.a, h.v.plate, id, 1).ok).toBe(false);
    h.positions.set(1, { ...pose, dimension: 1 }); expect(h.trunks.open(h.a, h.v.plate).ok).toBe(false);
    h.positions.set(1, pose); await h.vehicles.setLocation(h.v.plate, { location: 'destroyed' });
    expect(h.trunks.open(h.a, h.v.plate)).toEqual({ ok: false, reason: 'denied' });
  });
  it('refuses duplicate chips after deposit and pickup, retaining the trunk chip', async () => {
    const h = await setup(); await h.vehicles.issueChip(h.v.plate, 2, 'copy'); await h.service.drain(2);
    h.trunks.open(h.a, h.v.plate); const chip = h.api.of(1).list()[0]!;
    expect(h.trunks.put(h.a, h.v.plate, chip.id, 1)).toEqual({ ok: true }); await h.trunks.drain();
    h.trunks.open(h.b, h.v.plate); const before = h.trunks.list(h.v.plate);
    expect(h.trunks.take(h.b, h.v.plate, before[0]!.id, 1)).toEqual({ ok: false, reason: 'duplicate' });
    expect(h.trunks.list(h.v.plate)).toEqual(before);
    h.trunks.close(h.b); expect(h.trunks.take(h.b, h.v.plate, before[0]!.id, 1).ok).toBe(false);
  });
  it('reserves an uncommitted deposit against other players and rolls it back on failure', async () => {
    const h = await setup(); h.api.of(1).add('cash', 2); await h.service.drain(1);
    let release!: () => void; const gate = new Promise<void>(done => { release = done; });
    h.state.beforeExecute = async () => { await gate; throw new Error('offline'); };
    h.trunks.open(h.a, h.v.plate); h.trunks.open(h.b, h.v.plate);
    expect(h.trunks.put(h.a, h.v.plate, h.api.of(1).list().find(e => e.item === 'cash')!.id, 2).ok).toBe(true);
    expect(h.trunks.take(h.b, h.v.plate, h.trunks.list(h.v.plate)[0]!.id, 2)).toEqual({ ok: false, reason: 'busy' });
    release(); await h.trunks.drain(); expect(h.trunks.list(h.v.plate)).toEqual([]); expect(h.api.of(1).count('cash')).toBe(2);
  });
});
