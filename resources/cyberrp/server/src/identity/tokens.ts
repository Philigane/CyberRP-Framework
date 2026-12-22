import { createHash, randomBytes } from 'node:crypto';

export function hashToken(t: string): string {
  return createHash('sha256').update(t).digest('hex');
}

/** `token` goes to the client; only `hash` is ever stored. */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}
