import { describe, expect, it } from 'vitest';
import { axisQuaternion, rotateLocal, compose, conjugate, inverse, inverseQuaternion, multiply, normalize, rebase, rotate } from './holster-frame';
import type { HolsterTransform } from './holster-placement';

const identity: HolsterTransform = [0, 0, 0, 0, 0, 0, 1];
const near = (a: readonly number[], b: readonly number[], digits = 10) =>
  a.forEach((value, i) => { expect(value).toBeCloseTo(b[i]!, digits); });
describe('holster frame math', () => {
  it('uses Hamilton order and normalizes rotations without normalizing vectors', () => {
    const s = Math.SQRT1_2;
    near(multiply([s, 0, 0, s], [0, s, 0, s]), [0.5, 0.5, 0.5, 0.5]);
    near(rotate([0, 0, 2*s, 2*s], [3, 0, 0]), [0, 3, 0]);
    near(conjugate([0, 0, 2*s, 2*s]), [0, 0, -s, s]);
    near(multiply([0, 0, s, s], inverseQuaternion([0, 0, s, s])), [0, 0, 0, 1]);
    expect(() => normalize([0, 0, 0, 0])).toThrow('invalid quaternion');
  });
  it('composes translation in the parent rotation and inverts rigid transforms', () => {
    const t: HolsterTransform = [5, 6, 7, 0, 0, Math.SQRT1_2, Math.SQRT1_2];
    near(compose(t, [2, 0, 0, 0, 0, 0, 1]), [5, 8, 7, ...t.slice(3)]);
    near(compose(inverse(t), t), identity);
    near(compose(t, inverse(t)), identity);
  });
  it('preserves world pose across rotated frames and rounds only the final result', () => {
    const chest: HolsterTransform = [10000.123456, -3000.654321, 8, 0.2, 0.3, 0.4, 0.5];
    const target: HolsterTransform = [10000.8, -3001.4, 6, -0.3, 0.2, 0.1, 0.8];
    const local: HolsterTransform = [-0.33, -0.03, 0.22, 0.5, -0.5, 0.5, 0.5];
    const result = rebase(chest, target, local);
    near(compose(target, result), compose(chest, local), 3);
    expect(result.every(n => n === Number(n.toFixed(4)))).toBe(true);
    expect(rebase(identity, identity, [0.123456, 0, 0, 0, 0, 0, 2])).toEqual([0.1235, 0, 0, 0, 0, 0, 1]);
  });
});

it('creates axis rotations in degrees and post-multiplies X then Y then Z', () => {
  const s = Math.SQRT1_2;
  near(axisQuaternion('x', 90), [s, 0, 0, s]);
  near(axisQuaternion('y', -90), [0, -s, 0, s]);
  near(axisQuaternion('z', 450), [0, 0, s, s]);
  near(rotateLocal([0, 0, 0, 1], [90, 90, 90]), [s, 0, s, 0]);
  near(rotateLocal([0, 0, s, s], [90, 0, 0]), [0.5, 0.5, 0.5, 0.5]);
  near(rotateLocal(rotateLocal([0, 0, 0, 1], [90, 0, 0]), [90, 0, 0]), [1, 0, 0, 0]);
  expect(() => axisQuaternion('x', Infinity)).toThrow('invalid angle');
});
