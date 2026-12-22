import { MAX_DIGITS, type AccountKind } from '../../../shared/money';

export type TxKind =
  | 'withdraw' | 'deposit' | 'transfer_in' | 'transfer_out' | 'fee'
  | 'admin_credit' | 'admin_debit' | 'open' | 'close';

export type Account = {
  id: number;
  number: string;
  kind: AccountKind;
  label: string | null;
  balance: number;
  holders: number[];
  closed: boolean;
};

export type RefusalReason =
  | 'amount' | 'funds' | 'cash' | 'weight' | 'notFound' | 'sameAccount'
  | 'notHolder' | 'notEmpty' | 'lastPersonal' | 'closed' | 'hook' | 'dirty' | 'company' | 'biometric';

export type Refusal = { ok: false; reason: RefusalReason; message?: string };

export type Delta = { accountId: number; delta: number; kind: TxKind; counterpart: string | null };

/** `cash` > 0: cash handed to the player, < 0: cash taken from the player. */
export type Plan = { ok: true; deltas: Delta[]; cash: number; fee: number };

const refuse = (reason: RefusalReason): Refusal => ({ ok: false, reason });
const validAmount = (n: number) => Number.isSafeInteger(n) && n > 0;
const feeDelta = (acc: Account, fee: number): Delta[] =>
  fee > 0 ? [{ accountId: acc.id, delta: -fee, kind: 'fee', counterpart: null }] : [];

function guard(acc: Account, actor: number, amount: number): Refusal | null {
  if (!validAmount(amount)) return refuse('amount');
  if (acc.closed) return refuse('closed');
  if (!acc.holders.includes(actor)) return refuse('notHolder');
  return null;
}

export function planWithdraw(acc: Account, actor: number, amount: number, fee: number): Plan | Refusal {
  const refusal = guard(acc, actor, amount);
  if (refusal) return refusal;
  if (acc.balance - amount < fee) return refuse('funds');
  return {
    ok: true,
    deltas: [{ accountId: acc.id, delta: -amount, kind: 'withdraw', counterpart: null }, ...feeDelta(acc, fee)],
    cash: amount,
    fee,
  };
}

export function planDeposit(
  acc: Account, actor: number, amount: number, cashInPocket: number, fee: number,
): Plan | Refusal {
  const refusal = guard(acc, actor, amount);
  if (refusal) return refusal;
  if (cashInPocket < amount) return refuse('cash');
  if (acc.balance + amount < fee) return refuse('funds');
  return {
    ok: true,
    deltas: [{ accountId: acc.id, delta: amount, kind: 'deposit', counterpart: null }, ...feeDelta(acc, fee)],
    cash: -amount,
    fee,
  };
}

export function planTransfer(
  from: Account, to: Account | undefined, actor: number, amount: number, fee: number,
): Plan | Refusal {
  const refusal = guard(from, actor, amount);
  if (refusal) return refusal;
  if (!to || to.closed) return refuse('notFound');
  if (to.id === from.id) return refuse('sameAccount');
  if (from.balance < amount + fee) return refuse('funds');
  return {
    ok: true,
    deltas: [
      { accountId: from.id, delta: -amount, kind: 'transfer_out', counterpart: to.number },
      { accountId: to.id, delta: amount, kind: 'transfer_in', counterpart: from.number },
      ...feeDelta(from, fee),
    ],
    cash: 0,
    fee,
  };
}

/** At a counter: personal accounts only (company accounts are closed by the admin or lot 6). */
export function canClose(acc: Account, actor: number, personalCount: number): true | Refusal {
  if (acc.closed) return refuse('closed');
  if (!acc.holders.includes(actor)) return refuse('notHolder');
  if (acc.kind === 'company') return refuse('company');
  if (acc.balance !== 0) return refuse('notEmpty');
  if (acc.kind === 'personal' && personalCount <= 1) return refuse('lastPersonal');
  return true;
}

/** Digits typed on the keypad to an amount; null when empty, zero or too long. */
export function parseAmount(digits: string): number | null {
  if (!/^\d+$/.test(digits) || digits.length > MAX_DIGITS) return null;
  const n = Number(digits);
  return n > 0 ? n : null;
}
