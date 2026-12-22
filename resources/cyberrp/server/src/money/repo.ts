import type { AccountKind } from '../../../shared/money';
import type { Db } from '../db/db';
import type { Account, TxKind } from './rules';

export type Stmt = { sql: string; params: unknown[] };

export type TxRecord = {
  accountId: number;
  kind: TxKind;
  amount: number;
  balanceAfter: number;
  counterpart: string | null;
  actorCharacterId: number | null;
  actorAccountId: number | null;
  machineId: string | null;
  source: string;
  /** Admin reason, 1 to 120 characters. */
  reason: string | null;
};

export type TxRow = {
  id: number;
  at: Date;
  kind: TxKind;
  amount: number;
  balanceAfter: number;
  counterpart: string | null;
  reason: string | null;
};

type AccountDbRow = {
  id: number; number: string; kind: AccountKind; label: string | null; balance: number | string; closed_at: Date | null;
};

/** Every account, closed ones included (their numbers stay taken), with its holders. */
export async function loadAccounts(db: Db): Promise<Account[]> {
  const rows = await db.query<AccountDbRow>(
    'SELECT id, number, kind, label, balance, closed_at FROM bank_accounts ORDER BY id');
  const holders = await db.query<{ account_id: number; character_id: number }>(
    'SELECT account_id, character_id FROM bank_account_holders ORDER BY account_id, character_id');
  const byAccount = new Map<number, number[]>();
  for (const h of holders) {
    const list = byAccount.get(Number(h.account_id)) ?? [];
    list.push(Number(h.character_id));
    byAccount.set(Number(h.account_id), list);
  }
  return rows.map(r => ({
    id: Number(r.id), number: r.number, kind: r.kind, label: r.label, balance: Number(r.balance),
    holders: byAccount.get(Number(r.id)) ?? [], closed: r.closed_at !== null,
  }));
}

/** Statements creating an open account with an explicit id, its holders and its `open` row. */
export function insertAccountSql(acc: Account, record: Omit<TxRecord, 'accountId' | 'kind' | 'amount' | 'balanceAfter' | 'counterpart'>): Stmt[] {
  return [
    { sql: 'INSERT INTO bank_accounts (id, number, kind, label, balance) VALUES (?, ?, ?, ?, ?)',
      params: [acc.id, acc.number, acc.kind, acc.label, acc.balance] },
    ...holdersSql(acc.id, acc.holders),
    txSql({ ...record, accountId: acc.id, kind: 'open', amount: acc.balance, balanceAfter: acc.balance, counterpart: null }),
  ];
}

export async function insertAccount(tx: Db, acc: Account, record: Parameters<typeof insertAccountSql>[1]): Promise<void> {
  for (const stmt of insertAccountSql(acc, record)) await tx.execute(stmt.sql, stmt.params);
}

export function holdersSql(accountId: number, holders: readonly number[]): Stmt[] {
  return holders.map(characterId => ({
    sql: 'INSERT INTO bank_account_holders (account_id, character_id) VALUES (?, ?)', params: [accountId, characterId],
  }));
}

/** Relative change: writes from the inventory queue and the money queue commute. */
export function deltaSql(accountId: number, delta: number): Stmt {
  return { sql: 'UPDATE bank_accounts SET balance = balance + ? WHERE id = ?', params: [delta, accountId] };
}

export function closeSql(accountId: number): Stmt {
  return { sql: 'UPDATE bank_accounts SET closed_at = NOW() WHERE id = ? AND closed_at IS NULL', params: [accountId] };
}

export function removeHolderSql(accountId: number, characterId: number): Stmt {
  return { sql: 'DELETE FROM bank_account_holders WHERE account_id = ? AND character_id = ?', params: [accountId, characterId] };
}

export function clearHoldersSql(accountId: number): Stmt {
  return { sql: 'DELETE FROM bank_account_holders WHERE account_id = ?', params: [accountId] };
}

export function txSql(r: TxRecord): Stmt {
  return {
    sql: 'INSERT INTO bank_transactions (account_id, kind, amount, balance_after, counterpart_number, actor_character_id, actor_account_id, machine_id, source, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    params: [r.accountId, r.kind, r.amount, r.balanceAfter, r.counterpart, r.actorCharacterId, r.actorAccountId, r.machineId, r.source, r.reason],
  };
}

/** Newest first. */
export async function listHistory(db: Db, accountId: number, offset: number, limit: number): Promise<TxRow[]> {
  const rows = await db.query<{
    id: number; at: Date; kind: TxKind; amount: number | string; balance_after: number | string; counterpart_number: string | null; reason: string | null;
  }>(
    'SELECT id, at, kind, amount, balance_after, counterpart_number, reason FROM bank_transactions WHERE account_id = ? ORDER BY id DESC LIMIT ? OFFSET ?',
    [accountId, limit, offset],
  );
  return rows.map(r => ({
    id: Number(r.id), at: r.at, kind: r.kind, amount: Number(r.amount), balanceAfter: Number(r.balance_after),
    counterpart: r.counterpart_number, reason: r.reason,
  }));
}

/** Ids of characters that are not deleted. */
export async function liveCharacterIds(db: Db): Promise<number[]> {
  const rows = await db.query<{ id: number }>('SELECT id FROM characters WHERE deleted_at IS NULL ORDER BY id');
  return rows.map(r => Number(r.id));
}

/** Those of `ids` that are characters and not deleted. */
export async function liveCharactersAmong(db: Db, ids: readonly number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await db.query<{ id: number }>(
    `SELECT id FROM characters WHERE deleted_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`, [...ids]);
  return new Set(rows.map(r => Number(r.id)));
}
