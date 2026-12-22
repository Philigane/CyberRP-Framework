import { describe, expect, it, vi } from 'vitest';

const createPool = vi.fn((_opts: unknown) => ({ query: async () => [] }));
vi.mock('mariadb', () => ({ createPool: (opts: unknown) => createPool(opts) }));

const { createMariaDb } = await import('../../src/db/mariadb-db');

const cfg = {
  host: 'db',
  port: 3306,
  database: 'cyberrp',
  user: 'u',
  password: 'p',
};

describe('createMariaDb pool options', () => {
  it('never echoes query parameters in driver errors (password and token hashes)', async () => {
    await createMariaDb(cfg);
    expect(createPool).toHaveBeenCalledWith(expect.objectContaining({ logParam: false }));
  });

  it('lets idle connections drain, so an orphaned pool after a hot reload empties itself', async () => {
    createPool.mockClear();
    await createMariaDb(cfg);
    const opts = createPool.mock.calls[0]![0] as { minimumIdle?: number; idleTimeout?: number };
    expect(opts.minimumIdle).toBe(0);
    expect(opts.idleTimeout).toBeGreaterThan(0);
    expect(opts.idleTimeout).toBeLessThanOrEqual(120);
  });
});
