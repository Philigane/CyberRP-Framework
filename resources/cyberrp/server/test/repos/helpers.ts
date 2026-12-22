import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createMariaDb } from '../../src/db/mariadb-db';
import { coreMigrations } from '../../src/db/migrations';
import { runMigrations } from '../../src/db/migrator';
import type { Db } from '../../src/db/db';

export const testDbUrl = process.env.CYBERRP_TEST_DB;

const TABLES = [
  'bank_transactions',
  'bank_account_holders',
  'bank_accounts',
  'bank_machines',
  'restart_sessions',
  'character_drafts',
  'inventory_ground',
  'character_quickslots',
  'character_items',
  'characters',
  'login_tokens',
  'local_credentials',
  'account_identities',
  'accounts',
];

/** Registers hooks giving each test a migrated, emptied throwaway database. */
export function useTestDb(): { readonly db: Db } {
  const holder = {} as { db: Awaited<ReturnType<typeof createMariaDb>> };
  beforeAll(async () => {
    const u = new URL(testDbUrl as string);
    // Tests DELETE every row of the core tables: only run on a throwaway database.
    if (!u.pathname.slice(1).includes('test')) {
      throw new Error('CYBERRP_TEST_DB database name must contain "test"');
    }
    holder.db = await createMariaDb({
      host: u.hostname,
      port: Number(u.port || 3306),
      database: u.pathname.slice(1),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
    });
    await runMigrations(holder.db, 'cyberrp', coreMigrations);
  });
  beforeEach(async () => {
    // Pool connections differ: do it all on one connection via a transaction.
    await holder.db.transaction(async (tx) => {
      await tx.execute('SET FOREIGN_KEY_CHECKS = 0');
      for (const t of TABLES) await tx.execute(`DELETE FROM ${t}`);
      await tx.execute('SET FOREIGN_KEY_CHECKS = 1');
    });
  });
  afterAll(async () => {
    await holder.db?.close();
  });
  return holder;
}
