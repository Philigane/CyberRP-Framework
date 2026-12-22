import { describe, expect, it, vi } from 'vitest';
import { createPayroll } from '../../src/jobs/payroll';
import { harness } from './harness';

const minute = 60_000;
async function setup() {
  const h = await harness();
  let now = 0;
  const online = new Set([1, 2]);
  const notify = vi.fn();
  const payroll = createPayroll({ jobs: h.jobs, money: h.money, config: h.config, now: () => now,
    online: () => [...online], notify, log: h.log });
  for (const id of [1, 2]) h.money.adopt({ id: 10 + id, number: `personal-${id}`, kind: 'personal', label: null, balance: 0, holders: [id], closed: false });
  h.money.credit(h.jobs.org(1)!.accountNumber!, 10000, { source: 'test' }, 'fund payroll');
  async function employ(id = 1, org = 1, rank = 1) {
    await h.jobs.join(org, id);
    if (rank) await h.jobs.setRank(org, id, rank, 'admin');
    h.jobs.setDuty(id, org, true);
  }
  const advance = (minutes: number, tick = true) => { now += minutes * minute; if (tick) payroll.tick(); };
  return { ...h, payroll, online, notify, advance, employ, balance: (id = 1) => h.money.byNumber(`personal-${id}`)!.balance };
}

describe('jobs payroll', () => {
  it('pays nothing at 29 minutes, then the grade salary at 30, once', async () => {
    const h = await setup(); await h.employ();
    h.advance(29); expect(h.balance()).toBe(0);
    h.advance(1); expect(h.balance()).toBe(600);
    h.payroll.tick(); expect(h.balance()).toBe(600);
    expect(h.notify).toHaveBeenCalledWith(1, 'jobs.pay.paid', { org: 'NCPD', amount: 600 });
    await h.money.drain();
    expect(h.calls).toContainEqual(expect.objectContaining({ sql: expect.stringContaining('INSERT INTO bank_transactions'), params: expect.arrayContaining(['payroll', 'Paie NCPD', -600]) }));
  });
  it('excludes off-duty time including transitions between timer ticks', async () => {
    const h = await setup(); await h.employ();
    h.advance(10, false); h.jobs.setDuty(1, 1, false);
    h.advance(20, false); h.jobs.setDuty(1, 1, true);
    h.advance(19); expect(h.balance()).toBe(0);
    h.advance(1); expect(h.balance()).toBe(600);
  });
  it('pays two concurrent jobs at 100 and 50 percent, free jobs by server credit', async () => {
    const h = await setup(); await h.employ(); await h.employ(1, 3, 0);
    h.advance(30);
    expect(h.balance()).toBe(725);
    expect(h.notify).toHaveBeenCalledWith(1, 'jobs.pay.paid', { org: 'Taxi Delamain', amount: 125 });
    await h.money.drain();
    expect(h.calls).toContainEqual(expect.objectContaining({ params: expect.arrayContaining(['admin_credit', 'payroll', 'Paie Taxi Delamain', 125]) }));
  });
  it('uses job order even when the principal job is off duty and rounds down', async () => {
    const h = await setup(); await h.employ(); await h.employ(1, 3, 0);
    await h.jobs.setGrades(3, [{ rank: 0, name: 'Driver', salary: 333, rights: [] }]);
    h.jobs.setDuty(1, 1, false);
    h.advance(30); expect(h.balance()).toBe(166);
  });
  it('pays one of two employees from 700, notifies the other, never overdraws, and discards the missed interval', async () => {
    const h = await setup(); await h.employ(1); await h.employ(2);
    const number = h.jobs.org(1)!.accountNumber!;
    h.money.debit(number, 9300, { source: 'test' }, 'leave 700');
    h.advance(30);
    expect(h.balance(1)).toBe(600); expect(h.balance(2)).toBe(0);
    expect(h.money.byNumber(number)?.balance).toBe(100);
    expect(h.notify).toHaveBeenCalledWith(2, 'jobs.pay.missed', { org: 'NCPD', amount: 600 });
    expect(h.log).toHaveBeenCalledWith(expect.stringContaining('jobs.pay.missed'));
    h.money.credit(number, 600, { source: 'test' }, 'refill');
    h.advance(1); expect(h.balance(2)).toBe(0);
  });
  it('without a personal account moves nothing and logs/notifies noAccount', async () => {
    const h = await setup(); await h.employ();
    h.money.adopt({ ...h.money.byNumber('personal-1')!, closed: true });
    h.advance(30);
    expect(h.balance()).toBe(0);
    expect(h.money.byNumber(h.jobs.org(1)!.accountNumber!)?.balance).toBe(10000);
    expect(h.notify).toHaveBeenCalledWith(1, 'jobs.pay.noAccount', { org: 'NCPD', amount: 600 });
    expect(h.log).toHaveBeenCalledWith(expect.stringContaining('jobs.pay.noAccount'));
  });
  it('reset discards unpaid time on disconnect and never counts offline time', async () => {
    const h = await setup(); await h.employ();
    h.advance(29); h.online.delete(1); h.jobs.playerDropped(1); h.payroll.reset(1);
    h.advance(60); h.online.add(1); h.jobs.playerLoaded(1); h.jobs.setDuty(1, 1, true);
    h.advance(1); expect(h.balance()).toBe(0);
    h.advance(29); expect(h.balance()).toBe(600);
  });
  it('never pays a faction', async () => {
    const h = await setup(); await h.jobs.join(4, 1); await h.jobs.setBoss(4, 1);
    h.advance(300);
    expect(h.balance()).toBe(0); expect(h.notify).not.toHaveBeenCalled();
  });
  it('chooses the oldest open personal account by opening id, ignoring random account number and companies', async () => {
    const h = await setup(); await h.employ();
    h.money.adopt({ id: 8, number: 'MB-9999-9999', kind: 'personal', label: null, balance: 0, holders: [1], closed: false });
    h.money.adopt({ id: 7, number: 'MB-0000-0001', kind: 'company', label: 'Company', balance: 0, holders: [1], closed: false });
    h.advance(30);
    expect(h.money.byNumber('MB-9999-9999')?.balance).toBe(600);
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(0); expect(h.balance()).toBe(0);
  });
  it('loses the old membership clock on leaving and rejoining', async () => {
    const h = await setup(); await h.employ(); h.advance(29);
    await h.jobs.remove(1, 1, 'self'); await h.employ();
    h.advance(1); expect(h.balance()).toBe(0);
    h.advance(29); expect(h.balance()).toBe(600);
  });
  it('supports translated journal reasons and ignores zero salary', async () => {
    const h = await harness(); let now = 0;
    h.money.adopt({ id: 8, number: 'personal', kind: 'personal', label: null, balance: 0, holders: [1], closed: false });
    const notify = vi.fn();
    const payroll = createPayroll({ jobs: h.jobs, money: h.money, config: h.config, now: () => now,
      online: () => [1], notify, t: (_id, _key, vars) => `Salary ${vars.org}`, log: h.log });
    await h.jobs.join(3, 1); h.jobs.setDuty(1, 3, true);
    now = 30 * minute; payroll.tick(); await h.money.drain();
    expect(h.calls).toContainEqual(expect.objectContaining({ params: expect.arrayContaining(['Salary Taxi Delamain', 'payroll']) }));
    await h.jobs.setGrades(3, [{ rank: 0, name: 'Driver', salary: 0, rights: [] }]);
    notify.mockClear(); now += 30 * minute; payroll.tick();
    expect(h.money.byNumber('personal')?.balance).toBe(250);
    expect(notify).not.toHaveBeenCalled();
  });
});
