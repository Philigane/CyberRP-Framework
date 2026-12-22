import { describe, expect, it, vi } from 'vitest';
import { createHooks } from '../../src/money/hooks';
import { createMoneySdk } from '../../src/money/sdk';

function setup() {
  const money = {
    accountsOf: vi.fn(() => [{ id: 9, number: 'MB-1111-2222', kind: 'personal', label: null, balance: 3, holders: [1], closed: false }]),
    byNumber: vi.fn(() => undefined),
    history: vi.fn(async () => []),
    credit: vi.fn(() => ({ ok: true, balance: 1 })),
    debit: vi.fn(),
    transferBetween: vi.fn(),
    open: vi.fn(async () => ({ ok: true, balance: 0, number: 'MB-3333-4444' })),
    openCompany: vi.fn(),
    closeAccount: vi.fn(),
    setHolders: vi.fn(),
  };
  const hooks = createHooks();
  return { money, hooks, sdk: createMoneySdk({ money: money as never, hooks }) };
}

describe('money SDK namespace', () => {
  it('exposes accounts without internal ids', () => {
    const { sdk } = setup();
    expect(sdk.forOwner('r').accounts(1)).toEqual([
      { number: 'MB-1111-2222', kind: 'personal', label: null, balance: 3, holders: [1], closed: false }]);
  });
  it('journals the calling resource and runs no hook', () => {
    const { sdk, money, hooks } = setup();
    const run = vi.spyOn(hooks, 'run');
    expect(sdk.forOwner('my-res').credit('MB-1111-2222', 5, 'bonus')).toEqual({ ok: true, balance: 1 });
    expect(money.credit).toHaveBeenCalledWith('MB-1111-2222', 5, { source: 'my-res' }, 'bonus');
    expect(run).not.toHaveBeenCalled();
  });
  it('debits with the machine rules: closed accounts stay refused', () => {
    const { sdk, money } = setup();
    sdk.forOwner('my-res').debit('MB-1111-2222', 5, 'rent');
    expect(money.debit).toHaveBeenCalledExactlyOnceWith('MB-1111-2222', 5, { source: 'my-res' }, 'rent');
  });
  it('opens a personal account without fee for the resource', async () => {
    const { sdk, money } = setup();
    await sdk.forOwner('my-res').openPersonal(4);
    expect(money.open).toHaveBeenCalledWith(4, { machineId: null, source: 'my-res', fee: 0 });
  });
  it('registers hooks per owner and releases them', () => {
    const { sdk, hooks } = setup();
    sdk.forOwner('a').before('withdraw', () => ({ fee: 2 }));
    expect(hooks.run('withdraw', { characterId: 1, number: 'x', to: null, amount: 1, machineId: 'm' })).toEqual({ ok: true, fee: 2 });
    sdk.releaseOwner('a');
    expect(hooks.run('withdraw', { characterId: 1, number: 'x', to: null, amount: 1, machineId: 'm' })).toEqual({ ok: true, fee: 0 });
  });
});
