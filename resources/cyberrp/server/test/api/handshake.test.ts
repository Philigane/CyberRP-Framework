import { describe, expect, it, vi } from 'vitest';
import type { CyberRPEvents } from '@cyberrp/sdk/types';
import { callbackRequest } from '../../../shared/callbacks';
import { createInventoryService } from '../../src/inventory/service';
import { createCatalog } from '../../src/inventory/catalog';
import { makeConfig } from '../session/harness';
import { buildCoreHandle } from '../../src/api/api';
import { installHandshake } from '../../src/api/handshake';
import { Emitter } from '../../src/core/emitter';
import { ExtensionRegistry } from '../../src/core/extension-registry';
import { PlayerRegistry } from '../../src/core/player-registry';
import { StepRegistry } from '../../src/creation/step-registry';
import { I18n } from '../../src/i18n/i18n';
import { IdentityRegistry } from '../../src/identity/identity-registry';
import { createServerActions } from '../../src/ui/keys';
import { createServerMenus } from '../../src/ui/menus';
import { createNotifier } from '../../src/ui/notify';
import type { PlayerState } from '../../src/core/rp-player';
import { fakeDb, makeCharacter } from '../session/harness';

function setup() {
  const db = fakeDb();
  const players = new PlayerRegistry({
    getMpPosition: () => ({ x: 0, y: 0, z: 0 }),
    teleport: () => {},
    kick: () => {},
    save: async () => {},
  });
  const deps = {
    db,
    players,
    emitter: new Emitter<CyberRPEvents>(),
    extensions: new ExtensionRegistry({ db, players: () => players.states() }),
    steps: new StepRegistry(),
    identity: new IdentityRegistry(),
    i18n: new I18n('en'),
  };
  const config = makeConfig().inventory;
  const inventory = createInventoryService({ ...deps, config,
    catalog: createCatalog({ rules: [], items: {} }, config), log: () => {},
  });
  const money = { forOwner: () => ({}) as never, releaseOwner: () => {} };
  const map = { forOwner: () => ({}) as never, releaseOwner: () => {} };
  const jobs = { forOwner: () => ({}) as never };
  const vehicles = { forOwner: () => ({}) as never };
  const fullDeps = { ...deps, inventory, money, jobs, vehicles, map };
  return { deps: fullDeps, handle: buildCoreHandle(fullDeps) };
}

const step = (id: string) =>
  ({ id, order: 1, title: id, schema: {}, start: () => {} }) as never;

describe('core handle: ui and keys', () => {
  function lot9() {
    const { deps } = setup();
    const player = deps.players.add({
      valid: true, mpPlayerId: 15, accountId: 3, character: makeCharacter(1),
      locale: 'en', ext: {},
    });
    const sentActions = vi.fn();
    const keys = createServerActions({
      send: sentActions, players: () => [15], can: () => true, now: () => 0, log: () => {},
    });
    const openMenu = vi.fn();
    const closeMenu = vi.fn();
    const menus = createServerMenus({
      send: { open: openMenu, close: closeMenu }, locale: () => 'en', log: () => {},
    });
    const sentNotes = vi.fn();
    const notifier = createNotifier({ send: sentNotes, locale: () => 'en', log: () => {}, defaultSeconds: () => 5 });
    const handle = buildCoreHandle({ ...deps, ui: { notifier, menus }, keys });
    return { handle, player, keys, sentActions, openMenu, closeMenu, sentNotes };
  }
  const hello = { id: 'probe:hello', label: 'Hello', category: 'general', defaultKey: 'IK_G' };
  const menu = { title: 'Probe', items: [{ kind: 'button' as const, id: 'ok', label: 'OK' }] };

  it('registers a server action under its owner and hands the press to it with the player', () => {
    const t = lot9();
    const onPress = vi.fn();
    t.handle.forOwner('probe').keys.register(hello, onPress);
    expect(t.keys.listFor(15).map((a) => a.id)).toEqual(['probe:hello']);
    t.keys.press(15, 'probe:hello');
    expect(onPress).toHaveBeenCalledWith(t.player);
  });
  it('refuses an action id that is not prefixed with its owner', () => {
    const t = lot9();
    expect(() => t.handle.forOwner('probe').keys.register({ ...hello, id: 'other:hello' }, () => {})).toThrow(/probe:/);
  });
  it('notifies a player by id or handle, in their language', () => {
    const t = lot9();
    t.handle.forOwner('probe').ui.notify(t.player, { text: { fr: 'Salut', en: 'Hi' }, tone: 'success' });
    expect(t.sentNotes).toHaveBeenCalledWith(15, { text: 'Hi', tone: 'success', durationMs: 5000 });
  });
  it('releaseOwner removes its actions with a resend and resolves its pending menus gone', async () => {
    const t = lot9();
    const probe = t.handle.forOwner('probe');
    probe.keys.register(hello, () => {});
    const result = probe.ui.menu.open(t.player, menu);
    const other = t.handle.forOwner('bank').ui.menu.open(15, menu);
    expect(t.openMenu).toHaveBeenCalledTimes(2);
    t.sentActions.mockClear();
    await t.handle.releaseOwner('probe');
    await expect(result).resolves.toEqual({ closed: 'gone' });
    expect(t.sentActions).toHaveBeenCalledWith(15, []);
    expect(t.keys.listFor(15)).toEqual([]);
    t.handle.forOwner('bank').ui.menu.close(15);
    await expect(other).resolves.toEqual({ closed: 'gone' });
  });
  it('input and confirm are menus of the owner', async () => {
    const t = lot9();
    const probe = t.handle.forOwner('probe');
    const answer = probe.ui.confirm(15, { title: 'Sure?', text: 'Really' });
    const token = t.openMenu.mock.calls[0]?.[1] as number;
    expect(token).toBeGreaterThan(0);
    await t.handle.releaseOwner('probe');
    await expect(answer).resolves.toBe(false);
  });
});

describe('core handle', () => {
  it('scopes callback registrations to their owner and the active character session', async () => {
    const { deps } = setup();
    const send = vi.fn(async () => JSON.stringify({ answer: 42 }));
    const handle = buildCoreHandle({ ...deps, group: () => 'admin', callClient: send });
    const s: PlayerState = {
      valid: true, mpPlayerId: 15, accountId: 3, character: makeCharacter(1),
      locale: 'en', ext: {},
    };
    const player = deps.players.add(s);
    const one = handle.forOwner('one');
    const two = handle.forOwner('two');
    const input = callbackRequest('one', 'echo', [1, true]);
    const off = one.callbacks.register('echo', (caller, data) => ({ account: caller.accountId, data }));
    two.callbacks.register('echo', () => 'two');
    expect(one.permissions.group(player)).toBe('admin');
    expect(one.permissions.has(15, 'give')).toBe(true);
    await expect(handle.invokeCallback(99, input)).rejects.toThrow(/session unavailable/);
    await expect(handle.invokeCallback(15, input)).resolves.toBe('{"account":3,"data":[1,true]}');
    await expect(one.callbacks.call(player, 'question', 'test')).resolves.toEqual({ answer: 42 });
    expect(send).toHaveBeenCalledWith(15, callbackRequest('one', 'question', 'test'));
    off();
    await expect(handle.invokeCallback(15, input)).rejects.toThrow(/callback unavailable/);
    await expect(handle.invokeCallback(15, callbackRequest('two', 'echo'))).resolves.toBe('"two"');
    await handle.releaseOwner('two');
    await expect(handle.invokeCallback(15, callbackRequest('two', 'echo'))).rejects.toThrow(/callback unavailable/);
  });


  it('releaseOwner removes steps, providers, listeners and translations of that owner only', async () => {
    const { deps, handle } = setup();
    const a = handle.forOwner('res-a');
    const b = handle.forOwner('res-b');
    const listenerA = vi.fn();
    const listenerB = vi.fn();
    for (const [api, n] of [[a, 'a'], [b, 'b']] as const) {
      api.creation.registerStep(step(`step-${n}`));
      api.identity.registerProvider({ name: `prov-${n}`, interactive: false, authenticate: async () => ({ ok: false, reason: '' }) });
      api.i18n.register(n, { fr: { k: `fr-${n}` }, en: { k: `en-${n}` } });
      await api.extensions.register({ name: `ext-${n}`, load: async () => 1, save: async () => {} });
    }
    a.on('characterDeleted', listenerA);
    b.on('characterDeleted', listenerB);

    await handle.releaseOwner('res-a');

    expect(deps.steps.get('step-a')).toBeUndefined();
    expect(deps.steps.get('step-b')).toBeDefined();
    expect(deps.identity.get('prov-a')).toBeUndefined();
    expect(deps.identity.get('prov-b')).toBeDefined();
    expect(deps.i18n.t('en', 'a.k')).toBe('a.k');
    expect(deps.i18n.t('en', 'b.k')).toBe('en-b');
    // extension of res-a is gone: it can be registered again
    await expect(
      handle.forOwner('res-c').extensions.register({ name: 'ext-a', load: async () => 1, save: async () => {} }),
    ).resolves.toBeUndefined();
    await expect(
      handle.forOwner('res-c').extensions.register({ name: 'ext-b', load: async () => 1, save: async () => {} }),
    ).rejects.toThrow(/already registered/);
    deps.emitter.emit('characterDeleted', { accountId: 1, characterId: 1 });
    expect(listenerA).not.toHaveBeenCalled();
    expect(listenerB).toHaveBeenCalledTimes(1);
  });

  it('releaseOwner unregisters everything synchronously even when the save never settles', async () => {
    const { deps, handle } = setup();
    const s: PlayerState = {
      mpPlayerId: 1,
      accountId: 1,
      locale: 'en',
      character: makeCharacter(10),
      ext: {},
      valid: true,
    };
    deps.players.add(s);
    const a = handle.forOwner('res-a');
    const listener = vi.fn();
    a.creation.registerStep(step('step-a'));
    a.identity.registerProvider({ name: 'prov-a', interactive: false, authenticate: async () => ({ ok: false, reason: '' }) });
    a.i18n.register('a', { fr: { k: 'fr-a' }, en: { k: 'en-a' } });
    const save = vi.fn(() => new Promise<void>(() => {}));
    await a.extensions.register({ name: 'ext-a', load: async () => 1, save });
    a.on('characterDeleted', listener);

    // The runtime drops the async part of resourceStop: do not await.
    void handle.releaseOwner('res-a');

    expect(deps.steps.get('step-a')).toBeUndefined();
    expect(deps.identity.get('prov-a')).toBeUndefined();
    expect(deps.i18n.t('en', 'a.k')).toBe('a.k');
    expect(s.ext['ext-a']).toBeUndefined();
    expect(Object.keys(await deps.extensions.loadAll(10))).toEqual([]);
    deps.emitter.emit('characterDeleted', { accountId: 1, characterId: 1 });
    expect(listener).not.toHaveBeenCalled();
    // the save still ran (in the background) with the data captured at release
    await Promise.resolve();
    expect(save).toHaveBeenCalledWith(10, 1, expect.anything());
  });
});

describe('installHandshake', () => {
  function fakeMp() {
    const handlers = new Map<string, ((...a: any[]) => void)[]>();
    return {
      events: {
        on: (e: string, h: (...a: any[]) => void) =>
          void handlers.set(e, [...(handlers.get(e) ?? []), h]),
        emit: (e: string, ...a: any[]) =>
          (handlers.get(e) ?? []).forEach((h) => { h(...a); }),
      },
    };
  }

  it('replies with the handle and emits cyberrp:started', () => {
    const mp = fakeMp();
    const started = vi.fn();
    mp.events.on('cyberrp:started', started);
    const { handle } = setup();
    installHandshake(mp, handle);
    const reply = vi.fn();
    mp.events.emit('cyberrp:handshake', 1, 'res', reply);
    expect(reply).toHaveBeenCalledWith({ ok: true, handle });
    expect(started).toHaveBeenCalledTimes(1);
  });

  it('uninstall removes the handshake listener', () => {
    const handlers = new Map<string, ((...a: any[]) => void)[]>();
    const mp = {
      events: {
        on: (e: string, h: (...a: any[]) => void) =>
          void handlers.set(e, [...(handlers.get(e) ?? []), h]),
        off: (e: string, h: (...a: any[]) => void) =>
          void handlers.set(e, (handlers.get(e) ?? []).filter((x) => x !== h)),
        emit: (e: string, ...a: any[]) =>
          (handlers.get(e) ?? []).forEach((h) => { h(...a); }),
      },
    };
    const hs = installHandshake(mp, setup().handle);
    hs.uninstall();
    const reply = vi.fn();
    mp.events.emit('cyberrp:handshake', 1, 'res', reply);
    expect(reply).not.toHaveBeenCalled();
  });

  it('refuses another major and logs the resource name', () => {
    const mp = fakeMp();
    const log = vi.fn();
    installHandshake(mp, setup().handle, log);
    const reply = vi.fn();
    mp.events.emit('cyberrp:handshake', 2, 'old-res', reply);
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/CyberRPVersionMismatch.*old-res/));
  });
});

it('scopes eye glow and releases its owner, refusing the reserved owner', async () => {
  const { deps } = setup();
  const eyeGlow = { set: vi.fn(), isOn: vi.fn(() => true), releaseOwner: vi.fn(), current: vi.fn(), stop: vi.fn(), list: vi.fn() };
  const handle = buildCoreHandle({ ...deps, eyeGlow });
  handle.forOwner('police').eyeGlow.set(1, true);
  expect(eyeGlow.set).toHaveBeenCalledWith(1, 'police', true);
  expect(handle.forOwner('police').eyeGlow.isOn(1)).toBe(true);
  await handle.releaseOwner('police');
  expect(eyeGlow.releaseOwner).toHaveBeenCalledWith('police');
  expect(() => handle.forOwner('cyberrp:admin')).toThrow(TypeError);
});
