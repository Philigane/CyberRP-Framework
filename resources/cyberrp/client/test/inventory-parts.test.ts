import { expect, it } from 'vitest';
import { isFixedPartFailure, partsToInstall } from '../src/inventory/parts';
it('partsToInstall skips parts equal to the preset default', () => {
  const defaults = [{ slot: 'Receiver', item: 'Items.Receiver' }, { slot: 'Scope', item: 'Items.ScopeOld' }];
  expect(partsToInstall(defaults, [{ ...defaults[0]! }, { slot: 'Scope', item: 'Items.ScopeNew' }]))
    .toEqual({ install: [{ slot: 'Scope', item: 'Items.ScopeNew' }] });
  expect(isFixedPartFailure(false)).toBe(true);
  expect(isFixedPartFailure(true)).toBe(false);
});
