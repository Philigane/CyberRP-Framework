import type { Locale } from '@cyberrp/sdk/types';
import type { Db } from '../db/db';

export async function resolveAccount(
  db: Db,
  provider: string,
  externalId: string,
  defaultLocale: Locale,
): Promise<{ accountId: number; locale: Locale; created: boolean }> {
  const find = (q: Db) =>
    q.query<{ id: number; locale: Locale }>(
      `SELECT a.id, a.locale FROM account_identities i
         JOIN accounts a ON a.id = i.account_id
        WHERE i.provider = ? AND i.external_id = ?`,
      [provider, externalId],
    );
  const existing = (await find(db))[0];
  if (existing) {
    return { accountId: existing.id, locale: existing.locale, created: false };
  }
  try {
    return await db.transaction(async (tx) => {
      const res = await tx.execute('INSERT INTO accounts (locale) VALUES (?)', [
        defaultLocale,
      ]);
      await tx.execute(
        'INSERT INTO account_identities (provider, external_id, account_id) VALUES (?, ?, ?)',
        [provider, externalId, res.insertId],
      );
      return { accountId: res.insertId, locale: defaultLocale, created: true };
    });
  } catch (err) {
    // Lost a race on the unique (provider, external_id): the winning account is the answer.
    const raced = (await find(db))[0];
    if (!raced) throw err;
    return { accountId: raced.id, locale: raced.locale, created: false };
  }
}

export async function setLocale(
  db: Db,
  accountId: number,
  locale: Locale,
): Promise<void> {
  await db.execute('UPDATE accounts SET locale = ? WHERE id = ?', [
    locale,
    accountId,
  ]);
}

export async function touchAccount(db: Db, accountId: number): Promise<void> {
  await db.execute('UPDATE accounts SET last_seen_at = NOW() WHERE id = ?', [
    accountId,
  ]);
}

export async function getAccountLocale(
  db: Db,
  accountId: number,
): Promise<Locale | undefined> {
  const rows = await db.query<{ locale: Locale }>(
    'SELECT locale FROM accounts WHERE id = ?',
    [accountId],
  );
  return rows[0]?.locale;
}
