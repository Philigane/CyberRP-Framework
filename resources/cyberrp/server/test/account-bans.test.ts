import type { Db } from '@cyberrp/sdk/types';
import { expect, it } from 'vitest';
import { loadAccountBans } from '../src/admin/bans';

it('loads and removes a persisted ban and refuses to ban an unknown account', async () => {
  const stored = new Set<number>();
  const db = {
    query: async (_sql: string, params?: number[]) =>
      params ? (params[0] === 8 ? [{ id: 8 }] : []) : [...stored].map((id) => ({ account_id: id })),
    execute: async (sql: string, [id]: [number]) => {
      if (sql.startsWith('DELETE')) return { affectedRows: Number(stored.delete(id)) };
      stored.add(id);
      return { affectedRows: 1 };
    },
  } as unknown as Db;
  const bans = await loadAccountBans(db);
  expect(await bans.set(99, 'Unknown')).toBe(false);
  expect(await bans.set(8, 'Test reason', 7)).toBe(true);
  expect(bans.has(8)).toBe(true);

  const restarted = await loadAccountBans(db);
  expect(restarted.has(8)).toBe(true);
  expect(await restarted.set(8)).toBe(true);
  expect(restarted.has(8)).toBe(false);
  expect(await restarted.set(8)).toBe(false);
});
