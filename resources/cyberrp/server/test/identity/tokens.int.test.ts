import { describe, expect, it } from 'vitest';
import { resolveAccount } from '../../src/repos/accounts.repo';
import { findToken, insertToken } from '../../src/repos/credentials.repo';
import { hashToken, newToken } from '../../src/identity/tokens';
import { testDbUrl, useTestDb } from '../repos/helpers';

describe.skipIf(!testDbUrl)('login tokens (integration)', () => {
  const t = useTestDb();

  it('insertToken -> findToken round-trips expiresAt within 1 s', async () => {
    const { accountId } = await resolveAccount(t.db, 'local', 'alice', 'fr');
    const { token, hash } = newToken();
    const expiresAt = new Date(Date.now() + 30 * 86_400_000);
    await insertToken(t.db, accountId, hash, expiresAt);
    const found = await findToken(t.db, hashToken(token));
    expect(found?.accountId).toBe(accountId);
    expect(
      Math.abs((found?.expiresAt.getTime() ?? 0) - expiresAt.getTime()),
    ).toBeLessThan(1000);
  });
});
