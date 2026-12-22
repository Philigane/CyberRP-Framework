import type { Db } from '@cyberrp/sdk/types';
import { expect, it, vi } from 'vitest';
import { loadAdminGroups } from '../src/admin/groups';

it('loads existing grants and applies queued changes only after storage succeeds', async () => {
  const persisted = new Map([[12, "admin"]]);
  const db = {
    query: async (_sql: string, params?: number[]) => params
      ? ([7, 12].includes(params[0]!) ? [{ id: params[0] }] : [])
      : [...persisted].map(([account_id, role]) => ({ account_id, role })),
    execute: vi.fn(async (sql: string, [accountId, role]: [number, string]) => {
      if (sql.startsWith('INSERT')) persisted.set(accountId, role);
      else persisted.delete(accountId);
    }),
  };
  const groups = await loadAdminGroups(db as unknown as Db);
  expect(groups.get(12)).toBe('admin');
  expect(groups.get(7)).toBe('user');
  await expect(groups.set(10, 'admin')).resolves.toBe(false);
  expect(db.execute).not.toHaveBeenCalled();

  db.execute.mockRejectedValueOnce(new Error('write failed'));
  await expect(groups.set(7, 'admin')).rejects.toThrow('write failed');
  expect(groups.get(7)).toBe('user');

  const grant = groups.set(7, 'admin');
  const revoke = groups.set(7, 'user');
  await Promise.all([grant, revoke]);
  expect(groups.get(7)).toBe('user');
  expect(persisted.has(7)).toBe(false);

  await groups.set(7, 'admin');
  const reloaded = await loadAdminGroups(db as unknown as Db);
  expect(reloaded.get(7)).toBe('admin');
  await groups.set(7, 'superadmin');
  expect((await loadAdminGroups(db as unknown as Db)).get(7)).toBe('superadmin');
});
