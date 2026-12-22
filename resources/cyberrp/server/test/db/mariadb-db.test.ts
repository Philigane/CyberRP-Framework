import type * as mariadb from 'mariadb';
import { describe, expect, it, vi } from 'vitest';
import { dbFromPool, waitForDb } from '../../src/db/mariadb-db';

describe('dbFromPool transaction', () => {
  it('rethrows the original error when rollback fails, and releases', async () => {
    const release = vi.fn(async () => {});
    const conn = {
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {
        throw new Error('rollback failed');
      },
      release,
    };
    const pool = { getConnection: async () => conn } as unknown as mariadb.Pool;
    await expect(
      dbFromPool(pool).transaction(async () => {
        throw new Error('original');
      }),
    ).rejects.toThrow('original');
    expect(release).toHaveBeenCalled();
  });
});

describe('waitForDb', () => {
  const down = new Error('pool timeout');

  it('retries until the database answers', async () => {
    const query = vi.fn().mockRejectedValueOnce(down).mockResolvedValue([]);
    const log = vi.fn();
    await waitForDb({ query }, { delayMs: 0, log });
    expect(query).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('pool timeout'));
  });

  it('gives up with the driver error after the last attempt', async () => {
    const query = vi.fn().mockRejectedValue(down);
    await expect(
      waitForDb({ query }, { attempts: 3, delayMs: 0, log: () => {} }),
    ).rejects.toBe(down);
    expect(query).toHaveBeenCalledTimes(3);
  });
});
