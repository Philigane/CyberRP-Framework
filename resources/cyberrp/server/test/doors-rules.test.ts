import { expect, it } from 'vitest';
import { canUse } from '../src/doors/rules';
import type { Door } from '../../shared/doors';

const d: Door = {
  hash: '18446744073709551615',
  label: 'Clouds',
  owner: { kind: 'character', id: 7 },
  minRank: 2,
  state: 'closed',
  position: { x: 1, y: 0, z: 0 },
};
it('matches only the owner', () => {
  expect(canUse(d, 7, [])).toBe(true);
  expect(canUse(d, 8, [])).toBe(false);
});
it.each([
  ['faction', 2, false, true],
  ['company', 2, true, true],
  ['company', 2, false, false],
  ['faction', 1, true, false],
  ['free', 3, true, false],
] as const)('%s rank %s duty %s', (kind, rank, onDuty, allowed) => {
  expect(
    canUse({ ...d, owner: { kind: 'organization', id: 9 } }, 7, [{ orgId: 9, kind, rank, onDuty }]),
  ).toBe(allowed);
});
