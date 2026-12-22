import { describe, expect, it } from 'vitest';
import { canClose, parseAmount, planDeposit, planTransfer, planWithdraw, type Account } from '../../src/money/rules';

const acc = (over: Partial<Account> = {}): Account => ({
  id: 1, number: 'MB-1111-1111', kind: 'personal', label: null, balance: 1250, holders: [7], closed: false, ...over,
});
const other = acc({ id: 2, number: 'MB-2222-2222', balance: 0, holders: [8] });

describe('planWithdraw', () => {
  it('withdraws', () => {
    expect(planWithdraw(acc(), 7, 350, 0)).toEqual({
      ok: true, deltas: [{ accountId: 1, delta: -350, kind: 'withdraw', counterpart: null }], cash: 350, fee: 0,
    });
  });
  it('refuses insufficient funds, fee included', () => {
    expect(planWithdraw(acc(), 7, 1300, 0)).toMatchObject({ ok: false, reason: 'funds' });
    expect(planWithdraw(acc({ balance: 355 }), 7, 350, 10)).toMatchObject({ ok: false, reason: 'funds' });
  });
  it('adds a separate fee delta', () => {
    const plan = planWithdraw(acc(), 7, 100, 10);
    expect(plan).toMatchObject({ ok: true, cash: 100, fee: 10 });
    expect((plan as { deltas: unknown[] }).deltas).toEqual([
      { accountId: 1, delta: -100, kind: 'withdraw', counterpart: null },
      { accountId: 1, delta: -10, kind: 'fee', counterpart: null },
    ]);
  });
  it('refuses bad amount, non holder, closed', () => {
    expect(planWithdraw(acc(), 7, 0, 0)).toMatchObject({ reason: 'amount' });
    expect(planWithdraw(acc(), 7, 1.5, 0)).toMatchObject({ reason: 'amount' });
    expect(planWithdraw(acc(), 9, 10, 0)).toMatchObject({ reason: 'notHolder' });
    expect(planWithdraw(acc({ closed: true }), 7, 10, 0)).toMatchObject({ reason: 'closed' });
  });
});

describe('planDeposit', () => {
  it('deposits and takes cash', () => {
    expect(planDeposit(acc(), 7, 500, 600, 0)).toEqual({
      ok: true, deltas: [{ accountId: 1, delta: 500, kind: 'deposit', counterpart: null }], cash: -500, fee: 0,
    });
  });
  it('refuses when cash is short', () => {
    expect(planDeposit(acc(), 7, 500, 400, 0)).toMatchObject({ reason: 'cash' });
  });
  it('covers the fee from balance after deposit', () => {
    expect(planDeposit(acc({ balance: 0 }), 7, 5, 5, 10)).toMatchObject({ reason: 'funds' });
    expect(planDeposit(acc({ balance: 5 }), 7, 5, 5, 10)).toMatchObject({ ok: true, fee: 10 });
  });
  it('refuses non holder and closed', () => {
    expect(planDeposit(acc(), 9, 5, 5, 0)).toMatchObject({ reason: 'notHolder' });
    expect(planDeposit(acc({ closed: true }), 7, 5, 5, 0)).toMatchObject({ reason: 'closed' });
  });
});

describe('planTransfer', () => {
  it('produces out/in deltas', () => {
    expect(planTransfer(acc(), other, 7, 200, 0)).toEqual({
      ok: true,
      deltas: [
        { accountId: 1, delta: -200, kind: 'transfer_out', counterpart: 'MB-2222-2222' },
        { accountId: 2, delta: 200, kind: 'transfer_in', counterpart: 'MB-1111-1111' },
      ],
      cash: 0, fee: 0,
    });
  });
  it('adds a separate fee delta on the source', () => {
    const plan = planTransfer(acc(), other, 7, 200, 5) as { deltas: unknown[] };
    expect(plan.deltas).toContainEqual({ accountId: 1, delta: -5, kind: 'fee', counterpart: null });
    expect(planTransfer(acc({ balance: 202 }), other, 7, 200, 5)).toMatchObject({ reason: 'funds' });
  });
  it('refuses unknown or closed destination, self, non holder', () => {
    expect(planTransfer(acc(), undefined, 7, 10, 0)).toMatchObject({ reason: 'notFound' });
    expect(planTransfer(acc(), { ...other, closed: true }, 7, 10, 0)).toMatchObject({ reason: 'notFound' });
    expect(planTransfer(acc(), acc(), 7, 10, 0)).toMatchObject({ reason: 'sameAccount' });
    expect(planTransfer(acc(), other, 9, 10, 0)).toMatchObject({ reason: 'notHolder' });
    expect(planTransfer(acc(), other, 7, -3, 0)).toMatchObject({ reason: 'amount' });
  });
});

describe('canClose', () => {
  it('allows an empty account', () => {
    expect(canClose(acc({ balance: 0 }), 7, 2)).toBe(true);
  });
  it('refuses non empty, last personal, non holder, already closed', () => {
    expect(canClose(acc({ balance: 10 }), 7, 2)).toMatchObject({ reason: 'notEmpty' });
    expect(canClose(acc({ balance: 0 }), 7, 1)).toMatchObject({ reason: 'lastPersonal' });
    expect(canClose(acc({ balance: 0, kind: 'company', holders: [] }), 7, 1)).toMatchObject({ reason: 'notHolder' });
    expect(canClose(acc({ balance: 0, kind: 'company' }), 7, 1)).toMatchObject({ reason: 'company' });
    expect(canClose(acc({ balance: 0, closed: true }), 7, 2)).toMatchObject({ reason: 'closed' });
  });
});

describe('parseAmount', () => {
  it('parses digits', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('0000')).toBeNull();
    expect(parseAmount('007')).toBe(7);
    expect(parseAmount('1234567890')).toBeNull();
    expect(parseAmount('123456789')).toBe(123456789);
  });
});
