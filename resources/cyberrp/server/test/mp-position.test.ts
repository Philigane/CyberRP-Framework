import { describe, expect, it } from 'vitest';
import { readMpPosition } from '../src/mp-position';

describe('readMpPosition', () => {
  it('reads the [x, y, z] tuple the server runtime gives', () => {
    expect(readMpPosition([1, -2.5, 3])).toEqual({ x: 1, y: -2.5, z: 3 });
  });

  it.each([
    ['nothing', undefined],
    ['an object', { x: 1, y: 2, z: 3 }],
    ['a short tuple', [1, 2]],
    ['a non-finite coordinate', [1, Number.NaN, 3]],
    ['a non-number coordinate', [1, null, 3]],
    ['the runtime placeholder', [0, 0, 0]],
  ])('returns undefined for %s', (_what, raw) => {
    expect(readMpPosition(raw)).toBeUndefined();
  });
});
