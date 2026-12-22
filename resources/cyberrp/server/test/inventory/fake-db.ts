import type { Db } from '../../src/db/db';
import type { InvEntry } from '../../src/inventory/model';

export const entry = (id = -1): InvEntry => ({
  id, item: 'cash', quantity: 5, quality: null, parts: [], worn: false, equipSlot: null, metadata: null,
});
export function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
export function fakeDb() {
  const calls: { sql: string; params: unknown[]; transaction?: number }[] = [];
  const state = {
    transactions: 0, nextId: 100, ground: [] as Record<string, unknown>[], rows: [] as Record<string, unknown>[], quick: [] as Record<string, unknown>[],
    beforeExecute: async (): Promise<void> => {},
  };
  async function execute(sql: string, params: unknown[], transaction?: number) {
    calls.push({ sql, params, ...(transaction === undefined ? {} : { transaction }) });
    await state.beforeExecute();
    if (sql.startsWith('INSERT INTO inventory_ground')) {
      const [id, x, y, z, dimension, items, expires_at] = params;
      state.ground.push({ id, x, y, z, dimension, items, expires_at });
    } else if (sql === 'UPDATE inventory_ground SET items = ? WHERE id = ?') {
      const row = state.ground.find(row => row.id === params[1]);
      if (row) row.items = params[0];
    } else if (sql.startsWith('DELETE FROM inventory_ground')) {
      state.ground = state.ground.filter(row => sql.includes('expires_at')
        ? new Date(row.expires_at instanceof Date ? row.expires_at.getTime() : row.expires_at as string).getTime() > (params[0] as Date).getTime()
        : row.id !== params[0]);
    }
    return { affectedRows: 1, insertId: state.nextId++ };
  }
  const db: Db = {
    async query<T>(sql: string, params: unknown[] = []) {
      calls.push({ sql, params });
      return (sql.includes('inventory_ground') ? state.ground : sql.includes('character_quickslots') ? state.quick : state.rows) as T[];
    },
    execute: (sql, params = []) => execute(sql, params),
    async transaction<T>(fn: (tx: Db) => Promise<T>) {
      const transaction = ++state.transactions;
      return fn({ ...db, execute: (sql, params = []) => execute(sql, params, transaction) });
    },
  };
  return { db, calls, state };
}
