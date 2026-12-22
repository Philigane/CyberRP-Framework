import { expect, it } from 'vitest';
import { compose, inverse, multiply, rotate, slotLocal } from './holster-math';
import type { HolsterTransform } from './holster-placement';

const identity = [0, 0, 0, 1] as const;
const turn = [0, 0, Math.SQRT1_2, Math.SQRT1_2] as const;
function near(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((v, i) => { expect(v).toBeCloseTo(expected[i]!); });
}
it('rotates 90 degrees and composes in slot coordinates', () => {
  near(multiply(identity, turn), turn);
  near(multiply(inverse(turn), turn), identity);
  near(rotate(turn, [1, 0, 0]), [0, 1, 0]);
  near(compose([3, 4, 5, ...turn], [1, 0, 0, ...turn]), [3, 5, 5, 0, 0, 1, 0]);
});
it('round trips a world slot through a rotated entity', () => {
  const entity: HolsterTransform = [10, 4, 2, ...turn];
  const slot: HolsterTransform = [8, 7, 3, 1, 0, 0, 0];
  near(compose(entity, slotLocal(entity, slot, [0, 0, 0, ...identity])), slot);
});
