import { describe, expect, it, vi } from 'vitest';
import { createAdminJobs } from '../../src/admin/jobs';
import { createBills } from '../../src/jobs/bills';
import { harness } from '../jobs/harness';

async function setup(permitted = true) {
  const h = await harness();
  const bills = createBills({ db: h.db, jobs: h.jobs, money: h.money, config: h.config, now: () => new Date(0), log: h.log });
  const admin = { id: 10, accountId: 1, locale: 'fr' } as never;
  const setDevice = vi.fn(async (pos: { x: number; y: number; z: number }, change: { role: string }) => ({ id: 'device:1', ...pos, ...change }));
  const act = vi.fn(async () => ({ ok: true as const }));
  const a = createAdminJobs({
    allowed: (id, permission) => (permitted && id === 10 && permission === 'jobs' ? admin : undefined),
    jobs: h.jobs, bills, money: h.money,
    machines: { all: () => [], get: () => undefined, setDevice: setDevice as never, removeDevice: vi.fn() },
    interactions: { act },
    pose: () => ({ position: { x: 0, y: 0, z: 0 }, dimension: 0 }),
    character: id => (id === 10 ? 1 : id === 20 ? 2 : undefined),
    online: () => true,
    names: async ids => new Map(ids.map(i => [i, `Perso ${i}`])),
    exist: async ids => new Set(ids.filter(i => i <= 4)),
    t: (_l, key) => key, log: vi.fn(),
  });
  return { ...h, a, setDevice, act };
}
const grade = (rank: number, rights: string[] = []) => ({ rank, name: `G${rank}`, salary: 100 * rank, rights });

describe('admin jobs', () => {
  it('refuses without the jobs permission', async () => {
    const h = await setup(false);
    expect(await h.a.execute(10, { action: 'jobs.orgs.list' })).toMatchObject({ ok: false, reason: 'forbidden' });
    expect(await h.a.command(10, 'rpjob', ['20', '1', '0'])).toBe('jobs.admin.forbidden');
  });

  it('creating a company opens its account', async () => {
    const h = await setup();
    const r = await h.a.execute(10, { action: 'jobs.orgs.create', kind: 'company', name: 'Arasaka', authority: false, grades: [grade(0), grade(1)] });
    expect(r.ok).toBe(true);
    const org = h.jobs.org(r.orgId!)!;
    expect(org.accountNumber).toMatch(/^MB-/);
    expect(h.money.byNumber(org.accountNumber!)?.kind).toBe('company');
  });

  it('removing an occupied grade is refused', async () => {
    const h = await setup();
    await h.jobs.join(2, 1); await h.jobs.setBoss(2, 1);
    const r = await h.a.execute(10, { action: 'jobs.grades.set', orgId: 2, grades: [grade(0), grade(1)] });
    expect(r).toMatchObject({ ok: false, reason: 'rankTooHigh' });
  });

  it('members.boss demotes the old boss; rpjob at the top rank does the same', async () => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.jobs.setBoss(1, 1);
    await h.jobs.join(1, 2);
    expect(await h.a.execute(10, { action: 'jobs.members.boss', orgId: 1, characterId: 2 })).toEqual({ ok: true });
    const rank = (c: number) => h.jobs.members(1).find(m => m.characterId === c)!.rank;
    expect([rank(2), rank(1)]).toEqual([4, 3]);
    expect(await h.a.command(10, 'rpjob', ['10', '1', '4'])).toBe('jobs.admin.done');
    expect([rank(1), rank(2)]).toEqual([4, 3]);
  });

  it('rpjob on a player without a character answers a message; rpjob joins at a rank', async () => {
    const h = await setup();
    expect(await h.a.command(10, 'rpjob', ['99', '1', '0'])).toBe('jobs.admin.noCharacter');
    expect(await h.a.command(10, 'rpjob', ['x'])).toBe('jobs.admin.usageJob');
    expect(await h.a.command(10, 'rpjob', ['20', '2', '1'])).toBe('jobs.admin.done');
    expect(h.jobs.members(2)).toMatchObject([{ characterId: 2, rank: 1 }]);
  });

  it('a terminal is made only near the admin; rpjobtest sends the admin its own proposal', async () => {
    const h = await setup();
    expect(await h.a.execute(10, { action: 'jobs.terminals.make', role: 'agency', position: { x: 50, y: 0, z: 0 } })).toMatchObject({ ok: false, reason: 'tooFar' });
    expect(await h.a.execute(10, { action: 'jobs.terminals.make', role: 'org', orgId: 1, position: { x: 1, y: 1, z: 0 } })).toEqual({ ok: true });
    expect(h.setDevice).toHaveBeenCalledWith({ x: 1, y: 1, z: 0 }, { role: 'org', organizationId: 1 }, 1);
    expect(await h.a.command(10, 'rpjobtest', ['fine', '1'])).toBe('jobs.admin.done');
    expect(h.act).toHaveBeenCalledWith(10, { targetId: 10, kind: 'fine', orgId: 1, amount: 100, reason: 'Test' }, true);
  });
});
