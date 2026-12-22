import { describe, expect, it, vi } from 'vitest';
import { preRegisterEvents } from '../../src/events/early-events';

function fakeMp() {
  const listeners = new Map<string, ((...a: any[]) => void)[]>();
  return {
    listeners,
    events: {
      on: vi.fn((e: string, h: (...a: any[]) => void) => {
        listeners.set(e, [...(listeners.get(e) ?? []), h]);
      }),
      emit: vi.fn((e: string, ...a: any[]) => {
        for (const h of listeners.get(e) ?? []) h(...a);
      }),
    },
  };
}

describe('preRegisterEvents', () => {
  it('registers one runtime listener per event immediately', () => {
    const mp = fakeMp();
    preRegisterEvents(mp, ['cyberrp:handshake', 'resourceStop']);
    expect(mp.events.on).toHaveBeenCalledTimes(2);
    expect([...mp.listeners.keys()]).toEqual(['cyberrp:handshake', 'resourceStop']);
  });

  it('ignores events until a handler is attached, then forwards every argument', () => {
    const mp = fakeMp();
    const events = preRegisterEvents(mp, ['cyberrp:handshake']);
    expect(() => mp.events.emit('cyberrp:handshake', 1, 'x', () => {})).not.toThrow();
    const h = vi.fn();
    events.on('cyberrp:handshake', h);
    const reply = () => {};
    mp.events.emit('cyberrp:handshake', 1, 'owner', reply);
    expect(h).toHaveBeenCalledWith(1, 'owner', reply);
    // no extra runtime listener for a pre-registered event
    expect(mp.events.on).toHaveBeenCalledTimes(1);
  });

  it('passes other events straight to the runtime and emits through it', () => {
    const mp = fakeMp();
    const events = preRegisterEvents(mp, ['resourceStop']);
    const h = vi.fn();
    events.on('other', h);
    events.emit('other', 42);
    expect(mp.events.on).toHaveBeenCalledWith('other', h);
    expect(h).toHaveBeenCalledWith(42);
  });

  it('keeps calling the other handlers when one throws', () => {
    const mp = fakeMp();
    const log = vi.fn();
    const events = preRegisterEvents(mp, ['resourceStop'], log);
    const second = vi.fn();
    events.on('resourceStop', () => {
      throw new Error('boom');
    });
    events.on('resourceStop', second);
    mp.events.emit('resourceStop');
    expect(second).toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/resourceStop/), expect.any(Error));
  });
});

describe('preRegisterEvents results', () => {
  it('returns the handlers results combined, isolating failures', async () => {
    const calls: ((...a: any[]) => unknown)[] = [];
    const mp = {
      events: {
        on: (_e: string, h: (...a: any[]) => unknown) => void calls.push(h),
        emit: vi.fn(),
      },
    };
    const log = vi.fn();
    const events = preRegisterEvents(mp, ['resourceStop'], log);
    let done = false;
    events.on('resourceStop', () =>
      new Promise<void>((r) => setTimeout(() => {
        done = true;
        r();
      }, 5)),
    );
    events.on('resourceStop', () => Promise.reject(new Error('async boom')));
    events.on('resourceStop', () => {
      throw new Error('sync boom');
    });
    const result = calls[0]!() as Promise<unknown>;
    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toBeDefined();
    expect(done).toBe(true);
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('off detaches a handler from a pre-registered event', () => {
    const mp = fakeMp();
    const events = preRegisterEvents(mp, ['cyberrp:handshake']);
    const h = vi.fn();
    events.on('cyberrp:handshake', h);
    events.off('cyberrp:handshake', h);
    mp.events.emit('cyberrp:handshake', 1);
    expect(h).not.toHaveBeenCalled();
  });
});
