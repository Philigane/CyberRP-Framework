import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/identity/password';

describe('password', () => {
  it('verifyPassword accepts the right password and rejects another', async () => {
    const h = await hashPassword('correct horse');
    expect(h.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(await verifyPassword('correct horse', h)).toBe(true);
    expect(await verifyPassword('wrong horse', h)).toBe(false);
  });

  it('the hash never contains the password', async () => {
    const h = await hashPassword('hunter2hunter2');
    expect(h).not.toContain('hunter2');
    expect(h.split('$')).toHaveLength(6);
  });

  it('rejects a malformed stored hash instead of throwing', async () => {
    expect(await verifyPassword('x', 'garbage')).toBe(false);
  });
});
