import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ready = vi.fn();
vi.mock('../src/rpc/server', () => ({ server: { inventory: { ready: { call: ready } } } }));

const { inventoryMirror } = await import('../src/rpc/inventory');

const aborted = () =>
  Object.assign(new Error('Request aborted'), { name: 'RpcError', code: 'UNKNOWN' });
const mirror = (spawnId: number) => ({ spawnId }) as never;

describe('inventory ready after a load freeze', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    ready.mockReset();
    inventoryMirror.clear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks again and delivers the mirror', async () => {
    ready.mockRejectedValueOnce(aborted()).mockResolvedValueOnce(mirror(3));
    const seen = vi.fn();
    const stop = inventoryMirror.subscribe(seen);
    const done = inventoryMirror.ready();
    await vi.advanceTimersByTimeAsync(30_000);
    await done;
    expect(ready).toHaveBeenCalledTimes(2);
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ spawnId: 3 }));
    stop();
  });

  it('drops the retry once a newer ready or a clear came', async () => {
    ready.mockRejectedValue(aborted());
    const done = inventoryMirror.ready();
    await vi.advanceTimersByTimeAsync(0);
    inventoryMirror.clear();
    await vi.advanceTimersByTimeAsync(30_000);
    await done;
    expect(ready).toHaveBeenCalledTimes(1);
  });
});
