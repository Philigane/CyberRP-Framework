import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDraftSaver } from '../src/lib/draft-saver';

describe('draft saver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sends only the last value after the debounce', () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const saver = createDraftSaver<string>(send, vi.fn(), 500);
    saver.schedule('a');
    saver.schedule('ab');
    vi.advanceTimersByTime(499);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('ab');
  });

  it('flush sends the pending value at once and nothing twice', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const saver = createDraftSaver<string>(send, vi.fn(), 500);
    saver.schedule('abc');
    await saver.flush();
    expect(send).toHaveBeenCalledWith('abc');
    vi.advanceTimersByTime(1000);
    await saver.flush();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('discard drops the pending value', () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const saver = createDraftSaver<string>(send, vi.fn(), 500);
    saver.schedule('x');
    saver.discard();
    vi.advanceTimersByTime(1000);
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a failed save', async () => {
    const onError = vi.fn();
    const saver = createDraftSaver<string>(() => Promise.reject(new Error('down')), onError, 500);
    saver.schedule('x');
    await saver.flush();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
