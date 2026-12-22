import { describe, expect, it, vi } from 'vitest';
import {
  RestartRecovery,
  snapshotForRestart,
} from '../../src/restart/restart-recovery';
import type { RestartRow } from '../../src/repos/restart-sessions.repo';
import { fakeDb, makeCharacter, setup } from '../session/harness';

const row = (over: Partial<RestartRow> = {}): RestartRow => ({
  mpPlayerId: 1,
  ip: '10.0.0.1',
  nickname: 'p1',
  accountId: 1,
  characterId: 10,
  state: 'playing',
  ...over,
});

const player = { id: 1, ip: '10.0.0.1', nickname: 'p1' };

/** Recovery over a real SessionManager; `takeRestartSessions` reads `rows` through a fake db. */
async function loaded(rows: RestartRow[], opts: Parameters<typeof setup>[0] = {}) {
  const t = setup({ characters: [makeCharacter(10, 1)], ...opts });
  const r = new RestartRecovery(t.manager);
  const db = fakeDb();
  db.query = (async () =>
    rows.map((w) => ({
      mp_player_id: w.mpPlayerId,
      ip: w.ip,
      nickname: w.nickname,
      account_id: w.accountId,
      character_id: w.characterId,
      state: w.state,
    }))) as typeof db.query;
  await r.load(db);
  return { t, r };
}

describe('restart recovery', () => {
  it('logs why a player was not resumed when adopt throws', async () => {
    const log = vi.fn();
    const err = new Error('character gone');
    const r = new RestartRecovery({ adopt: async () => Promise.reject(err) }, log);
    const db = fakeDb();
    db.query = (async () => [
      { mp_player_id: 1, ip: '10.0.0.1', nickname: 'p1', account_id: 1, character_id: 10, state: 'playing' },
    ]) as typeof db.query;
    await r.load(db);
    expect(await r.tryResume(player)).toBe(false);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/player 1 .*failed/), err);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/player 1 not resumed/));
  });

  it('ignores rows whose ip or nickname differ or that expired', async () => {
    // expired rows are filtered by SQL (`expires_at > NOW()`): the fake returns live rows only
    const { t, r } = await loaded([
      row({ mpPlayerId: 1 }),
      row({ mpPlayerId: 2, ip: '10.0.0.2', nickname: 'p2', accountId: 2 }),
    ]);
    expect(await r.tryResume({ ...player, ip: '6.6.6.6' })).toBe(false);
    expect(
      await r.tryResume({ id: 2, ip: '10.0.0.2', nickname: 'other' }),
    ).toBe(false);
    // an expired row is simply not returned by `take`: unknown id
    expect(await r.tryResume({ id: 3, ip: '10.0.0.3', nickname: 'p3' })).toBe(
      false,
    );
    expect(t.players.get(1)).toBeUndefined();
    // a mismatched row is consumed: the right identity no longer matches
    expect(await r.tryResume(player)).toBe(false);
    expect(t.manager.snapshot()).toEqual([]);
  });

  it('a playing row reloads the character without respawn and re-emits playerLoaded', async () => {
    const { t, r } = await loaded([row()]);
    const onLoaded = vi.fn();
    t.emitter.on('playerLoaded', onLoaded);
    expect(await r.tryResume(player)).toBe(true);
    expect(t.players.get(1)).toBeDefined();
    expect(t.ui.spawn).not.toHaveBeenCalled();
    expect(onLoaded).toHaveBeenCalledTimes(1);
    expect(t.manager.snapshot()).toEqual([
      {
        mpPlayerId: 1,
        state: { kind: 'playing', accountId: 1, characterId: 10 },
      },
    ]);
  });

  it('a creating row resumes the creation from the draft', async () => {
    const { t, r } = await loaded([
      row({ state: 'creating', characterId: null }),
    ]);
    expect(await r.tryResume(player)).toBe(true);
    // the port's `begin` resumes the draft by default
    expect(t.creationFlow.begin).toHaveBeenCalledWith(1, 1);
    expect(t.manager.snapshot()[0]?.state.kind).toBe('creating');
  });

  it('a selecting row shows the character list', async () => {
    const { t, r } = await loaded([
      row({ state: 'selecting', characterId: null }),
    ]);
    expect(await r.tryResume(player)).toBe(true);
    expect(t.ui.showCharacters).toHaveBeenCalledTimes(1);
  });

  it('a row is used at most once', async () => {
    const { t, r } = await loaded([row()]);
    expect(await r.tryResume(player)).toBe(true);
    await t.manager.onDisconnect(1);
    expect(await r.tryResume(player)).toBe(false);
  });

  it('forget removes the row', async () => {
    const { r } = await loaded([row()]);
    r.forget(1);
    expect(await r.tryResume(player)).toBe(false);
  });
});

describe('SessionManager.adopt', () => {
  it('refuses when the account is already held or the id has a session', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    expect(await t.manager.adopt(1, row())).toBe(true);
    // same account, other player id
    expect(await t.manager.adopt(2, row({ mpPlayerId: 2 }))).toBe(false);
    // same id again
    expect(await t.manager.adopt(1, row({ accountId: 5 }))).toBe(false);
    expect(t.manager.snapshot()).toHaveLength(1);
  });

  it('releases the claim and returns false when loading fails', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    const working = t.repos.loadCharacter;
    t.repos.loadCharacter = vi.fn(async () => {
      throw new Error('db down');
    });
    expect(await t.manager.adopt(1, row())).toBe(false);
    expect(t.manager.snapshot()).toEqual([]);
    expect(t.players.get(1)).toBeUndefined();
    // the claim is gone: another player can now adopt the same account
    t.repos.loadCharacter = working;
    expect(await t.manager.adopt(2, row({ mpPlayerId: 2 }))).toBe(true);
  });

  it('returns false when the account no longer exists', async () => {
    const t = setup();
    t.repos.getAccountLocale = vi.fn(async () => undefined);
    expect(await t.manager.adopt(1, row())).toBe(false);
    expect(t.manager.snapshot()).toEqual([]);
  });
});

describe('snapshotForRestart', () => {
  it('keeps playing, creating and selecting players only', () => {
    const rows = snapshotForRestart(
      [
        {
          mpPlayerId: 1,
          state: { kind: 'playing', accountId: 1, characterId: 10 },
        },
        { mpPlayerId: 2, state: { kind: 'creating', accountId: 2 } },
        { mpPlayerId: 3, state: { kind: 'selecting', accountId: 3 } },
        { mpPlayerId: 4, state: { kind: 'login' } },
        { mpPlayerId: 5, state: { kind: 'connecting' } },
      ],
      (id) => ({ ip: `10.0.0.${id}`, nickname: `p${id}` }),
    );
    expect(rows.map((r) => [r.mpPlayerId, r.state, r.characterId])).toEqual([
      [1, 'playing', 10],
      [2, 'creating', null],
      [3, 'selecting', null],
    ]);
  });
});
