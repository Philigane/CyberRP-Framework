import { describe, expect, it, vi } from 'vitest';
import { createBodyReporter } from '../src/body';

vi.mock('../src/mp', () => ({ mp: {} }));

function setup(reads: ('male' | 'female' | undefined)[]) {
  const timers: (() => void)[] = [];
  const send = vi.fn(async () => {});
  const log = vi.fn();
  const read = vi.fn(() => reads.shift());
  const r = createBodyReporter({
    read,
    send,
    log,
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => timers.pop(),
  });
  return { r, send, log, read, timers };
}

describe('body reporter', () => {
  it('reports the sex right away when readable', () => {
    const { r, send } = setup(['female']);
    r.onCreationShown('identity');
    expect(send).toHaveBeenCalledWith('female');
  });

  it('ignores other steps', () => {
    const { r, send, read } = setup(['male']);
    r.onCreationShown('description');
    expect(read).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('retries a failed read, then reports', () => {
    const { r, send, timers } = setup([undefined, undefined, 'male']);
    r.onCreationShown('identity');
    expect(send).not.toHaveBeenCalled();
    timers.pop()!();
    timers.pop()!();
    expect(send).toHaveBeenCalledWith('male');
  });

  it('gives up after 5 retries and logs', () => {
    const { r, send, log, read, timers } = setup([]);
    r.onCreationShown('identity');
    while (timers.length) timers.pop()!();
    expect(read).toHaveBeenCalledTimes(6);
    expect(send).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('could not be read'));
  });
});
