import { describe, expect, it, vi } from 'vitest';
import { createBills } from '../../src/jobs/bills';
import { createJobsRpc } from '../../src/jobs/rpc';
import { harness } from './harness';

async function setup() {
  const h = await harness();
  const bills = createBills({ db: h.db, jobs: h.jobs, money: h.money, config: h.config, now: () => new Date(1000), log: h.log });
  const interactions = { menu: vi.fn(() => null), act: vi.fn(), answer: vi.fn() };
  const rpc = createJobsRpc({
    jobs: h.jobs, bills, money: h.money, interactions,
    characterId: id => (id === 10 ? 1 : id === 20 ? 2 : undefined),
    onlineName: c => (c === 1 ? 'Jackie Welles' : undefined),
  });
  return { ...h, rpc, bills };
}

describe('jobs rpc', () => {
  it('the panel lists memberships, jobs before factions, with leave, order and online members', async () => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.jobs.setBoss(1, 1);
    await h.jobs.join(3, 1); await h.jobs.join(4, 1);
    const p = h.rpc.panel(10);
    expect(p.orgs.map(o => [o.name, o.canLeave, o.first, o.last])).toEqual([
      ['NCPD', false, true, false], ['Taxi Delamain', true, false, true], ['Tyger Claws', true, true, true],
    ]);
    expect(p.orgs[0]!.online).toEqual([{ name: 'Jackie Welles', grade: '4', onDuty: false }]);
    expect(h.rpc.panel(99)).toEqual({ orgs: [], bills: [], accounts: [] });
  });

  it('order and leave act as the caller; an unknown player gets notFound', async () => {
    const h = await setup();
    await h.jobs.join(3, 1); await h.jobs.join(2, 1);
    expect('duty' in h.rpc).toBe(false);
    h.jobs.setDuty(1, 3, true);
    expect(h.jobs.isOnDuty(1, 3)).toBe(true);
    expect(await h.rpc.order(10, { orgId: 2, dir: 'up' })).toEqual({ ok: true });
    expect(h.rpc.panel(10).orgs.map(o => o.name)).toEqual(['Trauma Team', 'Taxi Delamain']);
    expect(await h.rpc.order(10, { orgId: 2, dir: 'up' })).toEqual({ ok: false, reason: 'notFound' });
    expect(await h.rpc.leave(10, { orgId: 3 })).toEqual({ ok: true });
    expect(await h.rpc.order(99, { orgId: 3, dir: 'up' })).toEqual({ ok: false, reason: 'notFound' });
  });

  it('a proposal view keeps the bill id on the server', async () => {
    const h = await setup();
    const v = h.rpc.proposalView(20, { id: 5, kind: 'fine', orgName: 'NCPD', amount: 90, reason: 'x', billId: 7, expiresAt: 1 });
    expect(v).not.toHaveProperty('billId');
    expect(v).toMatchObject({ id: 5, accounts: [] });
  });
});
