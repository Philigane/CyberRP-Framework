import { describe, expect, it } from 'vitest';
import { CREATION_STEP_COUNT, stepCounter } from '../src/lib/views';

describe('creation step counter', () => {
  it('places the four steps of the creation flow', () => {
    expect(stepCounter('identity')).toEqual({ index: 1, total: 4 });
    expect(stepCounter('origin')).toEqual({ index: 2, total: 4 });
    expect(stepCounter('appearance')).toEqual({ index: 3, total: 4 });
    expect(stepCounter('outfit')).toEqual({ index: 4, total: 4 });
  });

  it('gives no position to the steps outside the count', () => {
    expect(stepCounter('description')).toBeNull();
    expect(stepCounter('')).toBeNull();
    expect(stepCounter('unknown')).toBeNull();
  });

  it('counts four steps', () => {
    expect(CREATION_STEP_COUNT).toBe(4);
  });
});
