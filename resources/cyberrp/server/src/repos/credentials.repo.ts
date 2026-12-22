import type { Db } from '../db/db';

export type Credentials = {
  accountId: number;
  username: string;
  passwordHash: string;
};

type Raw = { account_id: number; username: string; password_hash: string };

const toCreds = (r: Raw): Credentials => ({
  accountId: r.account_id,
  username: r.username,
  passwordHash: r.password_hash,
});

export async function findCredentials(
  db: Db,
  username: string,
): Promise<Credentials | undefined> {
  const rows = await db.query<Raw>(
    'SELECT account_id, username, password_hash FROM local_credentials WHERE username = ?',
    [username],
  );
  return rows[0] ? toCreds(rows[0]) : undefined;
}

export async function findCredentialsByAccount(
  db: Db,
  accountId: number,
): Promise<Credentials | undefined> {
  const rows = await db.query<Raw>(
    'SELECT account_id, username, password_hash FROM local_credentials WHERE account_id = ?',
    [accountId],
  );
  return rows[0] ? toCreds(rows[0]) : undefined;
}

export async function insertCredentials(
  tx: Db,
  accountId: number,
  username: string,
  passwordHash: string,
): Promise<void> {
  await tx.execute(
    'INSERT INTO local_credentials (account_id, username, password_hash) VALUES (?, ?, ?)',
    [accountId, username, passwordHash],
  );
}

export async function insertToken(
  db: Db,
  accountId: number,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  await db.execute(
    'INSERT INTO login_tokens (token_hash, account_id, expires_at) VALUES (?, ?, ?)',
    [tokenHash, accountId, expiresAt],
  );
}

export async function findToken(
  db: Db,
  tokenHash: string,
): Promise<{ accountId: number; expiresAt: Date } | undefined> {
  const rows = await db.query<{ account_id: number; expires_at: Date }>(
    'SELECT account_id, expires_at FROM login_tokens WHERE token_hash = ?',
    [tokenHash],
  );
  const r = rows[0];
  return r ? { accountId: r.account_id, expiresAt: r.expires_at } : undefined;
}

export async function deleteToken(db: Db, tokenHash: string): Promise<void> {
  await db.execute('DELETE FROM login_tokens WHERE token_hash = ?', [
    tokenHash,
  ]);
}

/** Signs an account out everywhere: every remember token it holds stops working. */
export async function deleteAccountTokens(db: Db, accountId: number): Promise<void> {
  await db.execute('DELETE FROM login_tokens WHERE account_id = ?', [accountId]);
}
