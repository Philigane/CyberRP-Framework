import type { Db } from '@cyberrp/sdk/types';

/**
 * In-memory stand-in for the one table of this resource. It understands only
 * the statements the resource issues; anything else throws, so a new query
 * cannot silently pass the tests.
 */
export function makeFakeDb(): Db & { rows: Map<number, string> } {
  const rows = new Map<number, string>();
  const db: Db & { rows: Map<number, string> } = {
    rows,
    query: async <T>(sql: string, params: unknown[] = []) => {
      if (/^\s*SELECT origin_id FROM character_origins WHERE character_id = \?/.test(sql)) {
        const id = rows.get(params[0] as number);
        return (id === undefined ? [] : [{ origin_id: id }]) as T[];
      }
      throw new Error(`unexpected query: ${sql}`);
    },
    execute: async (sql, params = []) => {
      if (
        /^\s*INSERT INTO character_origins \(character_id, origin_id\) VALUES \(\?, \?\)/.test(
          sql,
        )
      ) {
        const cid = params[0] as number;
        if (rows.has(cid)) throw new Error('duplicate primary key');
        rows.set(cid, params[1] as string);
        return { affectedRows: 1, insertId: 0 };
      }
      throw new Error(`unexpected statement: ${sql}`);
    },
    transaction: async (fn) => fn(db),
  };
  return db;
}
