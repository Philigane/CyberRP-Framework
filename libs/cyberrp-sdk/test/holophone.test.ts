import { describe, expect, test, vi } from 'vitest';
import {
  HOLO_API_MAJOR, HOLO_HANDSHAKE, HOLO_STARTED, HOLO_STOPPING, createHolophoneFacade,
  type HoloHandle, type HoloHooks, type HoloManifest, type HoloManifestData,
} from '../src/holophone';
import { createCyberRP, type CyberRPCoreHandle, type CyberRPServerApi, type MpLike, type RPPlayer, type ServerCallback } from '../src/server';

function fakeMp(name = 'yellowline'): MpLike {
  const handlers = new Map<string, ((...a: any[]) => void)[]>();
  return {
    events: {
      on: (e, h) => void handlers.set(e, [...(handlers.get(e) ?? []), h]),
      emit: (e, ...a) => (handlers.get(e) ?? []).forEach(h => h(...a)),
    },
    resources: { getCurrentName: () => name },
  };
}

function fakeHandle() {
  const offs: ReturnType<typeof vi.fn>[] = [];
  const handle = {
    register: vi.fn((_m: HoloManifestData, _h: HoloHooks) => ({ ok: true }) as { ok: true } | { ok: false; reason: string }),
    unregister: vi.fn(), release: vi.fn(),
    numberOf: vi.fn(() => 'NC-555-0001'), characterOf: vi.fn(() => 1),
    notify: vi.fn(() => ({ ok: true as const })),
    pay: vi.fn(async () => ({ ok: true as const, paymentId: 'p1' })),
    sendMessage: vi.fn(async () => ({ ok: true as const })),
    on: vi.fn((_e: string, _h: (e: never) => void) => { const off = vi.fn(); offs.push(off); return off; }),
  };
  return { handle: handle satisfies HoloHandle, offs };
}

const serve = (mp: MpLike, handle: HoloHandle, state = { up: true }) => {
  mp.events.on(HOLO_HANDSHAKE, (major: number, _owner: string, reply: (r: unknown) => void) => {
    if (!state.up) return;
    reply(major === HOLO_API_MAJOR ? { ok: true, handle } : { ok: false, error: 'major' });
  });
  return state;
};

const dataApp = (over: Partial<HoloManifest> = {}): HoloManifest => ({
  id: 'yellowline:cab', name: 'Cab', description: 'Taxi', developer: 'YL', icon: '<svg/>',
  kind: 'thirdParty', mode: 'data', permissions: [],
  data: { start: () => ({ title: 'Cab', blocks: [] }), on: () => ({ title: 'Cab', blocks: [] }) },
  ...over,
});

function setup(mp = fakeMp(), callbacks: Record<string, ServerCallback> = {}) {
  const logError = vi.fn();
  const player = (id: number) => (id === 7 ? ({ id: 7, character: { id: 70 } } as unknown as RPPlayer) : undefined);
  const api = createHolophoneFacade({ mp, owner: 'yellowline', player, callback: name => callbacks[name], logError });
  return { mp, api, logError };
}

const hooksOf = (handle: ReturnType<typeof fakeHandle>['handle']): HoloHooks => handle.register.mock.calls.at(-1)![1];

describe('rp.holophone', () => {
  test('without the Holophone every call answers without throwing', async () => {
    const { api } = setup();
    api.apps.register(dataApp());
    expect(api.available).toBe(false);
    expect(api.numberOf(1)).toBeNull();
    expect(api.characterOf('NC-555-0001')).toBeNull();
    expect(api.notify(1, { appId: 'yellowline:cab', title: 'a', body: 'b' })).toEqual({ ok: false, reason: 'unavailable' });
    expect(await api.sendMessage('system', 'NC-555-0001', 'x')).toEqual({ ok: false, reason: 'unavailable' });
  });

  test('every hook starts the code of the app from a timer, so its answer crosses back', async () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    const ran: string[] = [];
    const screen = { title: 'Cab', blocks: [] };
    const { api } = setup(mp, { ask: () => { ran.push('server'); return 1; } });
    api.apps.register(dataApp({
      access: { check: () => { ran.push('check'); return true; } },
      data: { start: () => { ran.push('start'); return screen; }, on: () => { ran.push('action'); return screen; } },
    }));
    const hooks = hooksOf(handle);
    const answers = [hooks.check(7), hooks.start(7), hooks.action(7, 'go', {}), hooks.server(7, 'ask', null)];
    for (let i = 0; i < 20; i++) await null;
    expect(ran).toEqual([]);
    expect(await Promise.all(answers)).toEqual([true, screen, screen, 1]);
  });

  test('an app registered before the Holophone starts is registered on HOLO_STARTED', () => {
    const { mp, api } = setup();
    api.apps.register(dataApp());
    const { handle } = fakeHandle();
    serve(mp, handle);
    mp.events.emit(HOLO_STARTED);
    expect(handle.register).toHaveBeenCalledTimes(1);
    expect(api.available).toBe(true);
  });

  test('a Holophone restart replays apps and listeners once each', () => {
    const mp = fakeMp();
    const first = fakeHandle();
    serve(mp, first.handle);
    const { api } = setup(mp);
    api.apps.register(dataApp());
    api.on('appPaid', () => {});
    mp.events.emit(HOLO_STARTED); // already connected
    expect(first.handle.register).toHaveBeenCalledTimes(1);
    mp.events.emit(HOLO_STOPPING);
    expect(api.available).toBe(false);
    mp.events.emit(HOLO_STARTED);
    expect(first.handle.register).toHaveBeenCalledTimes(2);
    expect(first.handle.on).toHaveBeenCalledTimes(2);
  });

  test('a refused manifest throws the reason and is not replayed', () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    const { api } = setup(mp);
    handle.register.mockReturnValueOnce({ ok: false, reason: 'id: prefix' });
    expect(() => api.apps.register(dataApp())).toThrow('id: prefix');
    mp.events.emit(HOLO_STOPPING);
    mp.events.emit(HOLO_STARTED);
    expect(handle.register).toHaveBeenCalledTimes(1);
  });

  test('a manifest refused at replay is logged and the next one is still registered', () => {
    const { mp, api, logError } = setup();
    api.apps.register(dataApp({ id: 'yellowline:bad' }));
    api.apps.register(dataApp());
    const { handle } = fakeHandle();
    handle.register.mockReturnValueOnce({ ok: false, reason: 'icon' });
    serve(mp, handle);
    mp.events.emit(HOLO_STARTED);
    expect(handle.register).toHaveBeenCalledTimes(2);
    expect(logError).toHaveBeenCalledTimes(1);
  });

  test('the remove function unregisters and forgets, unless the app was registered again', () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    const { api } = setup(mp);
    const removeOld = api.apps.register(dataApp());
    const remove = api.apps.register(dataApp({ name: 'Cab 2' }));
    removeOld();
    expect(handle.unregister).not.toHaveBeenCalled();
    remove();
    expect(handle.unregister).toHaveBeenCalledWith('yellowline:cab');
    mp.events.emit(HOLO_STOPPING);
    mp.events.emit(HOLO_STARTED);
    expect(handle.register).toHaveBeenCalledTimes(2);
  });

  test('hooks receive a player id and give the app its player', async () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    const { api } = setup(mp);
    const start = vi.fn(() => ({ title: 'T', blocks: [] }));
    const check = vi.fn(() => true);
    api.apps.register(dataApp({ access: { check }, data: { start, on: start } }));
    expect(await hooksOf(handle).start(7)).toEqual({ title: 'T', blocks: [] });
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }));
    expect(await hooksOf(handle).check(7)).toBe(true);
    expect(check).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }));
  });

  test('hooks of a player who left reject with "offline"', async () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    setup(mp).api.apps.register(dataApp());
    await expect(hooksOf(handle).start(8)).rejects.toThrow('offline');
  });

  test('server hook runs the callback of the same resource and refuses an unknown name', async () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    const ride = vi.fn(async () => ({ eta: 3 }));
    setup(mp, { ride }).api.apps.register(dataApp());
    expect(await hooksOf(handle).server(7, 'ride', { to: 'x' })).toEqual({ eta: 3 });
    expect(ride).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }), { to: 'x' });
    await expect(hooksOf(handle).server(7, 'nope', null)).rejects.toThrow('unknownCallback');
  });

  test('the manifest sent holds no function and says a free rule exists', () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    setup(mp).api.apps.register(dataApp({ access: { org: 'NCPD', check: () => true } }));
    const sent = handle.register.mock.calls[0]![0];
    expect(JSON.parse(JSON.stringify(sent))).toEqual(sent);
    expect(sent.access).toEqual({ org: 'NCPD', checked: true });
    expect('data' in sent).toBe(false);
  });

  test('the action context pays and notifies for this app and this player', async () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    let paid: unknown;
    setup(mp).api.apps.register(dataApp({ data: {
      start: () => ({ title: 'T', blocks: [] }),
      on: async (_p, action, ctx) => {
        paid = await ctx.pay(40, 'Course');
        ctx.notify('Cab', 'En route');
        return { title: `${action} ${ctx.values['to']}`, blocks: [] };
      },
    } }));
    expect(await hooksOf(handle).action(7, 'go', { to: 'Watson' })).toEqual({ title: 'go Watson', blocks: [] });
    expect(paid).toEqual({ ok: true, paymentId: 'p1' });
    expect(handle.pay).toHaveBeenCalledWith(7, 'yellowline:cab', 40, 'Course');
    expect(handle.notify).toHaveBeenCalledWith(70, { appId: 'yellowline:cab', title: 'Cab', body: 'En route' });
  });

  test('notify takes a player or a character id', () => {
    const mp = fakeMp();
    const { handle } = fakeHandle();
    serve(mp, handle);
    const { api } = setup(mp);
    const n = { appId: 'yellowline:cab', title: 'a', body: 'b' };
    api.notify({ id: 7, character: { id: 70 } } as unknown as RPPlayer, n);
    api.notify(71, n);
    expect(handle.notify.mock.calls.map(c => (c as unknown[])[0])).toEqual([70, 71]);
  });

  test('a removed listener is detached and not replayed', () => {
    const mp = fakeMp();
    const { handle, offs } = fakeHandle();
    serve(mp, handle);
    const { api } = setup(mp);
    api.on('callEnded', () => {})();
    expect(offs[0]).toHaveBeenCalledTimes(1);
    mp.events.emit(HOLO_STOPPING);
    mp.events.emit(HOLO_STARTED);
    expect(handle.on).toHaveBeenCalledTimes(1);
  });

  test('a Holophone of another major is unavailable and logged, not thrown', () => {
    const mp = fakeMp();
    mp.events.on(HOLO_HANDSHAKE, (_m: number, _o: string, reply: (r: unknown) => void) => reply({ ok: false, error: 'major 2' }));
    const { api, logError } = setup(mp);
    expect(api.available).toBe(false);
    expect(logError).toHaveBeenCalledTimes(1);
  });

  test('getCyberRP exposes it, runs its own callbacks and releases it on resourceStop', async () => {
    const mp = fakeMp();
    const scoped = {
      callbacks: { register: vi.fn(() => vi.fn()) },
      players: { get: () => ({ id: 7, isValid: () => true }) },
    } as unknown as CyberRPServerApi;
    const core: CyberRPCoreHandle = { api: scoped, forOwner: () => scoped, releaseOwner: vi.fn(async () => {}) };
    mp.events.on('cyberrp:handshake', (_m: number, _o: string, reply: (r: unknown) => void) => reply({ ok: true, handle: core }));
    const { handle } = fakeHandle();
    serve(mp, handle);
    const api = createCyberRP(mp);
    api.callbacks.register('ride', player => ({ rider: player.id }));
    api.holophone.apps.register(dataApp());
    expect(await hooksOf(handle).server(7, 'ride', null)).toEqual({ rider: 7 });
    mp.events.emit('resourceStop');
    expect(handle.release).toHaveBeenCalledTimes(1);
  });
});
