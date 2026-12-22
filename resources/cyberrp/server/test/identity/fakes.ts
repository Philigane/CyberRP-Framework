import type { Db } from '../../src/db/db';
import type { LocalProviderRepos } from '../../src/identity/local-provider';

/** In-memory stand-in for the account/credential/token repositories. */
export function createFakeRepos() {
  const identities = new Map<string, number>();
  const creds = new Map<string, { accountId: number; passwordHash: string }>();
  const tokens = new Map<string, { accountId: number; expiresAt: Date }>();
  let nextId = 1;

  const repos: LocalProviderRepos = {
    resolveAccount: async (_db, provider, externalId, locale) => {
      const key = `${provider}:${externalId}`;
      const existing = identities.get(key);
      if (existing) return { accountId: existing, locale, created: false };
      const accountId = nextId++;
      identities.set(key, accountId);
      return { accountId, locale, created: true };
    },
    findCredentials: async (_db, username) => {
      const c = creds.get(username);
      return c
        ? { accountId: c.accountId, username, passwordHash: c.passwordHash }
        : undefined;
    },
    findCredentialsByAccount: async (_db, accountId) => {
      for (const [username, c] of creds) {
        if (c.accountId === accountId) {
          return { accountId, username, passwordHash: c.passwordHash };
        }
      }
      return undefined;
    },
    insertCredentials: async (_tx, accountId, username, passwordHash) => {
      creds.set(username, { accountId, passwordHash });
    },
    insertToken: async (_db, accountId, tokenHash, expiresAt) => {
      tokens.set(tokenHash, { accountId, expiresAt });
    },
    findToken: async (_db, tokenHash) => tokens.get(tokenHash),
    deleteToken: async (_db, tokenHash) => {
      tokens.delete(tokenHash);
    },
  };
  const db: Db = {
    query: async () => [],
    execute: async () => ({ affectedRows: 0, insertId: 0 }),
    transaction: (fn) => fn(db),
  };
  return { db, repos, tokens, creds };
}
