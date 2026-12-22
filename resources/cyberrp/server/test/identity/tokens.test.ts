import { describe, expect, it } from 'vitest';
import { hashToken, newToken } from '../../src/identity/tokens';

describe('tokens', () => {
  it('newToken returns a base64url token and its sha-256 hex hash', () => {
    const { token, hash } = newToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hash);
    expect(newToken().token).not.toBe(token);
  });
});
