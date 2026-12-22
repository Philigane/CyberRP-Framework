import type { Db } from '@cyberrp/sdk/types';

export async function loadAccountBans(db: Db) {
  const rows = await db.query<{ account_id: number }>('SELECT account_id FROM account_bans');
  const banned = new Set(rows.map((row) => row.account_id));
  let pending: Promise<unknown> = Promise.resolve();

  return {
    has: (accountId: number) => banned.has(accountId),
    set(accountId: number, reason?: string, actorAccountId?: number): Promise<boolean> {
      const write = pending.then(async () => {
        if (reason === undefined) {
          const result = await db.execute('DELETE FROM account_bans WHERE account_id = ?', [accountId]);
          banned.delete(accountId);
          return result.affectedRows > 0;
        }
        if (!(await db.query('SELECT id FROM accounts WHERE id = ?', [accountId])).length) return false;
        await db.execute(
          `INSERT INTO account_bans (account_id, reason, banned_by) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE reason = VALUES(reason), banned_by = VALUES(banned_by), banned_at = NOW()`,
          [accountId, reason, actorAccountId ?? null],
        );
        banned.add(accountId);
        return true;
      });
      pending = write.catch(() => {});
      return write;
    },
  };
}
