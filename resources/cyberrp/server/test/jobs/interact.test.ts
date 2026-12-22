import { describe, expect, it, vi } from 'vitest';
import { createBills } from '../../src/jobs/bills';
import { createInteractions, pickTarget, type Vec3 } from '../../src/jobs/interact';
import { harness } from './harness';

const at = (x: number, y = 0, z = 0): Vec3 => ({ x, y, z });

describe('pickTarget', () => {
  const ahead = { x: 1, y: 0, z: 0 };
  it('chooses the closest candidate in the cone', () => {
    expect(pickTarget(at(0), ahead, [{ id: 1, position: at(2.5) }, { id: 2, position: at(1.5, 0.3) }], 3)).toBe(2);
  });
  it('ignores what is behind, beyond 3 m or outside 30 degrees', () => {
    expect(pickTarget(at(0), ahead, [{ id: 1, position: at(-1) }, { id: 2, position: at(3.5) }, { id: 3, position: at(1, 1) }], 3)).toBeUndefined();
  });
});

async function setup() {
  const h = await harness();
  let now = 0;
  const bills = createBills({ db: h.db, jobs: h.jobs, money: h.money, config: h.config, now: () => new Date(now), log: h.log });
  const positions = new Map<number, Vec3>([[10, at(0)], [20, at(1.5)]]);
  const characters = new Map<number, number>([[10, 1], [20, 2]]);
  const send = vi.fn();
  const ix = createInteractions({
    jobs: h.jobs, bills,
    players: { ids: () => [...characters.keys()], characterId: id => characters.get(id), name: id => `Perso ${id}`, position: id => positions.get(id) },
    config: h.config, now: () => now, send, log: h.log,
  });
  h.money.adopt({ id: 22, number: 'personal-2', kind: 'personal', label: null, balance: 1000, holders: [2], closed: false });
  // Character 1 is NCPD's boss: every right.
  await h.jobs.join(1, 1); await h.jobs.setBoss(1, 1);
  return { ...h, bills, ix, send, positions, characters, advance: (s: number) => { now += s * 1000; ix.tick(); } };
}
const ahead = { x: 1, y: 0, z: 0 };

describe('face-to-face interactions', () => {
  it('shows nothing off duty for a company, every allowed action on duty', async () => {
    const h = await setup();
    expect(h.ix.menu(10, at(0), ahead)).toBeNull();
    h.jobs.setDuty(1, 1, true);
    const menu = h.ix.menu(10, at(0), ahead)!;
    expect(menu.targetId).toBe(20);
    expect(menu.actions.map(a => a.kind)).toEqual(['recruit', 'invoice', 'fine']);
  });

  it('a faction member acts without duty but never fines', async () => {
    const h = await setup();
    await h.jobs.join(4, 1); await h.jobs.setBoss(4, 1);
    const kinds = h.ix.menu(10, at(0), ahead)!.actions.filter(a => a.orgId === 4).map(a => a.kind);
    expect(kinds).toEqual(['recruit', 'invoice']);
  });

  it('recruits once on a double accept', async () => {
    const h = await setup(); h.jobs.setDuty(1, 1, true);
    expect(await h.ix.act(10, { targetId: 20, kind: 'recruit', orgId: 1 })).toEqual({ ok: true });
    const p = h.send.mock.calls.at(-1)![1];
    expect(p).toMatchObject({ kind: 'recruit', orgName: 'NCPD' });
    expect(p).not.toHaveProperty('fromPlayer');
    expect((await h.ix.answer(20, p.id, 'accept')).ok).toBe(true);
    expect((await h.ix.answer(20, p.id, 'accept')).ok).toBe(false);
    expect(h.jobs.membershipsOf(2).filter(m => m.orgId === 1)).toHaveLength(1);
  });

  it('pays a fine once; a fine cannot be refused away', async () => {
    const h = await setup(); h.jobs.setDuty(1, 1, true);
    await h.ix.act(10, { targetId: 20, kind: 'fine', orgId: 1, amount: 200, reason: 'Stationnement' });
    const p = h.send.mock.calls.at(-1)![1];
    expect(await h.ix.answer(20, p.id, 'refuse')).toEqual({ ok: true });
    expect(h.bills.dueOf(2)).toHaveLength(1);
    await h.ix.act(10, { targetId: 20, kind: 'fine', orgId: 1, amount: 100, reason: 'Bruit' });
    const q = h.send.mock.calls.at(-1)![1];
    expect((await h.ix.answer(20, q.id, 'accept', 'personal-2')).ok).toBe(true);
    expect((await h.ix.answer(20, q.id, 'accept', 'personal-2')).ok).toBe(false);
    expect(h.money.byNumber('personal-2')!.balance).toBe(900);
  });

  it('expired: the recruitment lapses, the invoice stays due', async () => {
    const h = await setup(); h.jobs.setDuty(1, 1, true);
    await h.ix.act(10, { targetId: 20, kind: 'recruit', orgId: 1 });
    h.advance(31);
    expect(h.send).toHaveBeenLastCalledWith(20, null);
    await h.ix.act(10, { targetId: 20, kind: 'invoice', orgId: 1, amount: 50, reason: 'Course' });
    const p = h.send.mock.calls.at(-1)![1];
    h.advance(31);
    expect(await h.ix.answer(20, p.id, 'accept', 'personal-2')).toEqual({ ok: false, reason: 'notFound' });
    expect(h.bills.dueOf(2)).toHaveLength(1);
  });

  it('a target who left range or disconnected gets nothing', async () => {
    const h = await setup(); h.jobs.setDuty(1, 1, true);
    h.positions.set(20, at(10));
    expect(await h.ix.act(10, { targetId: 20, kind: 'recruit', orgId: 1 })).toEqual({ ok: false, reason: 'notFound' });
    h.positions.set(20, at(1.5));
    await h.ix.act(10, { targetId: 20, kind: 'recruit', orgId: 1 });
    h.ix.drop(20);
    expect(h.ix.pendingOf(20)).toBeUndefined();
  });

  it('addresses oneself only in self test', async () => {
    const h = await setup(); h.jobs.setDuty(1, 1, true);
    expect((await h.ix.act(10, { targetId: 10, kind: 'invoice', orgId: 1, amount: 5, reason: 'x' })).ok).toBe(false);
    expect((await h.ix.act(10, { targetId: 10, kind: 'invoice', orgId: 1, amount: 5, reason: 'x' }, true)).ok).toBe(true);
  });
});
