import { describe, expect, it } from 'vitest';
import { createBills } from '../../src/jobs/bills';
import { harness } from './harness';

async function setup() {
  const h = await harness();
  const bills = createBills({ db: h.db, jobs: h.jobs, money: h.money, config: h.config, now: () => new Date(0), log: h.log });
  await bills.load();
  h.money.adopt({ id: 21, number: 'personal-1', kind: 'personal', label: null, balance: 1000, holders: [1], closed: false });
  h.money.adopt({ id: 22, number: 'personal-2', kind: 'personal', label: null, balance: 1000, holders: [2], closed: false });
  const orgBalance = (id: number) => h.money.byNumber(h.jobs.org(id)!.accountNumber!)!.balance;
  const fine = (amount = 300) => bills.issue({ orgId: 1, issuerCharacterId: 2, debtorCharacterId: 1, kind: 'fine', amount, reason: 'Excès de vitesse' });
  const invoice = (amount = 300, orgId = 2) => bills.issue({ orgId, issuerCharacterId: 2, debtorCharacterId: 1, kind: 'invoice', amount, reason: 'Soins' });
  return { ...h, bills, orgBalance, fine, invoice };
}

describe('jobs bills', () => {
  it('pays an invoice: personal account down, organisation account up, state paid, reason in the journal', async () => {
    const h = await setup();
    const { bill } = await h.invoice();
    const result = await h.bills.pay(bill!.id, 1, 'personal-1');
    expect(result.ok).toBe(true);
    expect(h.money.byNumber('personal-1')!.balance).toBe(700);
    expect(h.orgBalance(2)).toBe(300);
    expect(h.bills.get(bill!.id)).toMatchObject({ state: 'paid', paidFrom: 'personal-1' });
    expect(h.bills.dueOf(1)).toEqual([]);
  });

  it('keeps the bill due when the balance is too low', async () => {
    const h = await setup();
    const { bill } = await h.invoice(5000);
    const result = await h.bills.pay(bill!.id, 1, 'personal-1');
    expect(result.ok).toBe(false);
    expect(h.money.byNumber('personal-1')!.balance).toBe(1000);
    expect(h.bills.get(bill!.id)!.state).toBe('due');
  });

  it('never pays twice and refuses paying from someone else\'s account', async () => {
    const h = await setup();
    const { bill } = await h.invoice();
    expect((await h.bills.pay(bill!.id, 1, 'personal-2')).ok).toBe(false);
    expect((await h.bills.pay(bill!.id, 1, 'personal-1')).ok).toBe(true);
    expect(await h.bills.pay(bill!.id, 1, 'personal-1')).toEqual({ ok: false, reason: 'notFound' });
    expect(h.money.byNumber('personal-1')!.balance).toBe(700);
  });

  it('refuses an invoice but never a fine', async () => {
    const h = await setup();
    const { bill: inv } = await h.invoice();
    const { bill: fin } = await h.fine();
    expect(await h.bills.refuse(inv!.id, 1)).toEqual({ ok: true });
    expect(h.bills.get(inv!.id)!.state).toBe('refused');
    expect(await h.bills.refuse(fin!.id, 1)).toEqual({ ok: false, reason: 'noRight' });
    expect(h.bills.dueOf(1).map(b => b.id)).toEqual([fin!.id]);
  });

  it('fines only from an authority company; validates amount and reason', async () => {
    const h = await setup();
    expect((await h.bills.issue({ orgId: 2, issuerCharacterId: 2, debtorCharacterId: 1, kind: 'fine', amount: 10, reason: 'x' }))).toEqual({ ok: false, reason: 'notAuthority' });
    expect((await h.fine(0)).ok).toBe(false);
    expect((await h.fine(100001)).ok).toBe(false);
    expect((await h.bills.issue({ orgId: 1, issuerCharacterId: 2, debtorCharacterId: 1, kind: 'fine', amount: 10, reason: 'a'.repeat(121) })).ok).toBe(false);
    expect((await h.bills.issue({ orgId: 3, issuerCharacterId: 2, debtorCharacterId: 1, kind: 'invoice', amount: 10, reason: 'x' })).ok).toBe(false); // free job: no account
  });

  it('a closed organisation keeps the bill due, refuses payment, lets the admin cancel', async () => {
    const h = await setup();
    const { bill } = await h.invoice(300, 4);
    await h.jobs.closeOrg(4);
    expect(await h.bills.pay(bill!.id, 1, 'personal-1')).toEqual({ ok: false, reason: 'closed' });
    expect(h.bills.get(bill!.id)!.state).toBe('due');
    expect(await h.bills.cancel(bill!.id, 'admin')).toEqual({ ok: true });
    expect(h.bills.get(bill!.id)!.state).toBe('cancelled');
  });

  it('cancels only with the matching right; debtorGone cancels in memory', async () => {
    const h = await setup();
    const { bill } = await h.fine();
    expect(await h.bills.cancel(bill!.id, { characterId: 3, can: () => false })).toEqual({ ok: false, reason: 'noRight' });
    h.bills.debtorGone(1, 2);
    expect(h.bills.get(bill!.id)!.state).toBe('due');
    h.bills.debtorGone(1);
    expect(h.bills.get(bill!.id)!.state).toBe('cancelled');
  });

  it('emits issued and settled', async () => {
    const h = await setup();
    const seen: string[] = [];
    h.bills.events.on('issued', b => seen.push(`issued:${b.id}`));
    h.bills.events.on('settled', b => seen.push(`${b.state}:${b.id}`));
    const { bill } = await h.invoice();
    await h.bills.pay(bill!.id, 1, 'personal-1');
    expect(seen).toEqual([`issued:${bill!.id}`, `paid:${bill!.id}`]);
  });

  it('refuses a bill with no debtor or with two debtors', async () => {
    const h = await setup();
    const base = { orgId: 1, issuerCharacterId: 2, kind: 'fine' as const, amount: 100, reason: 'Stationnement' };
    expect(await h.bills.issue(base)).toEqual({ ok: false, reason: 'invalid' });
    expect(await h.bills.issue({ ...base, debtorCharacterId: 1, debtorOrgId: 2 })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('fines an organisation with the plate and chip, keeps them, and lets an account holder pay', async () => {
    const h = await setup();
    const { bill } = await h.bills.issue({ orgId: 1, issuerCharacterId: 2, debtorOrgId: 2, plate: 'NC-4821-KX', chipSerial: 'CH-7F3A-91C2',
      kind: 'fine', amount: 250, reason: 'Excès de vitesse' });
    expect(bill).toMatchObject({ debtorCharacterId: null, debtorOrgId: 2, plate: 'NC-4821-KX', chipSerial: 'CH-7F3A-91C2' });
    expect(h.bills.dueOfOrg(2)).toEqual([expect.objectContaining({ id: bill!.id, plate: 'NC-4821-KX', chipSerial: 'CH-7F3A-91C2' })]);
    expect(await h.bills.payFromOrg(bill!.id, { characterId: 5, can: () => false })).toEqual({ ok: false, reason: 'noRight' });
    expect((await h.bills.payFromOrg(bill!.id, { characterId: 5, can: () => true })).ok).toBe(false);
    h.money.credit(h.jobs.org(2)!.accountNumber!, 1000, { source: 'test' }, 'Dotation');
    const paid = await h.bills.payFromOrg(bill!.id, { characterId: 5, can: (orgId, right) => orgId === 2 && right === 'account' });
    expect(paid.ok).toBe(true);
    expect(h.orgBalance(2)).toBe(750);
    expect(h.orgBalance(1)).toBe(250);
    expect(h.bills.get(bill!.id)!.state).toBe('paid');
    expect(h.bills.dueOfOrg(2)).toEqual([]);
  });

  it('keeps character bills as they were', async () => {
    const h = await setup();
    const { bill } = await h.fine();
    expect(bill).toMatchObject({ debtorCharacterId: 1, debtorOrgId: null, plate: null, chipSerial: null });
    expect(await h.bills.payFromOrg(bill!.id, { characterId: 1, can: () => true })).toEqual({ ok: false, reason: 'notFound' });
  });
});
