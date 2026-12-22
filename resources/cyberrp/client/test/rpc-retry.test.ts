import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callWithRetry,
  DEFAULT_RETRY_DELAYS,
  isTransientRpcError,
} from '../src/rpc/retry';

/** What the game logs after a load freeze: the timeout's reason is lost. */
const aborted = () =>
  Object.assign(new Error('Request aborted'), { name: 'RpcError', code: 'UNKNOWN' });
const timedOut = () =>
  Object.assign(new Error('RPC call x:1 timed out after 10000ms'), {
    name: 'RpcError',
    code: 'TIMEOUT',
  });
const forbidden = () =>
  Object.assign(new Error('Forbidden'), { name: 'RpcError', code: 'FORBIDDEN' });

describe('isTransientRpcError', () => {
  it('treats aborts, timeouts and a full queue as transient', () => {
    expect(isTransientRpcError(aborted())).toBe(true);
    expect(isTransientRpcError(timedOut())).toBe(true);
    expect(
      isTransientRpcError(
        Object.assign(new Error('Too many pending requests'), {
          code: 'TOO_MANY_PENDING_REQUESTS',
        }),
      ),
    ).toBe(true);
  });

  it('leaves real server answers and odd values alone', () => {
    expect(isTransientRpcError(forbidden())).toBe(false);
    expect(isTransientRpcError(new Error('boom'))).toBe(false);
    expect(isTransientRpcError(undefined)).toBe(false);
    expect(isTransientRpcError('Request aborted')).toBe(false);
  });
});

describe('callWithRetry', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('resolves at once when the first call works', async () => {
    const call = vi.fn().mockResolvedValue('ok');
    await expect(callWithRetry(call)).resolves.toBe('ok');
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('retries a request aborted by a load freeze, with growing delays', async () => {
    const call = vi
      .fn()
      .mockRejectedValueOnce(aborted())
      .mockRejectedValueOnce(timedOut())
      .mockResolvedValueOnce(42);
    const onRetry = vi.fn();
    const result = callWithRetry(call, { delays: [100, 500], onRetry });
    await vi.advanceTimersByTimeAsync(0);
    expect(call).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(99);
    expect(call).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(call).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(499);
    expect(call).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe(42);
    expect(call).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenNthCalledWith(1, 1, 100, expect.any(Error));
    expect(onRetry).toHaveBeenNthCalledWith(2, 2, 500, expect.any(Error));
  });

  it('gives up after the last delay and rejects with the last error', async () => {
    const last = aborted();
    const call = vi
      .fn()
      .mockRejectedValueOnce(aborted())
      .mockRejectedValueOnce(aborted())
      .mockRejectedValueOnce(last);
    const result = callWithRetry(call, { delays: [10, 20] });
    const settled = expect(result).rejects.toBe(last);
    await vi.advanceTimersByTimeAsync(1_000);
    await settled;
    expect(call).toHaveBeenCalledTimes(3);
  });

  it('does not retry an error the server meant', async () => {
    const error = forbidden();
    const call = vi.fn().mockRejectedValue(error);
    await expect(callWithRetry(call, { delays: [10] })).rejects.toBe(error);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('stops retrying once the request is stale', async () => {
    const error = aborted();
    const call = vi.fn().mockRejectedValue(error);
    let stale = false;
    const result = callWithRetry(call, { delays: [100, 100], stale: () => stale });
    const settled = expect(result).rejects.toBe(error);
    await vi.advanceTimersByTimeAsync(50);
    stale = true;
    await vi.advanceTimersByTimeAsync(1_000);
    await settled;
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('accepts a custom retryable test', async () => {
    const call = vi
      .fn()
      .mockRejectedValueOnce(new Error('flaky'))
      .mockResolvedValueOnce('ok');
    const result = callWithRetry(call, { delays: [5], retryable: () => true });
    await vi.advanceTimersByTimeAsync(5);
    await expect(result).resolves.toBe('ok');
  });

  it('defaults to a few bounded tries that outlast a ~11 s freeze', () => {
    expect(DEFAULT_RETRY_DELAYS.length).toBeGreaterThanOrEqual(2);
    expect(DEFAULT_RETRY_DELAYS.length).toBeLessThanOrEqual(5);
    const total = DEFAULT_RETRY_DELAYS.reduce((sum, ms) => sum + ms, 0);
    expect(total).toBeGreaterThanOrEqual(11_000);
    expect(total).toBeLessThanOrEqual(60_000);
    for (let i = 1; i < DEFAULT_RETRY_DELAYS.length; i++)
      expect(DEFAULT_RETRY_DELAYS[i]).toBeGreaterThanOrEqual(DEFAULT_RETRY_DELAYS[i - 1]);
  });
});
