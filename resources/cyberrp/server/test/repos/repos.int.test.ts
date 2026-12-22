import { describe, expect, it } from 'vitest';
import { resolveAccount } from '../../src/repos/accounts.repo';
import {
  insertCharacter,
  listCharacters,
  loadCharacter,
  softDeleteCharacter,
  saveCharacterState,
} from '../../src/repos/characters.repo';
import { purgeDrafts, upsertDraft, getDraft } from '../../src/repos/drafts.repo';
import {
  takeRestartSessions,
  writeRestartSessions,
} from '../../src/repos/restart-sessions.repo';
import {
  findCredentials,
  findCredentialsByAccount,
  insertCredentials,
} from '../../src/repos/credentials.repo';
import { testDbUrl, useTestDb } from './helpers';

const ident = {
  firstname: 'Ada',
  lastname: 'Lovelace',
  birthdate: '1990-05-17',
  sex: 'female' as const,
};
const spawn = { x: 1.5, y: 2.5, z: 3.5 };

describe.skipIf(!testDbUrl)('repositories (integration)', () => {
  const t = useTestDb();

  async function account(ext = 'a') {
    return (await resolveAccount(t.db, 'dev', ext, 'fr')).accountId;
  }
  const mkChar = (accountId: number) =>
    t.db.transaction((tx) =>
      insertCharacter(tx, accountId, ident, 'desc', spawn),
    );

  it('resolveAccount is idempotent for the same (provider, externalId)', async () => {
    const first = await resolveAccount(t.db, 'dev', 'x', 'en');
    const second = await resolveAccount(t.db, 'dev', 'x', 'fr');
    expect(first.created).toBe(true);
    expect(first.locale).toBe('en');
    expect(second).toEqual({
      accountId: first.accountId,
      locale: 'en',
      created: false,
    });
    const other = await resolveAccount(t.db, 'other', 'x', 'fr');
    expect(other.accountId).not.toBe(first.accountId);
  });

  it('listCharacters hides soft-deleted characters', async () => {
    const acc = await account();
    const a = await mkChar(acc);
    const b = await mkChar(acc);
    expect(await softDeleteCharacter(t.db, acc, a)).toBe(true);
    const rows = await listCharacters(t.db, acc);
    expect(rows.map((r) => r.id)).toEqual([b]);
    expect(rows[0]).toMatchObject({
      accountId: acc,
      firstname: 'Ada',
      birthdate: '1990-05-17',
      sex: 'female',
      position: spawn,
      yaw: 0,
      metadata: {},
    });
  });

  it("loadCharacter refuses another account's character", async () => {
    const acc = await account('a');
    const other = await account('b');
    const id = await mkChar(acc);
    expect(await loadCharacter(t.db, other, id)).toBeUndefined();
    expect((await loadCharacter(t.db, acc, id))?.id).toBe(id);
    expect(await softDeleteCharacter(t.db, other, id)).toBe(false);
  });

  it('saveCharacterState persists position, yaw and metadata', async () => {
    const acc = await account();
    const id = await mkChar(acc);
    await t.db.transaction((tx) =>
      saveCharacterState(tx, id, { x: 9, y: 8, z: 7 }, 1.25, { hp: 80 }),
    );
    const row = await loadCharacter(t.db, acc, id);
    expect(row).toMatchObject({
      position: { x: 9, y: 8, z: 7 },
      yaw: 1.25,
      metadata: { hp: 80 },
    });
  });

  it('takeRestartSessions returns only unexpired rows and empties the table', async () => {
    const base = {
      ip: '1.2.3.4',
      nickname: 'n',
      accountId: 1,
      characterId: null,
      state: 'selecting' as const,
    };
    await writeRestartSessions(t.db, [{ ...base, mpPlayerId: 1 }], -1);
    expect(await takeRestartSessions(t.db)).toEqual([]);
    await writeRestartSessions(t.db, [
      { ...base, mpPlayerId: 2 },
      { ...base, mpPlayerId: 3, characterId: 5, state: 'playing' },
    ]);
    const rows = await takeRestartSessions(t.db);
    expect(rows.map((r) => r.mpPlayerId).sort()).toEqual([2, 3]);
    expect(rows.find((r) => r.mpPlayerId === 3)).toMatchObject({
      characterId: 5,
      state: 'playing',
    });
    expect(await takeRestartSessions(t.db)).toEqual([]);
  });

  it('purgeDrafts removes only drafts older than N days', async () => {
    const old = await account('old');
    const fresh = await account('fresh');
    await upsertDraft(t.db, old, 'identity', { completed: {} });
    await upsertDraft(t.db, fresh, 'identity', {
      completed: { identity: { a: 1 } },
      current: { b: 2 },
    });
    await t.db.execute(
      'UPDATE character_drafts SET updated_at = NOW() - INTERVAL 40 DAY WHERE account_id = ?',
      [old],
    );
    expect(await purgeDrafts(t.db, 30)).toBe(1);
    expect(await getDraft(t.db, old)).toBeUndefined();
    const d = await getDraft(t.db, fresh);
    expect(d?.currentStep).toBe('identity');
    expect(d?.data).toEqual({
      completed: { identity: { a: 1 } },
      current: { b: 2 },
    });
    expect(d?.updatedAt).toBeInstanceOf(Date);
  });

  it('findCredentialsByAccount returns the account\'s credentials', async () => {
    const acc = await account('cred');
    await t.db.transaction((tx) => insertCredentials(tx, acc, 'bob', 'hash'));
    const expected = { accountId: acc, username: 'bob', passwordHash: 'hash' };
    expect(await findCredentialsByAccount(t.db, acc)).toEqual(expected);
    expect(await findCredentials(t.db, 'bob')).toEqual(expected);
    expect(await findCredentials(t.db, 'nobody')).toBeUndefined();
  });
});
