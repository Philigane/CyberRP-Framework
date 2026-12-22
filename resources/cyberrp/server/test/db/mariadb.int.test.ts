import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMariaDb } from '../../src/db/mariadb-db';
import { coreMigrations } from '../../src/db/migrations';
import { runMigrations } from '../../src/db/migrator';

const url = process.env.CYBERRP_TEST_DB;

describe.skipIf(!url)('mariadb integration', () => {
  let db: Awaited<ReturnType<typeof createMariaDb>>;

  beforeAll(async () => {
    const u = new URL(url as string);
    // This suite DROPs the core tables: only ever run it on a throwaway database.
    if (!u.pathname.slice(1).includes('test')) {
      throw new Error('CYBERRP_TEST_DB database name must contain "test"');
    }
    db = await createMariaDb({
      host: u.hostname,
      port: Number(u.port || 3306),
      database: u.pathname.slice(1),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
    });
    for (const t of [
      'bills', 'organization_announcements', 'organization_members', 'organization_grades', 'organizations',
      'bank_transactions',
      'bank_machines',
      'bank_account_holders',
      'bank_accounts',
      'character_quickslots',
      'character_items',
      'inventory_ground',
      'account_admin_groups',
      'account_bans',
      'server_settings',
      'restart_sessions',
      'character_drafts',
      'characters',
      'login_tokens',
      'local_credentials',
      'account_identities',
      'accounts',
      'cyberrp_migrations',
      'it_tx',
    ]) {
      await db.execute(`DROP TABLE IF EXISTS ${t}`);
    }
    await db.execute('CREATE TABLE it_tx (id INT PRIMARY KEY) ENGINE=InnoDB');
  });

  afterAll(async () => {
    await db?.execute('DROP TABLE IF EXISTS it_tx');
    await db?.close();
  });

  it('applies core migrations once', async () => {
    expect(await runMigrations(db, 'cyberrp', coreMigrations)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(await runMigrations(db, 'cyberrp', coreMigrations)).toEqual([]);
  });

  it('rolls back a failing transaction', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.execute('INSERT INTO it_tx (id) VALUES (?)', [1]);
        throw new Error('nope');
      }),
    ).rejects.toThrow('nope');
    expect(await db.query('SELECT id FROM it_tx')).toEqual([]);
  });

  it('commits and reuses the connection for nested transactions', async () => {
    const r = await db.transaction(async (tx) => {
      const res = await tx.execute('INSERT INTO it_tx (id) VALUES (?)', [2]);
      await tx.transaction(async (inner) => {
        await inner.execute('INSERT INTO it_tx (id) VALUES (?)', [3]);
      });
      return res.affectedRows;
    });
    expect(r).toBe(1);
    const rows = await db.query<{ id: number }>(
      'SELECT id FROM it_tx ORDER BY id',
    );
    expect(rows.map((x) => x.id)).toEqual([2, 3]);
  });
});
