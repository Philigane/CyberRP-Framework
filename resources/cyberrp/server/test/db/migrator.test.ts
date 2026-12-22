import type { Db, Migration } from '@cyberrp/sdk/types';
import { describe, expect, it } from 'vitest';
import { coreMigrations } from '../../src/db/migrations';
import { runMigrations } from '../../src/db/migrator';

/** Fake Db recording every statement; `applied` seeds cyberrp_migrations. */
function fakeDb(applied: number[] = [], failOn?: string) {
  const log: string[] = [];
  const db: Db = {
    async query<T>(sql: string) {
      log.push(sql);
      if (sql.includes('FROM cyberrp_migrations')) {
        return applied.map((version) => ({ version })) as T[];
      }
      return [];
    },
    async execute(sql: string) {
      log.push(sql);
      if (failOn && sql.includes(failOn)) throw new Error('boom');
      return { affectedRows: 0, insertId: 0 };
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>) {
      return fn(db);
    },
  };
  return { db, log };
}

const mig = (version: number, sql = `-- m${version}`): Migration => ({
  version,
  name: `m${version}`,
  sql,
});

describe('runMigrations', () => {
  it('applies only missing versions in order', async () => {
    const { db, log } = fakeDb([1, 3]);
    const result = await runMigrations(db, 'res', [
      mig(3),
      mig(1),
      mig(2),
      mig(4),
    ]);
    expect(result).toEqual([2, 4]);
    expect(log.filter((s) => s.startsWith('-- m'))).toEqual(['-- m2', '-- m4']);
  });

  it('stops at the first failing migration', async () => {
    const { db, log } = fakeDb([], '-- m2');
    await expect(
      runMigrations(db, 'res', [mig(1), mig(2), mig(3)]),
    ).rejects.toThrow(/m2/);
    expect(log).toContain('-- m1');
    expect(log).not.toContain('-- m3');
  });

  it('rejects duplicate versions', async () => {
    const { db } = fakeDb();
    await expect(runMigrations(db, 'res', [mig(1), mig(1)])).rejects.toThrow(
      /duplicate/i,
    );
  });

  it('splits multi-statement sql on semicolons at line ends', async () => {
    const { db, log } = fakeDb();
    await runMigrations(db, 'res', [
      mig(1, 'CREATE TABLE a (x INT);\nCREATE TABLE b (y INT);\n'),
    ]);
    expect(log).toContain('CREATE TABLE a (x INT)');
    expect(log).toContain('CREATE TABLE b (y INT)');
  });
});

it('migration 7 adds inventory ground dimension with default zero', async () => {
  const migration = coreMigrations.find(m => m.version === 7);
  expect(migration).toEqual({ version: 7, name: 'inventory_ground_dimension',
    sql: 'ALTER TABLE inventory_ground ADD COLUMN dimension INT NOT NULL DEFAULT 0;' });
  const { db, log } = fakeDb([1, 2, 3, 4, 5, 6]);
  expect(await runMigrations(db, 'cyberrp', coreMigrations)).toEqual([7, 8, 9, 10, 11, 12]);
  expect(log).toContain('ALTER TABLE inventory_ground ADD COLUMN dimension INT NOT NULL DEFAULT 0');
});
