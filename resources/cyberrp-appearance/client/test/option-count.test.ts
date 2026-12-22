import { describe, expect, it } from 'vitest';
import { discoverCount, infoValueCount } from '../src/game/option-count';

/** An option with `count` values: setting an out-of-range value is refused (the read-back differs). */
function option(count: number, behaviour: 'refuse' | 'wrap' | 'clamp' = 'refuse') {
  let current = 0;
  let applies = 0;
  return {
    read: () => current,
    apply(index: number) {
      applies++;
      if (index < count) current = index;
      else if (behaviour === 'wrap') current = index % count;
      else if (behaviour === 'clamp') current = count - 1;
    },
    get applies() {
      return applies;
    },
    get current() {
      return current;
    },
  };
}

describe('discoverCount', () => {
  for (const behaviour of ['refuse', 'wrap', 'clamp'] as const) {
    it(`finds the count whatever the game does past the end (${behaviour})`, () => {
      for (const count of [1, 2, 3, 5, 8, 17, 64, 100]) {
        const o = option(count, behaviour);
        expect(discoverCount({ read: o.read, apply: o.apply })).toBe(count);
      }
    });
  }

  it('puts the original value back', () => {
    const o = option(10);
    o.apply(6);
    discoverCount({ read: o.read, apply: o.apply });
    expect(o.current).toBe(6);
  });

  it('does not spend one apply per value', () => {
    const o = option(100);
    discoverCount({ read: o.read, apply: o.apply });
    expect(o.applies).toBeLessThan(30);
  });

  it('gives up (undefined) past the cap', () => {
    const o = option(10_000);
    expect(discoverCount({ read: o.read, apply: o.apply, cap: 64 })).toBeUndefined();
  });
});

describe('infoValueCount', () => {
  it('reads the count from the values listed by the option info', () => {
    expect(infoValueCount({ name: 'hairstyle', definitions: [{}, {}, {}] })).toEqual({ count: 3, from: 'definitions' });
    expect(infoValueCount({ name: 'nose', morphNames: [{}, {}] })).toEqual({ count: 2, from: 'morphNames' });
    expect(infoValueCount({ name: 'beard', options: [{}, {}, {}, {}] })).toEqual({ count: 4, from: 'options' });
  });

  it('gives nothing when the info lists no values or cannot be read', () => {
    expect(infoValueCount(undefined)).toBeUndefined();
    expect(infoValueCount({ name: 'x' })).toBeUndefined();
    expect(infoValueCount({ name: 'x', definitions: [] })).toBeUndefined();
    const throwing = {
      get definitions(): unknown {
        throw new Error('not a field of this class');
      },
      options: [{}, {}],
    };
    expect(infoValueCount(throwing)).toEqual({ count: 2, from: 'options' });
  });

  it('accepts array-like lists (handles from the game)', () => {
    expect(infoValueCount({ definitions: { length: 5 } })).toEqual({ count: 5, from: 'definitions' });
  });
});
