import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalProvider } from '../../src/identity/local-provider';
import { RateLimiter } from '../../src/identity/rate-limiter';
import { createFakeRepos } from './fakes';

const DAY = 86_400_000;
const PW = 'S3cret-passw0rd';
const player = (ip = '1.1.1.1') => ({ id: 1, ip, nickname: 'nick' });

function setup() {
  let t = 1_700_000_000_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const fake = createFakeRepos();
  const limiter = new RateLimiter(5, 60_000, clock.now);
  const provider = createLocalProvider(fake.db, limiter, clock.now, {
    defaultLocale: 'fr',
    repos: fake.repos,
  });
  return { provider, clock, ...fake };
}
type Setup = ReturnType<typeof setup>;

const reg = (s: Setup, username = 'Alice') =>
  s.provider.authenticate(player(), { kind: 'register', username, password: PW });
const login = (s: Setup, ip: string, username: string, password: string) =>
  s.provider.authenticate(player(ip), { kind: 'login', username, password });
const tokenOf = (r: Awaited<ReturnType<typeof reg>>) =>
  r.ok ? (r.rememberToken as string) : '';

describe('local provider', () => {
  const spies: ReturnType<typeof vi.spyOn>[] = [];
  beforeEach(() => {
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      spies.push(vi.spyOn(console, m).mockImplementation(() => {}));
    }
  });
  afterEach(() => {
    spies.length = 0;
    vi.restoreAllMocks();
  });

  it('register creates the account, lowercases the externalId and returns a token', async () => {
    const s = setup();
    const r = await reg(s);
    expect(r).toMatchObject({ ok: true, externalId: 'alice' });
    expect(tokenOf(r)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(s.provider.name).toBe('local');
    expect(s.provider.interactive).toBe(true);
  });

  it('login works with the right password, any username case, and issues a new token', async () => {
    const s = setup();
    const first = await reg(s);
    const r = await login(s, '1.1.1.1', 'ALICE', PW);
    expect(r).toMatchObject({ ok: true, externalId: 'alice' });
    expect(tokenOf(r)).not.toBe(tokenOf(first));
  });

  it('login rejects a wrong password and an unknown user with auth.invalid', async () => {
    const s = setup();
    await reg(s);
    const invalid = { ok: false, reason: 'auth.invalid' };
    expect(await login(s, '1.1.1.1', 'alice', 'nope-nope-nope')).toEqual(invalid);
    expect(await login(s, '1.1.1.1', 'ghost', 'nope-nope-nope')).toEqual(invalid);
  });

  it('local login fails with auth.locked after 5 bad passwords even with the right one', async () => {
    const s = setup();
    await reg(s);
    for (let i = 0; i < 5; i++) {
      await login(s, `9.9.9.${i}`, 'alice', 'wrong-wrong-1');
    }
    expect(await login(s, '8.8.8.8', 'alice', PW)).toEqual({
      ok: false,
      reason: 'auth.locked',
    });
    s.clock.advance(60_000);
    expect((await login(s, '8.8.8.8', 'alice', PW)).ok).toBe(true);
  });

  it('local login is blocked per ip across usernames', async () => {
    const s = setup();
    await reg(s);
    for (let i = 0; i < 5; i++) {
      await login(s, '2.2.2.2', `user${i}`, 'wrong-wrong-1');
    }
    expect(await login(s, '2.2.2.2', 'alice', PW)).toEqual({
      ok: false,
      reason: 'auth.locked',
    });
  });

  it('token login works once registered and fails after 30 days', async () => {
    const s = setup();
    const token = tokenOf(await reg(s));
    const byToken = () => s.provider.authenticate(player(), { kind: 'token', token });
    expect(await byToken()).toMatchObject({ ok: true, externalId: 'alice' });
    s.clock.advance(30 * DAY - 1000);
    expect((await byToken()).ok).toBe(true);
    s.clock.advance(2000);
    expect(await byToken()).toEqual({ ok: false, reason: 'auth.invalid' });
  });

  it('an expired token is deleted', async () => {
    const s = setup();
    const token = tokenOf(await reg(s));
    expect(s.tokens.size).toBe(1);
    s.clock.advance(31 * DAY);
    await s.provider.authenticate(player(), { kind: 'token', token });
    expect(s.tokens.size).toBe(0);
  });

  it('an unknown token is auth.invalid', async () => {
    const s = setup();
    expect(
      await s.provider.authenticate(player(), { kind: 'token', token: 'x'.repeat(43) }),
    ).toEqual({ ok: false, reason: 'auth.invalid' });
  });

  it('register refuses a taken username (case-insensitive)', async () => {
    const s = setup();
    await reg(s, 'Alice');
    expect(await reg(s, 'alice')).toEqual({
      ok: false,
      reason: 'auth.username_taken',
    });
  });

  it('refuses malformed input with auth.bad_input', async () => {
    const s = setup();
    for (const input of [
      undefined,
      { kind: 'register', username: 'a', password: PW },
      { kind: 'register', username: 'ok_name', password: 'short' },
      { kind: 'register', username: 'bad name!', password: PW },
      { kind: 'nope' },
    ]) {
      expect(await s.provider.authenticate(player(), input)).toEqual({
        ok: false,
        reason: 'auth.bad_input',
      });
    }
  });

  it('no log line contains the password or the token', async () => {
    const s = setup();
    const token = tokenOf(await reg(s));
    await login(s, '1.1.1.1', 'alice', PW);
    await login(s, '1.1.1.1', 'alice', 'bad-bad-bad-1');
    await s.provider.authenticate(player(), { kind: 'token', token });
    await s.provider.authenticate(player(), { kind: 'token', token: 'zzz-unknown-token' });
    const logged = spies
      .flatMap((sp) => sp.mock.calls)
      .map((c) => JSON.stringify(c))
      .join('\n');
    for (const secret of [PW, 'bad-bad-bad-1', token, 'zzz-unknown-token']) {
      expect(logged).not.toContain(secret);
    }
  });

  it('10 parallel wrong-password logins lock the account', async () => {
    const s = setup();
    await reg(s);
    await Promise.all(
      Array.from({ length: 10 }, () => login(s, '3.3.3.3', 'alice', 'wrong-wrong-1')),
    );
    expect(await login(s, '4.4.4.4', 'alice', PW)).toEqual({
      ok: false,
      reason: 'auth.locked',
    });
  });

  it('a successful login does not wipe other failures on the ip', async () => {
    const s = setup();
    await reg(s);
    for (let i = 0; i < 3; i++) await login(s, '5.5.5.5', `u${i}x`, 'wrong-wrong-1');
    expect((await login(s, '5.5.5.5', 'alice', PW)).ok).toBe(true);
    await login(s, '5.5.5.5', 'u8x', 'wrong-wrong-1');
    expect(await login(s, '5.5.5.5', 'u9x', 'wrong-wrong-1')).toEqual({
      ok: false,
      reason: 'auth.invalid',
    });
    expect(await login(s, '5.5.5.5', 'alice', PW)).toEqual({
      ok: false,
      reason: 'auth.locked',
    });
  });

  it('registration is throttled per ip, successes included', async () => {
    const s = setup();
    for (let i = 0; i < 5; i++) {
      const r = await s.provider.authenticate(player('6.6.6.6'), {
        kind: 'register',
        username: `newuser${i}`,
        password: PW,
      });
      expect(r.ok).toBe(true);
    }
    expect(
      await s.provider.authenticate(player('6.6.6.6'), {
        kind: 'register',
        username: 'newuser9',
        password: PW,
      }),
    ).toEqual({ ok: false, reason: 'auth.locked' });
  });

  it('maps a duplicate-key error from insertCredentials to auth.username_taken', async () => {
    const s = setup();
    s.repos.insertCredentials = async () => {
      throw Object.assign(new Error('dup'), { errno: 1062, code: 'ER_DUP_ENTRY' });
    };
    expect(await reg(s, 'racer')).toEqual({ ok: false, reason: 'auth.username_taken' });
  });

  it('rethrows other register errors', async () => {
    const s = setup();
    s.repos.insertCredentials = async () => {
      throw new Error('boom');
    };
    await expect(reg(s, 'racer')).rejects.toThrow('boom');
  });
});
