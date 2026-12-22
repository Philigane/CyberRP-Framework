import { describe, expect, it, vi } from 'vitest';
import { createHooks } from '../../src/money/hooks';

const input = { characterId: 1, number: 'MB-1111-2222', to: null, amount: 10, machineId: 'm1' };

describe('money hooks', () => {
  it('accepts for free without hooks', () => {
    expect(createHooks().run('withdraw', input)).toEqual({ ok: true, fee: 0 });
  });
  it('adds up the fees in registration order', () => {
    const hooks = createHooks();
    hooks.register('a', 'withdraw', () => ({ fee: 5 }));
    hooks.register('b', 'withdraw', () => ({ fee: 10 }));
    hooks.register('b', 'deposit', () => ({ refuse: 'not me' }));
    expect(hooks.run('withdraw', input)).toEqual({ ok: true, fee: 15 });
  });
  it('the first refusal wins over later fees and later hooks do not run', () => {
    const hooks = createHooks();
    const later = vi.fn(() => ({ fee: 3 }));
    hooks.register('a', 'transfer', () => ({ refuse: 'closed for audit' }));
    hooks.register('b', 'transfer', later);
    expect(hooks.run('transfer', input)).toEqual({ ok: false, reason: 'hook', message: 'closed for audit' });
    expect(later).not.toHaveBeenCalled();
  });
  it('a refusal after a fee is still a refusal', () => {
    const hooks = createHooks();
    hooks.register('a', 'open', () => ({ fee: 5 }));
    hooks.register('b', 'open', () => ({ refuse: 'no' }));
    expect(hooks.run('open', { ...input, number: null })).toMatchObject({ ok: false, reason: 'hook', message: 'no' });
  });
  it('treats a void answer as no fee', () => {
    const hooks = createHooks();
    hooks.register('a', 'close', () => undefined);
    expect(hooks.run('close', input)).toEqual({ ok: true, fee: 0 });
  });
  it('a throwing hook refuses and is logged', () => {
    const log = vi.fn();
    const hooks = createHooks({ log });
    hooks.register('a', 'withdraw', () => { throw new Error('boom'); });
    expect(hooks.run('withdraw', input)).toEqual({ ok: false, reason: 'hook' });
    expect(log).toHaveBeenCalled();
  });
  it.each([
    ['negative', { fee: -1 }], ['fraction', { fee: 1.5 }], ['NaN', { fee: NaN }], ['unsafe', { fee: 2 ** 53 }],
    ['string fee', { fee: '5' }], ['unknown shape', { hello: 1 }], ['null', null], ['number', 7], ['promise', Promise.resolve({ fee: 1 })],
  ])('an invalid answer (%s) refuses and is logged', (_name, answer) => {
    const log = vi.fn();
    const hooks = createHooks({ log });
    hooks.register('a', 'withdraw', () => answer as never);
    expect(hooks.run('withdraw', input)).toEqual({ ok: false, reason: 'hook' });
    expect(log).toHaveBeenCalled();
  });
  it('refuses when the fees overflow', () => {
    const hooks = createHooks({ log: () => {} });
    hooks.register('a', 'withdraw', () => ({ fee: Number.MAX_SAFE_INTEGER }));
    hooks.register('b', 'withdraw', () => ({ fee: 1 }));
    expect(hooks.run('withdraw', input)).toEqual({ ok: false, reason: 'hook' });
  });
  it('hands each hook its own copy of the input', () => {
    const hooks = createHooks();
    hooks.register('a', 'withdraw', i => { (i as { amount: number }).amount = 999; });
    const seen = vi.fn();
    hooks.register('b', 'withdraw', i => { seen(i.amount); });
    hooks.run('withdraw', input);
    expect(seen).toHaveBeenCalledWith(10);
  });
  it('unregisters one hook, or every hook of an owner', () => {
    const hooks = createHooks();
    const off = hooks.register('a', 'withdraw', () => ({ fee: 1 }));
    hooks.register('b', 'withdraw', () => ({ fee: 2 }));
    hooks.register('b', 'deposit', () => ({ fee: 4 }));
    off();
    expect(hooks.run('withdraw', input)).toEqual({ ok: true, fee: 2 });
    hooks.releaseOwner('b');
    expect(hooks.run('withdraw', input)).toEqual({ ok: true, fee: 0 });
    expect(hooks.run('deposit', input)).toEqual({ ok: true, fee: 0 });
  });
});
