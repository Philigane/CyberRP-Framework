import type { Db, PlayerGroup } from '@cyberrp/sdk/types';

export type AdminGroup = PlayerGroup;

export async function loadAdminGroups(db: Db) {
  const rows = await db.query<{ account_id: number; role: string }>('SELECT account_id, role FROM account_admin_groups');
  const admins = new Map<number, Exclude<AdminGroup, 'user'>>(rows.map((row) =>
    [row.account_id, row.role === 'superadmin' ? 'superadmin' : 'admin']));
  let pending: Promise<unknown> = Promise.resolve();

  return {
    get(accountId: number): AdminGroup {
      return admins.get(accountId) ?? 'user';
    },
    set(accountId: number, group: AdminGroup): Promise<boolean> {
      const write = pending.then(async () => {
        if (!(await db.query('SELECT id FROM accounts WHERE id = ?', [accountId])).length) return false;
        if (group !== 'user') {
          await db.execute(
            'INSERT INTO account_admin_groups (account_id, role) VALUES (?, ?) ON DUPLICATE KEY UPDATE role = VALUES(role)',
            [accountId, group],
          );
          admins.set(accountId, group);
        } else {
          await db.execute('DELETE FROM account_admin_groups WHERE account_id = ?', [accountId]);
          admins.delete(accountId);
        }
        return true;
      });
      // Keep rapid grants and revocations in terminal order, even after a failed write.
      pending = write.catch(() => {});
      return write;
    },
  };
}
