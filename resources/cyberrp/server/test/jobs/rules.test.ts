import { describe, expect, it } from 'vitest';
import type { Member, Org } from '../../../shared/jobs';
import { canAct, canJoin, canSetRank, canSetSalary, hasRight, payAmount, payRate, topRank, validBill } from '../../src/jobs/rules';

const org: Org = { id: 1, kind: 'company', name: 'Test', authority: true, accountNumber: null, closed: false,
  grades: [0, 1, 2].map(rank => ({ rank, name: String(rank), salary: 600, rights: ['promote', 'salaries', 'invoice'] })) };
const member = (rank: number): Member => ({ orgId: 1, characterId: rank + 1, rank, jobOrder: 0, joinedAt: new Date(0) });
const no = (reason: string) => ({ ok: false, reason });

describe('jobs rules', () => {
  it.each([[600, 0, 600], [600, 1, 300], [600, 5, 150], [333, 1, 166]])('pays %i at index %i as %i', (salary, index, amount) => {
    expect(payAmount(salary, index, [100, 50, 25])).toBe(amount);
    expect(payRate(index, [100, 50, 25])).toBe(index === 0 ? 100 : index === 1 ? 50 : 25);
  });
  it('uses the highest rank regardless of grade order and gives it every permitted right', () => {
    expect(topRank({ ...org, grades: [...org.grades].reverse() })).toBe(2);
    expect(hasRight(org, 2, 'account')).toBe(true);
    expect(hasRight(org, 0, 'account')).toBe(false);
    expect(hasRight(org, 99, 'account')).toBe(false);
    expect(hasRight({ ...org, authority: false }, 2, 'fine')).toBe(false);
    expect(hasRight({ ...org, kind: 'faction' }, 2, 'fine')).toBe(false);
  });
  it('requires membership, an open organisation, duty and the right', () => {
    expect(canAct(org, member(0), false, 'invoice')).toEqual(no('offDuty'));
    expect(canAct({ ...org, kind: 'free' }, member(0), false, 'invoice')).toEqual(no('offDuty'));
    expect(canAct({ ...org, kind: 'faction' }, member(0), false, 'invoice')).toEqual({ ok: true });
    expect(canAct(org, undefined, true, 'invoice')).toEqual(no('notMember'));
    expect(canAct(org, { ...member(0), orgId: 2 }, true, 'invoice')).toEqual(no('notMember'));
    expect(canAct({ ...org, closed: true }, member(0), true, 'invoice')).toEqual(no('closed'));
    expect(canAct(org, member(0), true, 'account')).toEqual(no('noRight'));
  });
  it('only changes strictly lower members to existing strictly lower ranks', () => {
    expect(canSetRank(org, member(2), member(0), 2)).toEqual(no('rankTooHigh'));
    expect(canSetRank(org, member(1), member(1), 0)).toEqual(no('rankTooHigh'));
    expect(canSetRank(org, member(2), member(0), 1)).toEqual({ ok: true });
    expect(canSetRank(org, member(2), member(0), -1)).toEqual(no('rankTooHigh'));
  });
  it('limits salaries to companies, lower ranks unless boss, and safe nonnegative integers', () => {
    expect(canSetSalary(org, member(1), 1, 600, 5000)).toEqual(no('rankTooHigh'));
    expect(canSetSalary(org, member(1), 2, 600, 5000)).toEqual(no('rankTooHigh'));
    expect(canSetSalary(org, member(2), 2, 5000, 5000)).toEqual({ ok: true });
    expect(canSetSalary(org, member(2), 0, 5001, 5000)).toEqual(no('salaryTooHigh'));
    expect(canSetSalary({ ...org, kind: 'faction' }, member(2), 0, 0, 5000)).toEqual(no('noRight'));
    expect(canSetSalary({ ...org, kind: 'free' }, member(2), 0, 0, 5000)).toEqual(no('noRight'));
    for (const salary of [-1, 1.5, NaN]) expect(canSetSalary(org, member(2), 0, salary, 5000)).toEqual(no('amount'));
  });
  it('counts company and free jobs together, factions separately', () => {
    const cfg = { maxJobs: 1, maxFactions: 1 };
    expect(canJoin('company', [{ kind: 'free' }], cfg)).toEqual(no('tooManyJobs'));
    expect(canJoin('faction', [{ kind: 'free' }], cfg)).toEqual({ ok: true });
    expect(canJoin('faction', [{ kind: 'faction' }], cfg)).toEqual(no('tooManyFactions'));
  });
  it('validates bill amount and trimmed reason boundaries', () => {
    for (const amount of [0, -1, 100001, 1.5, NaN]) expect(validBill(amount, 'Test', 100000)).toEqual(no('amount'));
    expect(validBill(100000, 'x'.repeat(120), 100000)).toEqual({ ok: true });
    expect(validBill(1, 'x'.repeat(121), 100000)).toEqual(no('reason'));
    expect(validBill(1, '   ', 100000)).toEqual(no('reason'));
  });
});
