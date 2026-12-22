import type { Db } from '@cyberrp/sdk/types';
import * as mariadb from 'mariadb';
import type { CyberRPConfig } from '../config/config';

export type ClosableDb = Db & { close(): Promise<void> };

type Queryable = Pick<mariadb.Pool | mariadb.Connection, 'query'>;

/** Db bound to a single connection: transactions nest by reusing it. */
function bound(conn: Queryable): Db {
  const self: Db = {
    async query<T>(sql: string, params?: unknown[]) {
      const rows = await conn.query(sql, params);
      return [...rows] as T[];
    },
    async execute(sql, params) {
      const res = await conn.query(sql, params);
      return {
        affectedRows: Number(res.affectedRows ?? 0),
        insertId: Number(res.insertId ?? 0),
      };
    },
    // Nested transaction: same connection, same outer BEGIN/COMMIT.
    transaction: (fn) => fn(self),
  };
  return self;
}

export async function createMariaDb(
  cfg: CyberRPConfig['db'],
): Promise<ClosableDb> {
  const db = dbFromPool(
    mariadb.createPool({
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.user,
      password: cfg.password,
      connectionLimit: 10,
      // The runtime drops the async part of resourceStop, so close() never
      // runs on a hot reload: let idle connections go so an orphaned pool
      // drains itself instead of holding 10 connections until the process ends.
      minimumIdle: 0,
      idleTimeout: 60,
      // Driver errors would otherwise carry the SQL parameters (password and
      // token hashes in the auth path) into the server log.
      logParam: false,
      bigIntAsNumber: true,
      insertIdAsNumber: true,
    }),
  );
  try {
    await waitForDb(db);
  } catch (err) {
    await db.close().catch(() => {});
    throw err;
  }
  return db;
}

/**
 * Waits until the database answers. The first connection of a cold start can
 * time out while the server is still hashing the resource files (the event loop
 * is blocked past the pool's own timeout), or because MariaDB is still starting.
 */
export async function waitForDb(
  db: Pick<Db, 'query'>,
  { attempts = 6, delayMs = 2000, log = console.warn as (m: string) => void } = {},
): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await db.query('SELECT 1');
      return;
    } catch (err) {
      if (attempt >= attempts) throw err;
      const reason = err instanceof Error ? err.message : String(err);
      log(`CyberRP: database not reachable (${attempt}/${attempts}), retrying: ${reason}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/** Wraps a pool in the Db interface (split out so it can be tested with a fake pool). */
export function dbFromPool(pool: mariadb.Pool): ClosableDb {
  const base = bound(pool);
  return {
    query: base.query,
    execute: base.execute,
    async transaction(fn) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        try {
          const result = await fn(bound(conn));
          await conn.commit();
          return result;
        } catch (err) {
          try {
            await conn.rollback();
          } catch {
            // keep the original error, not the rollback failure
          }
          throw err;
        }
      } finally {
        await conn.release();
      }
    },
    close: () => pool.end(),
  };
}
