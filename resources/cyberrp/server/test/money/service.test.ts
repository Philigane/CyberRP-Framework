import { describe, expect, it, vi } from 'vitest';
import type { Db } from '../../src/db/db';
import type { Account } from '../../src/money/rules';
import { createMoneyService, type OpContext } from '../../src/money/service';
import { setup } from '../inventory/harness';
import { makeConfig } from '../session/harness';

const ctx = (fee = 0): OpContext => ({ machineId: null, source: 'cyberrp', fee });
const account = (id: number, number: string, holders: number[], balance: number, over: Partial<Account> = {}): Account =>
  ({ id, number, kind: 'personal', label: null, balance, holders, closed: false, ...over });
const isBank = (sql: string) => sql.includes('bank_');
const fkError = () => Object.assign(new Error('a foreign key constraint fails'),
  { sqlState: '23000', errno: 1452, code: 'ER_NO_REFERENCED_ROW_2', fatal: false });
/** The next money-queue statement fails for good, once. */
function failNextBankWrite(state: { beforeExecute: () => Promise<void> }) {
  let armed = true;
  state.beforeExecute = async () => { if (armed) { armed = false; throw fkError(); } };
}

async function harness(opts: { feeAccount?: string; startingBalance?: number; characters?: number[] } = {}) {
  const h = await setup();
  const db: Db = {
    ...h.db,
    async query<T>(sql: string, params: unknown[] = []) {
      if (sql.includes('FROM characters')) {
        return (opts.characters ?? []).filter(id => !params.length || params.includes(id)).map(id => ({ id })) as T[];
      }
      if (isBank(sql)) return [] as T[];
      return h.db.query<T>(sql, params);
    },
  };
  const config = { ...makeConfig().money, feeAccount: opts.feeAccount ?? null, startingBalance: opts.startingBalance ?? 0 };
  const log = vi.fn();
  const money = createMoneyService({ db, inventory: h.service, players: h.players, emitter: h.emitter,
    config, inventoryConfig: h.config, log });
  const bankCalls = () => h.calls.filter(c => isBank(c.sql));
  return { ...h, money, bankCalls, log };
}

describe('money service', () => {
  it('withdraw lowers the balance, hands cash and writes the bank rows with the inventory write', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    expect(h.money.withdraw(1, 'MB-0000-0001', 40, ctx())).toEqual({ ok: true, balance: 60 });
    expect(h.api.of(1).count('cash')).toBe(40);
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(60);
    await h.service.drain(1);
    const items = h.calls.find(c => c.sql.startsWith('INSERT INTO character_items'))!;
    const bank = h.bankCalls();
    expect(bank.map(c => c.sql.split(' ').slice(0, 3).join(' '))).toEqual(['UPDATE bank_accounts SET', 'INSERT INTO bank_transactions']);
    expect(bank[0]!.params).toEqual([-40, 7]);
    expect(bank[1]!.params).toEqual(expect.arrayContaining([7, 'withdraw', -40, 60]));
    for (const c of bank) expect(c.transaction).toBe(items.transaction);
  });

  it('a too heavy withdrawal is refused and changes nothing', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 20_000_000));
    expect(h.money.withdraw(1, 'MB-0000-0001', 10_000_000, ctx())).toEqual({ ok: false, reason: 'weight' });
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(20_000_000);
    expect(h.api.of(1).count('cash')).toBe(0);
    await h.service.drain(1);
    expect(h.bankCalls()).toEqual([]);
  });

  it('a withdrawal inside an inventory batch throws and leaves the balance alone', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    expect(() => h.api.batch(() => { h.money.withdraw(1, 'MB-0000-0001', 40, ctx()); })).toThrow(/inside a batch/);
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(100);
    expect(h.api.of(1).count('cash')).toBe(0);
  });

  it('the journal keeps the machine id as given', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.withdraw(1, 'MB-0000-0001', 40, { machineId: 'dp:12', source: 'cyberrp', fee: 0 });
    await h.service.drain(1);
    const row = h.bankCalls().find(c => c.sql.startsWith('INSERT INTO bank_transactions'))!;
    expect(row.params[7]).toBe('dp:12');
    expect(row.params[9]).toBeNull();
  });

  it('opening an account writes it to the database before it exists in memory', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    const pending = h.money.open(1, ctx());
    expect(h.money.accountsOf(1)).toHaveLength(1);
    const opened = await pending;
    const insert = h.bankCalls().find(c => c.sql.startsWith('INSERT INTO bank_accounts'))!;
    expect(insert.transaction).toBeDefined();
    expect(opened.ok && insert.params[1]).toBe(opened.ok ? opened.number : 'none');
    expect(h.money.accountsOf(1)).toHaveLength(2);
  });

  it('a failed opening leaves nothing in memory', async () => {
    const h = await harness({ characters: [1] });
    h.state.beforeExecute = async () => { throw new Error('db down'); };
    await expect(h.money.openCompany('Arasaka', [1], { source: 'cyberrp' })).rejects.toThrow('db down');
    expect(h.money.accountsOf(1)).toEqual([]);
  });

  it('a deposit whose inventory write fails for good reverts the balance', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 10));
    h.api.of(1).add('cash', 50);
    await h.service.drain(1);
    h.state.beforeExecute = async () => { throw new Error('db down'); };
    expect(h.money.deposit(1, 'MB-0000-0001', 30, ctx())).toEqual({ ok: true, balance: 40 });
    await expect(h.service.drain(1)).rejects.toThrow('db down');
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(10);
    expect(h.kick).toHaveBeenCalled();
  });

  it('a withdrawal whose inventory write fails for good reverts the balance and the fee credit', async () => {
    const h = await harness({ feeAccount: 'MB-9999-9999' });
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(9, 'MB-9999-9999', [], 0, { kind: 'company', label: 'Marmur Bank' }));
    h.state.beforeExecute = async () => { throw new Error('db down'); };
    expect(h.money.withdraw(1, 'MB-0000-0001', 40, ctx(5))).toEqual({ ok: true, balance: 55 });
    await expect(h.service.drain(1)).rejects.toThrow('db down');
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(100);
    expect(h.money.byNumber('MB-9999-9999')?.balance).toBe(0);
  });

  it('an opening fee is taken from the named account in the creation transaction', async () => {
    const h = await harness({ feeAccount: 'MB-9999-9999' });
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(9, 'MB-9999-9999', [], 0, { kind: 'company', label: 'Marmur Bank' }));
    const opened = await h.money.open(1, { ...ctx(25), feeFrom: 'MB-0000-0001' });
    expect(opened).toMatchObject({ ok: true, balance: 0 });
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(75);
    expect(h.money.byNumber('MB-9999-9999')?.balance).toBe(25);
    const insert = h.bankCalls().find(c => c.sql.startsWith('INSERT INTO bank_accounts'))!;
    const fees = h.bankCalls().filter(c => c.sql.startsWith('UPDATE bank_accounts SET balance'));
    expect(fees.map(c => c.params)).toEqual([[-25, 7], [25, 9]]);
    for (const c of fees) expect(c.transaction).toBe(insert.transaction);
  });

  it('an opening fee that is not covered, or has no payer, creates nothing', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 10));
    h.money.adopt(account(8, 'MB-0000-0002', [2], 100));
    expect(await h.money.open(1, { ...ctx(25), feeFrom: 'MB-0000-0001' })).toEqual({ ok: false, reason: 'funds' });
    expect(await h.money.open(1, ctx(25))).toEqual({ ok: false, reason: 'funds' });
    expect(await h.money.open(1, { ...ctx(25), feeFrom: 'MB-0000-0002' })).toEqual({ ok: false, reason: 'notHolder' });
    expect(h.money.accountsOf(1)).toHaveLength(1);
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(10);
    expect(h.bankCalls()).toEqual([]);
  });

  it('a failed opening gives the fee back', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.state.beforeExecute = async () => { throw new Error('db down'); };
    await expect(h.money.open(1, { ...ctx(25), feeFrom: 'MB-0000-0001' })).rejects.toThrow('db down');
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(100);
    expect(h.money.accountsOf(1)).toHaveLength(1);
  });

  it('only the admin can debit a closed account, nobody credits it', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100, { closed: true }));
    const admin = { accountId: 3, source: 'cyberrp' };
    expect(h.money.credit('MB-0000-0001', 5, admin, 'gift')).toEqual({ ok: false, reason: 'closed' });
    expect(h.money.debit('MB-0000-0001', 10, { source: 'my-res' }, 'drain')).toEqual({ ok: false, reason: 'closed' });
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(100);
    expect(h.money.debit('MB-0000-0001', 100, admin, 'recovery', { allowClosed: true })).toEqual({ ok: true, balance: 0 });
  });

  it('closed accounts are listed only on request', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100, { closed: true }));
    h.money.adopt(account(8, 'MB-0000-0002', [1], 5));
    expect(h.money.accountsOf(1).map(a => a.number)).toEqual(['MB-0000-0002']);
    expect(h.money.accountsOf(1, { closed: true }).map(a => [a.number, a.closed]))
      .toEqual([['MB-0000-0001', true], ['MB-0000-0002', false]]);
  });

  it('a money batch refused for good is dropped, logged, and its balances reverted', async () => {
    const h = await harness({ feeAccount: 'MB-9999-9999' });
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(8, 'MB-0000-0002', [2], 5));
    h.money.adopt(account(9, 'MB-9999-9999', [], 0, { kind: 'company', label: 'Marmur Bank' }));
    failNextBankWrite(h.state);
    expect(h.money.transfer(1, 'MB-0000-0001', 'MB-0000-0002', 30, ctx(5))).toEqual({ ok: true, balance: 65 });
    expect(h.money.credit('MB-0000-0002', 10, { source: 'my-res' }, 'bonus')).toEqual({ ok: true, balance: 45 });
    await h.money.drain();
    // The transfer never reached the database: memory follows, the later credit stays.
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(100);
    expect(h.money.byNumber('MB-0000-0002')?.balance).toBe(15);
    expect(h.money.byNumber('MB-9999-9999')?.balance).toBe(0);
    expect(h.log).toHaveBeenCalledWith(expect.stringContaining('dropped'), expect.objectContaining({ sqlState: '23000' }));
    expect(h.bankCalls().filter(c => c.sql.startsWith('UPDATE bank_accounts SET balance')).at(-1)!.params).toEqual([10, 8]);
  });

  it('a close or a holder change refused for good is undone in memory', async () => {
    const h = await harness({ characters: [1, 2, 3] });
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(8, 'MB-0000-0002', [1], 0));
    h.money.adopt(account(9, 'MB-0000-0003', [1, 2], 0, { kind: 'company', label: 'Arasaka' }));
    failNextBankWrite(h.state);
    expect(h.money.close(1, 'MB-0000-0002', ctx())).toEqual({ ok: true, balance: 0 });
    await h.money.drain();
    expect(h.money.byNumber('MB-0000-0002')?.closed).toBe(false);
    failNextBankWrite(h.state);
    expect(await h.money.setHolders('MB-0000-0003', [3], { source: 'my-res' })).toEqual({ ok: true, balance: 0 });
    await h.money.drain();
    expect(h.money.byNumber('MB-0000-0003')?.holders).toEqual([1, 2]);
  });

  it('company holders must be existing, live characters, checked before anything changes', async () => {
    // 4 is unknown, 5 deleted: the live-character query returns neither.
    const h = await harness({ characters: [1, 2] });
    const actor = { source: 'my-res' };
    await expect(h.money.openCompany('Arasaka', [1, 4], actor)).rejects.toThrow(/holder/);
    await expect(h.money.openCompany('Arasaka', [5], actor)).rejects.toThrow(/holder/);
    expect(h.bankCalls().filter(c => !c.sql.includes('FROM'))).toEqual([]);
    h.money.adopt(account(9, 'MB-0000-0003', [1], 0, { kind: 'company', label: 'Arasaka' }));
    await expect(h.money.setHolders('MB-0000-0003', [2, 4], actor)).rejects.toThrow(/holder/);
    await expect(h.money.setHolders('MB-0000-0003', [2 ** 33], actor)).rejects.toThrow(/holder/);
    expect(h.money.byNumber('MB-0000-0003')?.holders).toEqual([1]);
    await h.money.drain();
    expect(h.bankCalls().filter(c => !c.sql.includes('FROM'))).toEqual([]);
  });

  it('opens a holderless company account and persists removal of its last holder without closing it', async () => {
    const h = await harness({ characters: [1] });
    const actor = { source: 'jobs' };
    const opened = await h.money.openCompany('X', [], actor);
    expect(opened.ok).toBe(true);
    const number = opened.ok ? opened.number! : '';
    expect(h.money.byNumber(number)).toMatchObject({ kind: 'company', holders: [], closed: false });
    expect(h.bankCalls().some(c => c.sql.startsWith('INSERT INTO bank_account_holders'))).toBe(false);
    await h.money.setHolders(number, [1], actor);
    await h.money.drain();
    expect(h.money.accountsOf(1).map(a => a.number)).toContain(number);
    expect(await h.money.setHolders(number, [], actor)).toEqual({ ok: true, balance: 0 });
    await h.money.drain();
    expect(h.money.byNumber(number)).toMatchObject({ holders: [], closed: false });
    expect(h.money.accountsOf(1)).toEqual([]);
    expect(h.bankCalls().at(-1)?.sql).toBe('DELETE FROM bank_account_holders WHERE account_id = ?');
  });

  it('does not remove or add personal account holders', async () => {
    const h = await harness({ characters: [1, 2] });
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    for (const holders of [[], [1, 2]]) {
      await expect(h.money.setHolders('MB-0000-0001', holders, { source: 'jobs' })).rejects.toThrow(/company/);
    }
    expect(h.money.byNumber('MB-0000-0001')?.holders).toEqual([1]);
    expect(h.bankCalls()).toEqual([]);
  });

  it('a company account is never closed at a machine', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(9, 'MB-0000-0003', [1], 0, { kind: 'company', label: 'Arasaka' }));
    expect(h.money.close(1, 'MB-0000-0003', ctx())).toEqual({ ok: false, reason: 'company' });
    expect(h.money.byNumber('MB-0000-0003')?.closed).toBe(false);
  });

  it('withdraw takes the fee from the account', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    expect(h.money.withdraw(1, 'MB-0000-0001', 40, ctx(5))).toEqual({ ok: true, balance: 55 });
    expect(h.money.withdraw(1, 'MB-0000-0001', 55, ctx(1))).toEqual({ ok: false, reason: 'funds' });
    expect(h.api.of(1).count('cash')).toBe(40);
  });

  it('withdraw with cashTo checks the actor as holder and hands the cash to cashTo', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    expect(h.money.withdraw(2, 'MB-0000-0001', 40, { ...ctx(), cashTo: 2 })).toEqual({ ok: false, reason: 'notHolder' });
    expect(h.money.withdraw(1, 'MB-0000-0001', 40, { ...ctx(), cashTo: 2 })).toEqual({ ok: true, balance: 60 });
    expect(h.api.of(2).count('cash')).toBe(40);
    expect(h.api.of(1).count('cash')).toBe(0);
    await h.service.drain(2);
    const row = h.bankCalls().find(c => c.sql.startsWith('INSERT INTO bank_transactions'))!;
    // The journal's actor stays the character who withdrew.
    expect(row.params.slice(0, 6)).toEqual([7, 'withdraw', -40, 60, null, 1]);
  });

  it('withdraw to an offline cashTo is refused and changes nothing', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    expect(h.money.withdraw(1, 'MB-0000-0001', 40, { ...ctx(), cashTo: 99 })).toEqual({ ok: false, reason: 'weight' });
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(100);
  });

  it('deposit refuses dirty cash', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 10));
    expect(h.api.of(1).add('dirty_cash', 50)).toEqual({ ok: true });
    expect(h.money.deposit(1, 'MB-0000-0001', 20, ctx())).toEqual({ ok: false, reason: 'cash' });
    expect(h.api.of(1).count('dirty_cash')).toBe(50);
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(10);
  });

  it('deposit takes only clean cash and credits the account', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 10));
    h.api.of(1).add('cash', 50);
    h.api.of(1).add('dirty_cash', 50);
    expect(h.money.deposit(1, 'MB-0000-0001', 30, ctx())).toEqual({ ok: true, balance: 40 });
    expect(h.api.of(1).count('cash')).toBe(20);
    expect(h.api.of(1).count('dirty_cash')).toBe(50);
    await h.service.drain(1);
    expect(h.bankCalls()[0]!.params).toEqual([30, 7]);
  });

  it('transfer updates both accounts in memory and queues a single transaction', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(8, 'MB-0000-0002', [2], 5));
    const before = h.state.transactions;
    expect(h.money.transfer(1, 'MB-0000-0001', 'MB-0000-0002', 30, ctx())).toEqual({ ok: true, balance: 70 });
    expect(h.money.byNumber('MB-0000-0002')?.balance).toBe(35);
    await h.money.drain();
    expect(h.state.transactions).toBe(before + 1);
    const bank = h.bankCalls();
    expect(bank).toHaveLength(4);
    for (const c of bank) expect(c.transaction).toBe(before + 1);
    expect(bank.filter(c => c.sql.startsWith('UPDATE')).map(c => c.params)).toEqual([[-30, 7], [30, 8]]);
  });

  it('transfer to a closed account is refused as not found', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(8, 'MB-0000-0002', [2], 5, { closed: true }));
    expect(h.money.transfer(1, 'MB-0000-0001', 'MB-0000-0002', 30, ctx())).toEqual({ ok: false, reason: 'notFound' });
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(100);
  });

  it('fees go to the configured fee account', async () => {
    const h = await harness({ feeAccount: 'MB-9999-9999' });
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(8, 'MB-0000-0002', [2], 0));
    h.money.adopt(account(9, 'MB-9999-9999', [], 0, { kind: 'company', label: 'Marmur Bank' }));
    expect(h.money.transfer(1, 'MB-0000-0001', 'MB-0000-0002', 30, ctx(5))).toEqual({ ok: true, balance: 65 });
    expect(h.money.byNumber('MB-9999-9999')?.balance).toBe(5);
    await h.money.drain();
    const updates = h.bankCalls().filter(c => c.sql.startsWith('UPDATE')).map(c => c.params);
    expect(updates).toEqual([[-30, 7], [30, 8], [-5, 7], [5, 9]]);
  });

  it('without a fee account the fee is destroyed', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(8, 'MB-0000-0002', [2], 0));
    h.money.transfer(1, 'MB-0000-0001', 'MB-0000-0002', 30, ctx(5));
    expect(h.money.byNumber('MB-0000-0001')?.balance).toBe(65);
    expect(h.money.byNumber('MB-0000-0002')?.balance).toBe(30);
  });

  it('ensurePersonalAccounts opens one account per character without one', async () => {
    const h = await harness({ characters: [1, 2, 3], startingBalance: 250 });
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    expect(await h.money.ensurePersonalAccounts()).toBe(2);
    for (const id of [2, 3]) {
      const [acc] = h.money.accountsOf(id);
      expect(acc).toMatchObject({ kind: 'personal', balance: 250, holders: [id], closed: false });
      expect(acc!.number).toMatch(/^MB-\d{4}-\d{4}$/);
    }
    expect(h.money.accountsOf(1)).toHaveLength(1);
    expect(h.bankCalls().filter(c => c.sql.startsWith('INSERT INTO bank_accounts'))).toHaveLength(2);
    expect(h.bankCalls().filter(c => c.sql.startsWith('INSERT INTO bank_transactions'))
      .map(c => c.params.slice(1, 4))).toEqual([['open', 250, 250], ['open', 250, 250]]);
  });

  it('a deleted character loses its personal accounts and its company seats', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    h.money.adopt(account(8, 'MB-0000-0002', [1, 2], 50, { kind: 'company', label: 'Arasaka' }));
    h.emitter.emit('characterDeleted', { accountId: 1, characterId: 1 });
    expect(h.money.accountsOf(1)).toEqual([]);
    expect(h.money.byNumber('MB-0000-0001')).toMatchObject({ closed: true, balance: 100 });
    expect(h.money.byNumber('MB-0000-0002')).toMatchObject({ closed: false, holders: [2] });
    await h.money.drain();
    const sql = h.bankCalls().map(c => c.sql.split(' ').slice(0, 3).join(' '));
    expect(sql).toEqual(['UPDATE bank_accounts SET', 'INSERT INTO bank_transactions', 'DELETE FROM bank_account_holders']);
  });

  it('open and close a second personal account', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 100));
    const opened = await h.money.open(1, ctx());
    expect(opened).toMatchObject({ ok: true, balance: 0 });
    expect(h.money.accountsOf(1)).toHaveLength(2);
    expect(h.money.close(1, 'MB-0000-0001', ctx())).toEqual({ ok: false, reason: 'notEmpty' });
    expect(h.money.close(1, opened.ok ? opened.number! : '', ctx())).toEqual({ ok: true, balance: 0 });
    expect(h.money.close(1, 'MB-0000-0001', ctx())).toEqual({ ok: false, reason: 'notEmpty' });
    expect(h.money.accountsOf(1).map(a => a.number)).toEqual(['MB-0000-0001']);
  });

  it('admin credit and debit never drive a balance negative', async () => {
    const h = await harness();
    h.money.adopt(account(7, 'MB-0000-0001', [1], 10));
    expect(h.money.credit('MB-0000-0001', 5, { accountId: 3, source: 'cyberrp' }, 'gift')).toEqual({ ok: true, balance: 15 });
    expect(h.money.debit('MB-0000-0001', 16, { accountId: 3, source: 'cyberrp' }, 'fine')).toEqual({ ok: false, reason: 'funds' });
    expect(h.money.debit('MB-0000-0001', 15, { accountId: 3, source: 'cyberrp' }, 'fine')).toEqual({ ok: true, balance: 0 });
    await h.money.drain();
    const rows = h.bankCalls().filter(c => c.sql.startsWith('INSERT INTO bank_transactions'));
    expect(rows.map(c => [c.params[1], c.params[6], c.params[9]])).toEqual([['admin_credit', 3, 'gift'], ['admin_debit', 3, 'fine']]);
    expect(() => h.money.credit('MB-0000-0001', 5, { accountId: 3, source: 'cyberrp' }, '')).toThrow(/reason/);
    expect(() => h.money.debit('MB-0000-0001', 5, { accountId: 3, source: 'cyberrp' }, 'x'.repeat(121))).toThrow(/reason/);
  });

  it('company accounts: open with holders, then replace them', async () => {
    const h = await harness({ characters: [1, 2] });
    const opened = await h.money.openCompany('Arasaka', [1, 2], { source: 'cyberrp' });
    expect(opened).toMatchObject({ ok: true, balance: 0 });
    const number = opened.ok ? opened.number! : '';
    expect(h.money.accountsOf(2).map(a => a.number)).toEqual([number]);
    expect(await h.money.setHolders(number, [2], { source: 'cyberrp' })).toEqual({ ok: true, balance: 0 });
    expect(h.money.accountsOf(1)).toEqual([]);
  });

  describe('SDK operations', () => {
    const actor = { source: 'my-res' };

    it('transferBetween moves money without being a holder and journals the resource', async () => {
      const h = await harness();
      h.money.adopt(account(1, 'MB-0000-0001', [1], 100));
      h.money.adopt(account(2, 'MB-0000-0002', [2], 0));
      expect(h.money.transferBetween('MB-0000-0001', 'MB-0000-0002', 30, actor, 'rent')).toEqual({ ok: true, balance: 70 });
      expect(h.money.byNumber('MB-0000-0002')?.balance).toBe(30);
      await h.money.drain();
      const rows = h.bankCalls().filter(c => c.sql.startsWith('INSERT INTO bank_transactions'));
      expect(rows).toHaveLength(2);
      for (const r of rows) expect(r.params).toEqual(expect.arrayContaining(['my-res', 'rent']));
    });

    it('transferBetween refuses unknown, closed, same, non-positive and too large', async () => {
      const h = await harness();
      h.money.adopt(account(1, 'MB-0000-0001', [1], 10));
      h.money.adopt(account(2, 'MB-0000-0002', [2], 0, { closed: true }));
      const t = (to: string, n: number) => h.money.transferBetween('MB-0000-0001', to, n, actor, 'x');
      expect(t('MB-9999-9999', 1)).toEqual({ ok: false, reason: 'notFound' });
      expect(t('MB-0000-0002', 1)).toEqual({ ok: false, reason: 'closed' });
      expect(t('MB-0000-0001', 1)).toEqual({ ok: false, reason: 'sameAccount' });
      expect(t('MB-0000-0002', 0)).toEqual({ ok: false, reason: 'amount' });
      h.money.adopt(account(3, 'MB-0000-0003', [3], 0));
      expect(t('MB-0000-0003', 11)).toEqual({ ok: false, reason: 'funds' });
    });

    it('closeAccount follows the counter rules', async () => {
      const h = await harness();
      h.money.adopt(account(1, 'MB-0000-0001', [1], 0));
      h.money.adopt(account(2, 'MB-0000-0002', [1], 5));
      h.money.adopt(account(3, 'MB-0000-0003', [4], 0));
      h.money.adopt(account(4, 'MB-0000-0004', [], 0, { kind: 'company', label: 'Ghost' }));
      expect(h.money.closeAccount('MB-0000-0002', actor)).toEqual({ ok: false, reason: 'notEmpty' });
      expect(h.money.closeAccount('MB-0000-0003', actor)).toEqual({ ok: false, reason: 'lastPersonal' });
      expect(h.money.closeAccount('MB-9999-9999', actor)).toEqual({ ok: false, reason: 'notFound' });
      expect(h.money.closeAccount('MB-0000-0001', actor)).toEqual({ ok: true, balance: 0 });
      expect(h.money.closeAccount('MB-0000-0001', actor)).toEqual({ ok: false, reason: 'closed' });
      expect(h.money.closeAccount('MB-0000-0004', actor)).toEqual({ ok: true, balance: 0 });
    });

    it('closeAccount journals the reason it is given', async () => {
      const h = await harness();
      h.money.adopt(account(4, 'MB-0000-0004', [], 0, { kind: 'company', label: 'Ghost' }));
      expect(h.money.closeAccount('MB-0000-0004', { accountId: 3, source: 'cyberrp' }, 'test over')).toEqual({ ok: true, balance: 0 });
      await h.money.drain();
      const row = h.bankCalls().find(c => c.sql.startsWith('INSERT INTO bank_transactions'))!;
      expect([row.params[1], row.params[6], row.params[9]]).toEqual(['close', 3, 'test over']);
    });
  });
});
