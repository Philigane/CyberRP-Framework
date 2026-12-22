import type { IdentityProvider, Locale } from '@cyberrp/sdk/types';
import { z } from 'zod';
import type { Db } from '../db/db';
import { resolveAccount } from '../repos/accounts.repo';
import {
  deleteToken,
  findCredentials,
  findCredentialsByAccount,
  findToken,
  insertCredentials,
  insertToken,
} from '../repos/credentials.repo';
import { hashPassword, verifyPassword } from './password';
import type { RateLimiter } from './rate-limiter';
import { hashToken, newToken } from './tokens';

/** Repository functions the provider uses; injectable so tests can fake them. */
export type LocalProviderRepos = {
  resolveAccount: typeof resolveAccount;
  findCredentials: typeof findCredentials;
  findCredentialsByAccount: typeof findCredentialsByAccount;
  insertCredentials: typeof insertCredentials;
  insertToken: typeof insertToken;
  findToken: typeof findToken;
  deleteToken: typeof deleteToken;
};

const realRepos: LocalProviderRepos = {
  resolveAccount,
  findCredentials,
  findCredentialsByAccount,
  insertCredentials,
  insertToken,
  findToken,
  deleteToken,
};

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const username = z.string().regex(/^[A-Za-z0-9_.-]{3,20}$/);
const password = z.string().min(8).max(128);
const inputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('login'), username, password }),
  z.object({ kind: z.literal('register'), username, password }),
  z.object({ kind: z.literal('token'), token: z.string().min(1).max(512) }),
]);

const isDuplicateKey = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  ((err as { errno?: number }).errno === 1062 ||
    (err as { code?: string }).code === 'ER_DUP_ENTRY');

const fail = (reason: string) => ({ ok: false as const, reason });

export function createLocalProvider(
  db: Db,
  limiter: RateLimiter,
  now: () => number = Date.now,
  opts: { defaultLocale: Locale; repos?: LocalProviderRepos },
): IdentityProvider {
  const repos = opts.repos ?? realRepos;
  // Verified against when the username is unknown, so timing does not reveal it.
  let dummyHash: Promise<string> | undefined;

  async function issueToken(accountId: number): Promise<string> {
    const { token, hash } = newToken();
    await repos.insertToken(db, accountId, hash, new Date(now() + TOKEN_TTL_MS));
    return token;
  }

  return {
    name: 'local',
    interactive: true,
    async authenticate(player, rawInput) {
      const parsed = inputSchema.safeParse(rawInput);
      if (!parsed.success) return fail('auth.bad_input');
      const input = parsed.data;
      const ipKey = `ip:${player.ip}`;

      if (input.kind === 'token') {
        if (limiter.isBlocked(ipKey)) return fail('auth.locked');
        // Reserve the attempt before any await so concurrent requests are counted.
        limiter.fail(ipKey);
        const hash = hashToken(input.token);
        const row = await repos.findToken(db, hash);
        if (!row) return fail('auth.invalid');
        if (row.expiresAt.getTime() <= now()) {
          await repos.deleteToken(db, hash);
          return fail('auth.invalid');
        }
        const creds = await repos.findCredentialsByAccount(db, row.accountId);
        if (!creds) return fail('auth.invalid');
        limiter.release(ipKey);
        return { ok: true, externalId: creds.username };
      }

      const name = input.username.toLowerCase();
      const userKey = `user:${name}`;
      if (limiter.isBlocked(userKey) || limiter.isBlocked(ipKey)) {
        return fail('auth.locked');
      }

      if (input.kind === 'register') {
        // Every registration counts against the ip, successful ones too.
        limiter.fail(ipKey);
        const hash = await hashPassword(input.password);
        let accountId: number | undefined;
        try {
          accountId = await db.transaction(async (tx) => {
            const acc = await repos.resolveAccount(
              tx,
              'local',
              name,
              opts.defaultLocale,
            );
            if (!acc.created) return undefined;
            await repos.insertCredentials(tx, acc.accountId, name, hash);
            return acc.accountId;
          });
        } catch (err) {
          // Lost a race on the unique username; the transaction rolled back.
          if (!isDuplicateKey(err)) throw err;
          return fail('auth.username_taken');
        }
        if (accountId === undefined) return fail('auth.username_taken');
        return {
          ok: true,
          externalId: name,
          rememberToken: await issueToken(accountId),
        };
      }

      // Reserve the attempt before any await so concurrent guesses are counted.
      limiter.fail(userKey);
      limiter.fail(ipKey);
      const creds = await repos.findCredentials(db, name);
      dummyHash ??= hashPassword('cyberrp-dummy-password');
      const valid = await verifyPassword(
        input.password,
        creds ? creds.passwordHash : await dummyHash,
      );
      if (!creds || !valid) return fail('auth.invalid');
      limiter.reset(userKey);
      limiter.release(ipKey);
      return {
        ok: true,
        externalId: name,
        rememberToken: await issueToken(creds.accountId),
      };
    },
  };
}
