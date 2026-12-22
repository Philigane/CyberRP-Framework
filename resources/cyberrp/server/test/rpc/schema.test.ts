import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { optional } from '../../src/rpc/schema';

describe('optional', () => {
  const hello = z.object({ token: optional(z.string().max(512)), locale: optional(z.enum(['fr', 'en'])) });

  it('reads a null sent by the native transport as absent', () => {
    expect(hello.parse({ token: null, locale: null })).toEqual({ token: undefined, locale: undefined });
  });

  it('accepts a missing key and keeps a present value', () => {
    expect(hello.parse({ locale: 'fr' })).toEqual({ token: undefined, locale: 'fr' });
    expect(hello.parse({ token: 'abc' }).token).toBe('abc');
  });

  it('still rejects a wrong value', () => {
    expect(hello.safeParse({ locale: 'de' }).success).toBe(false);
  });
});
