import { describe, expect, it, vi } from 'vitest';
import { Emitter } from '../../src/core/emitter';

type Ev = { ping(n: number): void };

describe('Emitter', () => {
  it('emitter isolates throwing listeners', () => {
    const log = vi.fn();
    const e = new Emitter<Ev>(log);
    const second = vi.fn();
    e.on(
      'ping',
      () => {
        throw new Error('boom');
      },
      'badres',
    );
    e.on('ping', second);
    e.emit('ping', 7);
    expect(second).toHaveBeenCalledWith(7);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]![0]).toMatch(/ping.*badres/);
  });

  it('unsubscribes and drops listeners by owner', () => {
    const e = new Emitter<Ev>(vi.fn());
    const a = vi.fn();
    const b = vi.fn();
    const off = e.on('ping', a);
    e.on('ping', b, 'x');
    off();
    e.offOwner('x');
    e.emit('ping', 1);
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
  });
});
