import { describe, expect, it } from 'vitest';
import type { IdentityProvider } from '@cyberrp/sdk/types';
import { devProvider } from '../../src/identity/dev-provider';
import { IdentityRegistry } from '../../src/identity/identity-registry';

describe('dev provider', () => {
  it('derives externalId from ip and nickname, non interactive', async () => {
    expect(devProvider.name).toBe('dev');
    expect(devProvider.interactive).toBe(false);
    expect(
      await devProvider.authenticate({ id: 1, ip: '1.2.3.4', nickname: 'Bob' }),
    ).toEqual({ ok: true, externalId: '1.2.3.4:Bob' });
  });
});

describe('IdentityRegistry', () => {
  const mk = (name: string): IdentityProvider => ({
    name,
    interactive: false,
    authenticate: async () => ({ ok: false, reason: 'x' }),
  });

  it('registers, gets and unregisters by owner', () => {
    const r = new IdentityRegistry();
    const a = mk('a');
    const b = mk('b');
    r.register(a, 'core');
    r.register(b, 'ext');
    expect(r.get('a')).toBe(a);
    r.unregisterOwner('ext');
    expect(r.get('b')).toBeUndefined();
    expect(r.get('a')).toBe(a);
  });

  it('refuses a duplicate provider name', () => {
    const r = new IdentityRegistry();
    r.register(mk('a'), 'core');
    expect(() => r.register(mk('a'), 'ext')).toThrow(/already registered/);
  });
});
