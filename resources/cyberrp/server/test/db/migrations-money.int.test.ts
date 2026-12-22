import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMariaDb } from '../../src/db/mariadb-db';
import { coreMigrations } from '../../src/db/migrations';
import { runMigrations } from '../../src/db/migrator';

const url = process.env.CYBERRP_TEST_DB;

describe.skipIf(!url)('bank migration (integration)', () => {
  let db: Awaited<ReturnType<typeof createMariaDb>>;

  beforeAll(async () => {
    const u = new URL(url as string);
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
    await db.execute('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of [
      'bills', 'organization_announcements', 'organization_members', 'organization_grades', 'organizations',
      'bank_transactions', 'bank_machines', 'bank_account_holders', 'bank_accounts',
      'character_quickslots', 'character_items', 'inventory_ground', 'account_admin_groups',
      'account_bans', 'server_settings', 'restart_sessions', 'character_drafts', 'characters',
      'login_tokens', 'local_credentials', 'account_identities', 'accounts', 'cyberrp_migrations',
    ]) {
      await db.execute(`DROP TABLE IF EXISTS ${t}`);
    }
    await db.execute('SET FOREIGN_KEY_CHECKS = 1');
  });

  afterAll(async () => {
    await db?.close();
  });

  it('applies migrations 1 to 9', async () => {
    expect(await runMigrations(db, 'cyberrp', coreMigrations)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const rows = await db.query<{ n: number }>(
      "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name LIKE 'bank\_%'",
    );
    expect(Number(rows[0]?.n)).toBe(4);
  });
});
