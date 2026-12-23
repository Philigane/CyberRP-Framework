import { describe, expect, it, vi } from 'vitest';
import { harness } from './harness';
import { createJobsService } from '../../src/jobs/service';

describe('jobs service', () => {
  it('opens the three example accounts holderless, once per load and restart', async () => {
    const h = await harness();
    expect(h.jobs.orgs().filter(o => o.accountNumber)).toHaveLength(3);
    for (const o of h.jobs.orgs()) {
      if (o.accountNumber) expect(h.money.byNumber(o.accountNumber)).toMatchObject({ holders: [], closed: false, label: o.name });
      h.seeds.find(s => s.id === o.id)!.accountNumber = o.accountNumber;
    }
    await h.jobs.load();
    const restarted = createJobsService({ db: h.db, money: h.money, config: h.config, log: h.log });
    await restarted.load();
    expect(restarted.orgs()).toEqual(h.jobs.orgs());
    expect(h.calls.filter(c => c.sql.startsWith('INSERT INTO bank_accounts'))).toHaveLength(3);
  });
  it('updates holders on join, rank, removal and lost grade rights; keeps an empty account open', async () => {
    const { jobs, money } = await harness();
    expect(await jobs.join(1, 1)).toEqual({ ok: true });
    expect(await jobs.setRank(1, 1, 3, 'admin')).toEqual({ ok: true });
    const number = jobs.org(1)!.accountNumber!;
    expect(money.accountsOf(1).map(a => a.number)).toContain(number);
    const grades = jobs.org(1)!.grades.map(g => ({ ...g, rights: [] }));
    expect(await jobs.setGrades(1, grades)).toEqual({ ok: true });
    expect(money.byNumber(number)?.holders).toEqual([]);
    await jobs.setBoss(1, 1);
    expect(money.byNumber(number)?.holders).toEqual([1]);
    expect(await jobs.remove(1, 1, 'admin')).toEqual({ ok: true });
    expect(money.byNumber(number)).toMatchObject({ holders: [], closed: false });
  });
  it('serializes competing boss assignments, demotes the previous boss and forbids boss self-removal', async () => {
    const { jobs } = await harness();
    await jobs.join(1, 1); await jobs.join(1, 2);
    await Promise.all([jobs.setBoss(1, 1), jobs.setBoss(1, 2)]);
    expect(jobs.members(1).map(m => [m.characterId, m.rank])).toEqual([[1, 3], [2, 4]]);
    expect(await jobs.remove(1, 2, 'self')).toEqual({ ok: false, reason: 'boss' });
    jobs.setDuty(2, 1, true);
    expect(await jobs.setRank(1, 2, 0, { characterId: 2 })).toEqual({ ok: false, reason: 'rankTooHigh' });
  });
  it('deletes memberships, cancels debtor dues and recalculates holders without replacing a lost boss', async () => {
    const { jobs, money, calls } = await harness();
    await jobs.join(1, 1); await jobs.join(1, 2); await jobs.setBoss(1, 1);
    await jobs.setRank(1, 2, 3, 'admin');
    await jobs.characterDeleted(1);
    expect(jobs.membershipsOf(1)).toEqual([]);
    expect(jobs.members(1).some(m => m.rank === 4)).toBe(false);
    expect(money.byNumber(jobs.org(1)!.accountNumber!)?.holders).toEqual([2]);
    jobs.setDuty(2, 1, true);
    expect(await jobs.setRank(1, 2, 4, { characterId: 2 })).toEqual({ ok: false, reason: 'rankTooHigh' });
    expect(calls).toContainEqual(expect.objectContaining({ sql: expect.stringMatching(/UPDATE bills SET state = 'cancelled'.*debtor_character_id.*state = 'due'/), params: [1] }));
  });
  it('bounds and retains announcements, newest first, with events', async () => {
    const { jobs } = await harness();
    const listener = vi.fn(); jobs.events.on('announced', listener);
    expect(await jobs.announce(1, 'admin', 'x'.repeat(281))).toEqual({ ok: false, reason: 'reason' });
    for (let n = 0; n < 101; n++) expect(await jobs.announce(1, 'admin', String(n))).toEqual({ ok: true });
    expect(jobs.announcements(1, 1000)).toHaveLength(100);
    expect(jobs.announcements(1, 1)[0]?.text).toBe('100');
    expect(jobs.announcements(1, 100).at(-1)?.text).toBe('1');
    expect(listener).toHaveBeenCalledTimes(101);
  });

  it('cancels the departing debtor dues only in that organisation, leaving issued bills intact', async () => {
    const { jobs, calls } = await harness();
    await jobs.join(1, 1);
    await jobs.remove(1, 1, 'self');
    expect(calls).toContainEqual(expect.objectContaining({
      sql: "UPDATE bills SET state = 'cancelled', settled_at = NOW() WHERE debtor_character_id = ? AND organization_id = ? AND state = 'due'",
      params: [1, 1],
    }));
  });
  it('closing an organisation cancels in the database the due bills it issued or owes', async () => {
    const { jobs, calls } = await harness();
    expect(await jobs.closeOrg(2)).toEqual({ ok: true });
    expect(calls).toContainEqual(expect.objectContaining({
      sql: "UPDATE bills SET state = 'cancelled', settled_at = NOW() WHERE (organization_id = ? OR debtor_org_id = ?) AND state = 'due'",
      params: [2, 2],
    }));
  });
  it('starts and reconnects off duty; factions have no duty; members and duty emit events', async () => {
    const { jobs } = await harness();
    const member = vi.fn(), duty = vi.fn();
    jobs.events.on('memberChanged', member); jobs.events.on('dutyChanged', duty);
    await jobs.join(1, 1); await jobs.join(4, 1);
    expect(jobs.isOnDuty(1, 1)).toBe(false);
    expect(jobs.setDuty(1, 4, true)).toEqual({ ok: false, reason: 'noRight' });
    expect(jobs.setDuty(1, 1, true)).toEqual({ ok: true });
    jobs.playerDropped(1);
    expect(jobs.isOnDuty(1, 1)).toBe(false);
    jobs.setDuty(1, 1, true); jobs.playerLoaded(1);
    expect(jobs.isOnDuty(1, 1)).toBe(false);
    expect(member).toHaveBeenCalledTimes(2);
    expect(duty).toHaveBeenCalledTimes(4);
  });
  it('joins at zero, checks caps and duplicates, reorders only the full jobs list, puts factions last', async () => {
    const { jobs, config } = await harness();
    await jobs.join(4, 1); await jobs.join(1, 1); await jobs.join(3, 1);
    expect(await jobs.join(3, 1)).toEqual({ ok: false, reason: 'alreadyMember' });
    expect(jobs.reorderJobs(1, [3, 3])).toEqual({ ok: false, reason: 'notMember' });
    expect(jobs.reorderJobs(1, [3, 1])).toEqual({ ok: true });
    expect(jobs.membershipsOf(1).map(m => m.orgId)).toEqual([3, 1, 4]);
    expect(jobs.membershipsOf(1).every(m => m.rank === 0)).toBe(true);
    config.maxJobs = 2;
    expect(await jobs.join(2, 1)).toEqual({ ok: false, reason: 'tooManyJobs' });
    // Free jobs have no boss, even with their single grade.
    expect(await jobs.join(3, 2)).toEqual({ ok: true });
    expect(await jobs.remove(3, 1, 'self')).toEqual({ ok: true });
  });
  it('checks duty, rights and hierarchy on player mutations; admin may not create two bosses', async () => {
    const { jobs } = await harness();
    await jobs.join(1, 1); await jobs.join(1, 2); await jobs.setBoss(1, 1);
    expect(await jobs.setRank(1, 2, 3, { characterId: 1 })).toEqual({ ok: false, reason: 'offDuty' });
    jobs.setDuty(1, 1, true);
    expect(await jobs.setRank(1, 2, 3, { characterId: 1 })).toEqual({ ok: true });
    expect(await jobs.setRank(1, 2, 4, 'admin')).toEqual({ ok: false, reason: 'rankTooHigh' });
    expect(await jobs.setSalary(1, 4, 5001, { characterId: 1 })).toEqual({ ok: false, reason: 'salaryTooHigh' });
    expect(await jobs.setSalary(1, 4, 5000, { characterId: 1 })).toEqual({ ok: true });
    jobs.setDuty(2, 1, true);
    expect(await jobs.remove(1, 1, { characterId: 2 })).toEqual({ ok: false, reason: 'rankTooHigh' });
    expect(await jobs.setGrades(1, jobs.org(1)!.grades.filter(g => g.rank !== 3))).toEqual({ ok: false, reason: 'rankTooHigh' });
  });
  it('creates organisations, validates grades and refuses closing a funded account', async () => {
    const { jobs, money } = await harness();
    const org = await jobs.createOrg({ kind: 'company', name: 'New', authority: false,
      grades: [0, 1].map(rank => ({ rank, name: String(rank), salary: 100, rights: [] })) });
    expect(org.accountNumber).toBeTruthy();
    money.credit(org.accountNumber!, 1, { source: 'test' }, 'fund');
    expect((await jobs.closeOrg(org.id)).ok).toBe(false);
    expect(jobs.org(org.id)?.closed).toBe(false);
    money.debit(org.accountNumber!, 1, { source: 'test' }, 'empty');
    expect(await jobs.closeOrg(org.id)).toEqual({ ok: true });
    expect(money.byNumber(org.accountNumber!)?.closed).toBe(true);
    expect(await jobs.join(org.id, 1)).toEqual({ ok: false, reason: 'closed' });
    expect(await jobs.setGrades(1, [])).toEqual({ ok: false, reason: 'rankTooHigh' });
  });
  it('does not expose mutable state and does not apply permanently refused member writes', async () => {
    const { jobs, state } = await harness();
    jobs.org(1)!.grades[0]!.salary = 99999;
    expect(jobs.org(1)!.grades[0]!.salary).toBe(400);
    let fail = true;
    state.beforeExecute = async () => { if (fail) { fail = false; throw Object.assign(new Error('foreign key'), { sqlState: '23000' }); } };
    await expect(jobs.join(1, 3)).rejects.toThrow();
    expect(jobs.membershipsOf(3)).toEqual([]);
    expect(await jobs.join(1, 3)).toEqual({ ok: true });
  });
});
