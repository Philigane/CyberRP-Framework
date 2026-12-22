import { describe, expect, it, vi } from 'vitest';
import { makeCharacter, makeProvider, setup } from './harness';

const login = { kind: 'login', username: 'alice', password: 'whatever12' };

describe('SessionManager login', () => {
  it('blocks banned accounts on passwords, remembered tokens and restart recovery', async () => {
    let banned = true;
    const t = setup({ characters: [makeCharacter(10, 1)], isBanned: (id) => id === 1 && banned });
    expect(await t.manager.adopt(1, {
      mpPlayerId: 1, ip: '10.0.0.1', nickname: 'p1', accountId: 1, characterId: 10, state: 'playing',
    })).toBe(false);
    await t.manager.onClientReady(1, { token: 'good' });
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(1, 'auth.banned');
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: false, reason: 'auth.banned' });
    expect(t.ui.showCharacters).not.toHaveBeenCalled();
    expect(t.ui.spawn).not.toHaveBeenCalled();

    banned = false;
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: true });
    expect(t.ui.showCharacters).toHaveBeenCalledOnce();
    expect(t.manager.connectionForAccount(1)).toBe(1);

    banned = true;
    expect(await t.manager.onSelectCharacter(1, 10)).toEqual({ ok: false, reason: 'auth.banned' });
    expect(t.ui.spawn).not.toHaveBeenCalled();
  });

  it('a second connection to an account already present is refused with auth.already_connected', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onClientReady(2, {});
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: true });
    const second = await t.manager.onLoginInput(2, login);
    expect(second).toEqual({ ok: false, reason: 'auth.already_connected' });
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(2, 'auth.already_connected');
    expect(t.ui.showCharacters).toHaveBeenCalledTimes(1);

    // still in `login`: once the first one leaves, the second gets in
    await t.manager.onDisconnect(1);
    expect(await t.manager.onLoginInput(2, login)).toEqual({ ok: true });
    expect(t.ui.showCharacters).toHaveBeenCalledTimes(2);
  });

  it('zero characters goes straight to creation', async () => {
    const t = setup();
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(t.creationFlow.begin).toHaveBeenCalledWith(1, 1);
    expect(t.ui.showCharacters).not.toHaveBeenCalled();
  });

  it('lists characters with the view flags', async () => {
    const t = setup({
      characters: [makeCharacter(10, 1)],
      config: { maxCharacters: 2, allowCharacterDeletion: false },
      draft: true,
    });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(t.ui.showCharacters).toHaveBeenCalledWith(1, {
      characters: [expect.objectContaining({ id: 10 })],
      canCreate: true,
      hasDraft: true,
      allowDeletion: false,
    });
  });

  it('the token is remembered on login and forgotten when refused', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(t.ui.remember).toHaveBeenCalledWith(1, 'tok-123');
    expect(t.ui.forget).not.toHaveBeenCalled();

    // stale token at startup: refused, forgotten, login form shown
    await t.manager.onClientReady(2, { token: 'stale' });
    expect(t.ui.forget).toHaveBeenCalledWith(2);
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(2, undefined);
    // the player can still log in afterwards
    expect(
      await t.manager.onLoginInput(2, { ...login, username: 'bob' }),
    ).toEqual({ ok: true });
  });

  it('a valid token logs in without showing the login', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, { token: 'good' });
    expect(t.ui.showLogin).not.toHaveBeenCalled();
    expect(t.ui.showCharacters).toHaveBeenCalled();
  });

  it('a non-interactive provider authenticates directly', async () => {
    const provider = makeProvider({ interactive: false });
    const t = setup({ provider, characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    expect(provider.authenticate).toHaveBeenCalledWith(
      { id: 1, ip: '10.0.0.1', nickname: 'p1' },
      undefined,
    );
    expect(t.ui.showCharacters).toHaveBeenCalled();
  });

  it('a refused login shows the reason and keeps the login state', async () => {
    const t = setup();
    await t.manager.onClientReady(1, {});
    expect(
      await t.manager.onLoginInput(1, { ...login, username: 'bad' }),
    ).toEqual({ ok: false, reason: 'auth.invalid' });
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(1, 'auth.invalid');
    expect(t.ui.forget).not.toHaveBeenCalled();
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: true });
  });

  it('login input in the wrong state is ignored', async () => {
    const provider = makeProvider();
    const t = setup({ provider, characters: [makeCharacter(10, 1)] });
    expect(await t.manager.onLoginInput(9, login)).toMatchObject({ ok: false });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    const calls = provider.authenticate.mock.calls.length;
    expect(await t.manager.onLoginInput(1, login)).toMatchObject({ ok: false });
    expect(provider.authenticate).toHaveBeenCalledTimes(calls);
  });
});

describe('SessionManager characters', () => {
  async function loggedIn() {
    const t = setup({
      characters: [makeCharacter(10, 1), makeCharacter(20, 2)],
    });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    return t;
  }

  it('selecting loads, adds to the registry, spawns and emits playerLoaded', async () => {
    const t = await loggedIn();
    const loaded = vi.fn();
    t.emitter.on('playerLoaded', loaded);
    expect(await t.manager.onSelectCharacter(1, 10)).toEqual({ ok: true });
    expect(t.players.get(1)).toBeDefined();
    expect(t.ui.spawn).toHaveBeenCalledWith(1, { x: 1, y: 2, z: 3 }, 90, 'male');
    expect(loaded).toHaveBeenCalledWith(t.players.get(1));
  });

  it('spawns with the saved appearance body when it differs from the identity', async () => {
    const t = await loggedIn();
    await t.extensions.register({
      name: 'appearance',
      async load() { return { sex: 'female' }; },
      async save() {},
    }, 'cyberrp-appearance');
    await t.manager.onSelectCharacter(1, 10);
    expect(t.ui.spawn).toHaveBeenCalledWith(1, { x: 1, y: 2, z: 3 }, 90, 'female');
    expect(t.players.get(1)?.character.sex).toBe('male');
  });

  it('resumed selection skips the spawn', async () => {
    const t = await loggedIn();
    await t.manager.onSelectCharacter(1, 10, { resumed: true });
    expect(t.players.get(1)).toBeDefined();
    expect(t.ui.spawn).not.toHaveBeenCalled();
  });

  it('recovers a zero saved position using the configured origin spawn', async () => {
    const character = { ...makeCharacter(10, 1), position: { x: 0, y: 0, z: 0 } };
    const originSpawn = vi.fn(async () => ({ x: 10, y: 20, z: 30, yaw: 45 }));
    const t = setup({ characters: [character], originSpawn });
    await t.extensions.register({
      name: 'origin',
      async load() { return 'nomad'; },
      async save() {},
    }, 'cyberrp-origins');
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(await t.manager.onSelectCharacter(1, 10)).toEqual({ ok: true });
    expect(originSpawn).toHaveBeenCalledWith('nomad');
    expect(t.ui.spawn).toHaveBeenCalledWith(1, { x: 10, y: 20, z: 30 }, 45, 'male');
  });

  it('refuses a character of another account and a selection while in login', async () => {
    const t = await loggedIn();
    expect(await t.manager.onSelectCharacter(1, 20)).toMatchObject({
      ok: false,
    });
    expect(t.players.get(1)).toBeUndefined();

    await t.manager.onClientReady(3, {});
    expect(await t.manager.onSelectCharacter(3, 10)).toMatchObject({
      ok: false,
    });
    expect(await t.manager.onSelectCharacter(77, 10)).toMatchObject({
      ok: false,
    });
    expect(t.players.all()).toHaveLength(0);
  });

  it('the creation flow selects the new character while creating', async () => {
    const t = setup({ characters: [] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(t.creationFlow.begin).toHaveBeenCalled();
    // the creation flow inserted the character, then selects it
    t.repos.loadCharacter = vi.fn(async () => makeCharacter(30, 1));
    expect(await t.manager.onSelectCharacter(1, 30, { fromCreation: true })).toEqual({ ok: true });
    expect(t.players.get(1)).toBeDefined();
  });

  it('a disconnect during the extension load does not register the player', async () => {
    const t = await loggedIn();
    let release: (() => void) | undefined;
    await t.extensions.register(
      {
        name: 'slow',
        load: () => new Promise<number>((r) => (release = () => r(1))),
        save: async () => {},
      },
      'res',
    );
    const pending = t.manager.onSelectCharacter(1, 10);
    await vi.waitFor(() => expect(release).toBeDefined());
    await t.manager.onDisconnect(1);
    release!();
    expect(await pending).toMatchObject({ ok: false });
    expect(t.players.all()).toHaveLength(0);
  });

  it('delete refuses a wrong typed name and when allowCharacterDeletion is false', async () => {
    const t = await loggedIn();
    const deleted = vi.fn();
    t.emitter.on('characterDeleted', deleted);
    expect(
      await t.manager.onDeleteCharacter(1, 10, 'Jane Doe'),
    ).toMatchObject({ ok: false });
    expect(t.repos.softDeleteCharacter).not.toHaveBeenCalled();
    expect(
      await t.manager.onDeleteCharacter(1, 20, 'John Doe'),
    ).toMatchObject({ ok: false });
    expect(deleted).not.toHaveBeenCalled();

    // case and surrounding spaces are tolerated
    expect(await t.manager.onDeleteCharacter(1, 10, '  jOhN dOe ')).toEqual({
      ok: true,
    });
    expect(deleted).toHaveBeenCalledWith({ accountId: 1, characterId: 10 });

    const off = setup({
      characters: [makeCharacter(10, 1)],
      config: { allowCharacterDeletion: false },
    });
    await off.manager.onClientReady(1, {});
    await off.manager.onLoginInput(1, login);
    expect(
      await off.manager.onDeleteCharacter(1, 10, 'John Doe'),
    ).toMatchObject({ ok: false });
    expect(off.repos.softDeleteCharacter).not.toHaveBeenCalled();
  });

  it('deleting the last character falls into creation', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    await t.manager.onDeleteCharacter(1, 10, 'John Doe');
    expect(t.creationFlow.begin).toHaveBeenCalledWith(1, 1);
  });

  it('onCreateCharacter refuses at the maximum and starts creation below it', async () => {
    const t = await loggedIn();
    expect(await t.manager.onCreateCharacter(1)).toMatchObject({ ok: false });
    expect(t.creationFlow.begin).not.toHaveBeenCalled();

    const roomy = setup({
      characters: [makeCharacter(10, 1)],
      config: { maxCharacters: 2 },
    });
    await roomy.manager.onClientReady(1, {});
    await roomy.manager.onLoginInput(1, login);
    expect(await roomy.manager.onCreateCharacter(1)).toEqual({ ok: true });
    expect(roomy.creationFlow.begin).toHaveBeenCalledWith(1, 1);
  });

  it('onSetLocale persists for accounts and updates a loaded player', async () => {
    const t = await loggedIn();
    await t.manager.onSelectCharacter(1, 10);
    await t.manager.onSetLocale(1, 'en');
    expect(t.repos.setLocale).toHaveBeenCalledWith(expect.anything(), 1, 'en');
    expect(t.players.get(1)!.locale).toBe('en');
    expect(t.ui.setLocale).toHaveBeenLastCalledWith(1, 'en');
  });

  it('ignores a language the server does not offer and accepts a declared one', async () => {
    const t = await loggedIn();
    t.ui.setLocale.mockClear();
    await t.manager.onSetLocale(1, 'xx');
    await t.manager.onSetLocale(1, 'de');
    expect(t.ui.setLocale).not.toHaveBeenCalled();
    expect(t.repos.setLocale).not.toHaveBeenCalled();

    const de = setup({ config: { locales: ['fr', 'de'] } });
    await de.manager.onClientReady(1, {});
    await de.manager.onLoginInput(1, login);
    await de.manager.onSetLocale(1, 'de');
    expect(de.ui.setLocale).toHaveBeenLastCalledWith(1, 'de');
  });

  it('a hello language that is not declared falls back to the default locale', async () => {
    const t = setup();
    await t.manager.onClientReady(1, { locale: 'de' });
    expect(t.ui.setLocale).toHaveBeenLastCalledWith(1, 'fr');
  });

  it('an account language that is no longer declared gets the default locale, without rewriting it', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    vi.mocked(t.repos.resolveAccount).mockImplementationOnce(async () => ({ accountId: 1, locale: 'de', created: false }));
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(t.ui.setLocale).toHaveBeenLastCalledWith(1, 'fr');
    expect(t.repos.setLocale).not.toHaveBeenCalled();
    await t.manager.onSelectCharacter(1, 10);
    expect(t.players.get(1)!.locale).toBe('fr');
  });
});

describe('SessionManager disconnect and shutdown', () => {
  it('disconnect while playing saves then emits playerDropped and invalidates the handle', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    await t.manager.onSelectCharacter(1, 10);
    const handle = t.players.get(1)!;
    const order: string[] = [];
    t.emitter.on('characterSaving', () => order.push('saving'));
    t.emitter.on('playerDropped', (e) => {
      order.push('dropped');
      expect(e).toEqual({ playerId: 1, accountId: 1, characterId: 10 });
      expect(handle.isValid()).toBe(false);
    });
    await t.manager.onDisconnect(1);
    expect(order).toEqual(['saving', 'dropped']);
    expect(t.writes).toEqual([
      { characterId: 10, pos: { x: 10, y: 20, z: 30 }, yaw: 90 },
    ]);
    expect(t.players.get(1)).toBeUndefined();

    // the account is free again
    await t.manager.onClientReady(2, {});
    expect(await t.manager.onLoginInput(2, login)).toEqual({ ok: true });
  });

  it('disconnect while creating calls the creation flow', async () => {
    const t = setup();
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    await t.manager.onDisconnect(1);
    expect(t.creationFlow.onDisconnect).toHaveBeenCalledWith(1);
  });

  it('disconnect still removes the player when the save fails', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    await t.manager.onSelectCharacter(1, 10);
    const dropped = vi.fn();
    t.emitter.on('playerDropped', dropped);
    t.saver.save = vi.fn(async () => {
      throw new Error('db down');
    });
    await t.manager.onDisconnect(1);
    expect(t.players.get(1)).toBeUndefined();
    expect(dropped).toHaveBeenCalled();
    expect(t.log).toHaveBeenCalled();
  });

  it('autosaveAll and shutdown save every loaded player', async () => {
    const t = setup({
      characters: [makeCharacter(10, 1), makeCharacter(20, 2)],
    });
    for (const [id, user] of [
      [1, 'alice'],
      [2, 'bob'],
    ] as const) {
      await t.manager.onClientReady(id, {});
      await t.manager.onLoginInput(id, { ...login, username: user });
    }
    await t.manager.onSelectCharacter(1, 10);
    await t.manager.onSelectCharacter(2, 20);
    await t.manager.autosaveAll();
    expect(t.writes.map((w) => w.characterId).sort()).toEqual([10, 20]);
    await t.manager.shutdown();
    expect(t.writes).toHaveLength(4);
  });
});

describe('SessionManager failure recovery', () => {
  it('a DB error after the account claim returns to login and releases the claim', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    t.repos.listCharacters = vi
      .fn(t.repos.listCharacters)
      .mockRejectedValueOnce(new Error('db down'));
    await t.manager.onClientReady(1, {});
    await t.manager.onClientReady(2, {});
    expect(await t.manager.onLoginInput(1, login)).toEqual({
      ok: false,
      reason: 'auth.error',
    });
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(1, 'auth.error');
    // claim released: another connection gets the account...
    expect(await t.manager.onLoginInput(2, login)).toEqual({ ok: true });
    await t.manager.onDisconnect(2);
    // ...and the first player can retry from the login state
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: true });
  });

  it('a throwing creation begin goes back to selecting with an error and can be retried', async () => {
    const t = setup();
    t.creationFlow.begin.mockRejectedValueOnce(new Error('boom'));
    await t.manager.onClientReady(1, {});
    expect(await t.manager.onLoginInput(1, login)).toEqual({
      ok: false,
      reason: 'character.creation_failed',
    });
    expect(t.ui.showCharacters).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({
        characters: [],
        canCreate: true,
        error: 'character.creation_failed',
      }),
    );
    expect(await t.manager.onCreateCharacter(1)).toEqual({ ok: true });
    expect(t.creationFlow.begin).toHaveBeenCalledTimes(2);
  });

  it('a throwing getPlayerInfo does not throw and does not leave a stuck session', async () => {
    let broken = true;
    const t = setup({
      getPlayerInfo: (id) => {
        if (broken) throw new Error('player gone');
        return { ip: '10.0.0.1', nickname: `p${id}` };
      },
    });
    // a stored token makes onClientReady authenticate straight away
    await expect(
      t.manager.onClientReady(1, { token: 'good' }),
    ).resolves.toBeUndefined();
    expect(t.log).toHaveBeenCalled();
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(1, 'auth.error');
    broken = false;
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: true });
  });

  it('a failure while setting up the client drops the session entry', async () => {
    const t = setup();
    t.ui.setLocale.mockImplementationOnce(() => {
      throw new Error('player gone');
    });
    await expect(t.manager.onClientReady(1, {})).resolves.toBeUndefined();
    await t.manager.onClientReady(1, {});
    expect(t.ui.showLogin).toHaveBeenCalledWith(1);
  });

  it('a getPlayerInfo failure during a login input is reported, not thrown', async () => {
    let broken = false;
    const t = setup({
      getPlayerInfo: () => {
        if (broken) throw new Error('player gone');
        return { ip: '10.0.0.1', nickname: 'p' };
      },
    });
    await t.manager.onClientReady(1, {});
    broken = true;
    expect(await t.manager.onLoginInput(1, login)).toEqual({
      ok: false,
      reason: 'auth.error',
    });
    broken = false;
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: true });
  });

  it('a new connection reusing the id during the disconnect save reaches login while the account stays held', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    await t.manager.onSelectCharacter(1, 10);

    let finish!: () => void;
    t.saver.save = vi.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    const leaving = t.manager.onDisconnect(1);
    await vi.waitFor(() => expect(finish).toBeDefined());

    await t.manager.onClientReady(1, {});
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(1);
    // the account is still held by the leaving session
    await t.manager.onClientReady(2, {});
    expect(await t.manager.onLoginInput(2, login)).toEqual({
      ok: false,
      reason: 'auth.already_connected',
    });

    finish();
    await leaving;
    // the claim is free once the save ended, and the reused id was not dropped
    expect(await t.manager.onLoginInput(2, login)).toEqual({ ok: true });
  });
});

describe('SessionManager creation gate', () => {
  async function creating() {
    const t = setup({
      characters: [makeCharacter(10, 1)],
      config: { maxCharacters: 3 },
    });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(await t.manager.onCreateCharacter(1)).toEqual({ ok: true });
    return t;
  }

  it('a client select while creating is refused; the creation flow may select', async () => {
    const t = await creating();
    expect(await t.manager.onSelectCharacter(1, 10)).toEqual({
      ok: false,
      reason: 'session.wrong_state',
    });
    expect(t.players.get(1)).toBeUndefined();
    expect(
      await t.manager.onSelectCharacter(1, 10, { fromCreation: true }),
    ).toEqual({ ok: true });
    expect(t.players.get(1)).toBeDefined();
  });

  it('the creation flow cannot select from the selection screen', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(
      await t.manager.onSelectCharacter(1, 10, { fromCreation: true }),
    ).toEqual({ ok: false, reason: 'session.wrong_state' });
  });

  it('onCreateCharacter passes resume through to the creation flow', async () => {
    const t = setup({
      characters: [makeCharacter(10, 1)],
      config: { maxCharacters: 3 },
    });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    await t.manager.onCreateCharacter(1, { resume: false });
    expect(t.creationFlow.begin).toHaveBeenCalledWith(1, 1, { resume: false });
  });

  it('cancelling creation goes through the creation flow and back to the list', async () => {
    const t = await creating();
    const shown = t.ui.showCharacters.mock.calls.length;
    expect(await t.manager.onCancelCreation(1)).toEqual({ ok: true });
    expect(t.creationFlow.cancel).toHaveBeenCalledWith(1);
    expect(t.ui.showCharacters).toHaveBeenCalledTimes(shown + 1);
    // back in selecting: a client select works again
    expect(await t.manager.onSelectCharacter(1, 10)).toEqual({ ok: true });
  });

  it('cancelling outside creation is refused', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(await t.manager.onCancelCreation(1)).toEqual({
      ok: false,
      reason: 'session.wrong_state',
    });
    expect(t.creationFlow.cancel).not.toHaveBeenCalled();
  });

  it('exposes the session state of a player', async () => {
    const t = await creating();
    expect(t.manager.stateOf(1)).toEqual({ kind: 'creating', accountId: 1 });
    expect(t.manager.stateOf(99)).toBeUndefined();
  });
});

describe('SessionManager logout', () => {
  it('logging out from the character list revokes the tokens and shows the login', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    await t.manager.onClientReady(2, {});
    await t.manager.onLoginInput(1, login);
    expect(await t.manager.onLogout(1)).toEqual({ ok: true });
    expect(t.repos.deleteAccountTokens).toHaveBeenCalledWith(t.db, 1);
    expect(t.ui.forget).toHaveBeenCalledWith(1);
    expect(t.ui.showLogin).toHaveBeenLastCalledWith(1);
    expect(t.manager.stateOf(1)).toEqual({ kind: 'login' });
    // the account is free again, and the same player can sign back in
    expect(await t.manager.onLoginInput(2, login)).toEqual({ ok: true });
    await t.manager.onDisconnect(2);
    expect(await t.manager.onLoginInput(1, login)).toEqual({ ok: true });
  });

  it('logging out outside the character list is refused', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    await t.manager.onClientReady(1, {});
    expect(await t.manager.onLogout(1)).toEqual({ ok: false, reason: 'session.wrong_state' });
    await t.manager.onLoginInput(1, login);
    await t.manager.onSelectCharacter(1, 10);
    expect(await t.manager.onLogout(1)).toEqual({ ok: false, reason: 'session.wrong_state' });
    expect(t.repos.deleteAccountTokens).not.toHaveBeenCalled();
    expect(t.ui.forget).not.toHaveBeenCalled();
  });

  it('a failed revocation keeps the player signed in', async () => {
    const t = setup({ characters: [makeCharacter(10, 1)] });
    vi.mocked(t.repos.deleteAccountTokens).mockRejectedValueOnce(new Error('db down'));
    await t.manager.onClientReady(1, {});
    await t.manager.onLoginInput(1, login);
    expect(await t.manager.onLogout(1)).toEqual({ ok: false, reason: 'errors.internal' });
    expect(t.ui.forget).not.toHaveBeenCalled();
    expect(t.manager.stateOf(1)).toEqual({ kind: 'selecting', accountId: 1 });
  });
});
