import { describe, expect, it, vi } from 'vitest';
import { installHooks, type HookHandlers } from '../src/inventory/hooks';

describe('grenade signal', () => {
  it('counts the shot of V and the release of V, not the shot of someone else', () => {
    delete (globalThis as { __cyberrpInventoryHooks?: unknown }).__cyberrpInventoryHooks;
    const callbacks = new Map<string, (self: unknown, ...a: unknown[]) => void>();
    const me = { GetEntityID: () => ({ hash: 1 }) };
    const other = { GetEntityID: () => ({ hash: 2 }) };
    const mp = { game: {
      GetPlayerObject: () => me,
      observeBefore: (cls: string, method: string, cb: (self: unknown) => void) => { callbacks.set(cls + '.' + method, cb); },
      observeAfter: (cls: string, method: string, cb: (self: unknown) => void) => { callbacks.set(cls + '.' + method, cb); },
    } };
    const thrown = vi.fn();
    installHooks(mp as never, { thrown } as unknown as HookHandlers, vi.fn());
    callbacks.get('BaseGrenade.OnShoot')!({ GetUser: () => me });
    expect(thrown).toHaveBeenCalledTimes(1);
    callbacks.get('BaseGrenade.OnShoot')!({ GetUser: () => other });
    expect(thrown).toHaveBeenCalledTimes(1);
    callbacks.get('BaseGrenade.OnReleaseRequestEvent')!({ GetUser: () => me });
    expect(thrown).toHaveBeenCalledTimes(2);
  });
});
