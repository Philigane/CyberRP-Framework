import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  CyberRPStaleHandle,
  CyberRPUnavailable,
  CyberRPVersionMismatch,
  createCyberRP,
  type CyberRPCoreHandle,
  type CyberRPServerApi,
  type MpLike,
  type RPPlayer,
} from '../src/server';

function fakeMp(name = 'my-res') {
  const handlers = new Map<string, ((...a: any[]) => void)[]>();
  const mp: MpLike = {
    events: {
      on: (e, h) => void handlers.set(e, [...(handlers.get(e) ?? []), h]),
      emit: (e, ...a) => (handlers.get(e) ?? []).forEach((h) => h(...a)),
    },
    resources: { getCurrentName: () => name },
  };
  return mp;
}

function fakeCore() {
  const player = {
    id: 1,
    isValid: () => true,
    save: vi.fn(async () => {}),
    meta: { get: () => 1 },
  } as unknown as RPPlayer;
  const scoped = {
    apiMajor: 1,
    players: {
      get: vi.fn(() => player),
      all: () => [player],
      byCharacterId: () => player,
    },
    on: vi.fn(() => vi.fn()),
    extensions: { register: vi.fn(async () => {}) },
    creation: { registerStep: vi.fn() },
    identity: { registerProvider: vi.fn() },
    i18n: { register: vi.fn(), t: () => '', locales: () => [], defaultLocale: () => 'fr', loadFiles: vi.fn(), uiTexts: () => ({}) },
    db: {},
  } as unknown as CyberRPServerApi;
  const handle: CyberRPCoreHandle = {
    api: scoped,
    forOwner: vi.fn(() => scoped),
    releaseOwner: vi.fn(async () => {}),
  };
  return { player, scoped, handle };
}

const serve = (mp: MpLike, handle: CyberRPCoreHandle, major = 1) =>
  mp.events.on('cyberrp:handshake', (m: number, _o: string, reply: any) =>
    reply(
      m === major
        ? { ok: true, handle }
        : { ok: false, error: `core API major ${major}` },
    ),
  );

describe('server SDK', () => {
  it('inventory unwraps live players and guards retained inventory handles after restart', () => {
    const mp = fakeMp();
    const core = fakeCore();
    const inventory = {
      count: () => 0, has: () => false, list: () => [], canCarry: () => true,
      add: () => ({ ok: true as const }), remove: () => ({ ok: true as const }),
      removeEntry: () => ({ ok: true as const }),
    };
    core.scoped.inventory = {
      of: vi.fn(() => inventory), transfer: vi.fn(() => ({ ok: true as const })), seed: async () => ({ ok: true }),
      batch: fn => { fn(); return { ok: true }; }, defineItem: vi.fn(), registerUsable: vi.fn(() => () => {}),
    };
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    const player = api.players.get(1)!;
    const held = api.inventory.of(player);
    expect(core.scoped.inventory.of).toHaveBeenCalledWith(core.player);
    api.inventory.transfer(player, 2, 'cash', 1);
    expect(core.scoped.inventory.transfer).toHaveBeenCalledWith(core.player, 2, 'cash', 1);
    expect(held.count('cash')).toBe(0);
    mp.events.emit('cyberrp:stopping');
    expect(() => held.count('cash')).toThrow(CyberRPStaleHandle);
  });

  it('replays inventory definitions and only active usable registrations', () => {
    const mp = fakeMp();
    const core = fakeCore();
    core.scoped.inventory = {
      of: () => { throw new Error('unused'); }, transfer: () => ({ ok: true }), seed: async () => ({ ok: true }),
      batch: fn => { fn(); return { ok: true }; }, defineItem: vi.fn(), registerUsable: vi.fn(() => vi.fn()),
    };
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    api.inventory.defineItem({ id: 'my-res:food', category: 'consumable', weight: 1, maxStack: 10, stackable: true });
    const remove = api.inventory.registerUsable('my-res:removed', () => {});
    api.inventory.registerUsable('my-res:food', () => {});
    remove();
    mp.events.emit('cyberrp:stopping');
    mp.events.emit('cyberrp:started');
    expect(core.scoped.inventory.defineItem).toHaveBeenCalledTimes(2);
    expect(core.scoped.inventory.registerUsable).toHaveBeenCalledTimes(3);
    expect(core.scoped.inventory.registerUsable).toHaveBeenLastCalledWith('my-res:food', expect.any(Function));
  });

  it('money calls go through the live handle and throw CyberRPStaleHandle once the core stopped', () => {
    const mp = fakeMp();
    const core = fakeCore();
    const credit = vi.fn(() => ({ ok: true as const, balance: 5 }));
    core.scoped.money = { credit, accounts: vi.fn(() => []), before: vi.fn(() => vi.fn()) } as never;
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    expect(api.money.credit('MB-1111-2222', 5, 'bonus')).toEqual({ ok: true, balance: 5 });
    expect(credit).toHaveBeenCalledWith('MB-1111-2222', 5, 'bonus');
    mp.events.emit('cyberrp:stopping');
    expect(() => api.money.credit('MB-1111-2222', 5, 'bonus')).toThrow(CyberRPStaleHandle);
    expect(() => api.money.accounts(1)).toThrow(CyberRPStaleHandle);
  });

  it('money hooks are replayed on cyberrp:started, except the removed ones', () => {
    const mp = fakeMp();
    const core = fakeCore();
    const off = vi.fn();
    const before = vi.fn(() => off);
    core.scoped.money = { before } as never;
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    const keep = () => ({ fee: 1 });
    api.money.before('withdraw', keep);
    const remove = api.money.before('deposit', () => undefined);
    remove();
    expect(off).toHaveBeenCalledTimes(1);
    mp.events.emit('cyberrp:stopping');
    mp.events.emit('cyberrp:started');
    expect(before).toHaveBeenCalledTimes(3);
    expect(before).toHaveBeenLastCalledWith('withdraw', keep);
  });

  it('map points are set again on the new handle after a core restart, except the removed ones', () => {
    const mp = fakeMp();
    const core = fakeCore();
    const setPoint = vi.fn();
    const removePoint = vi.fn();
    core.scoped.map = { setPoint, removePoint };
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    const atm = { position: { x: 1, y: 2, z: 3 }, icon: 'atm' as const, label: { fr: 'Distributeur', en: 'ATM' } };
    const bar = { ...atm, icon: 'bar' as const };
    api.map.setPoint('a', bar);
    api.map.setPoint('a', atm);
    api.map.setPoint('b', bar);
    api.map.removePoint('b');
    expect(removePoint).toHaveBeenCalledWith('b');
    mp.events.emit('cyberrp:stopping');
    mp.events.emit('cyberrp:started');
    expect(setPoint).toHaveBeenCalledTimes(4);
    expect(setPoint).toHaveBeenLastCalledWith('a', atm);
  });

  it('a refused map point is not remembered', () => {
    const mp = fakeMp();
    const core = fakeCore();
    const setPoint = vi.fn((id: string) => { if (id === 'bad') throw new Error('invalid'); });
    core.scoped.map = { setPoint, removePoint: vi.fn() };
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    expect(() => api.map.setPoint('bad', {} as never)).toThrow('invalid');
    mp.events.emit('cyberrp:stopping');
    mp.events.emit('cyberrp:started');
    expect(setPoint).toHaveBeenCalledTimes(1);
  });

  it('map calls throw CyberRPStaleHandle while the core is stopped', () => {
    const mp = fakeMp();
    const core = fakeCore();
    core.scoped.map = { setPoint: vi.fn(), removePoint: vi.fn() };
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    mp.events.emit('cyberrp:stopping');
    const atm = { position: { x: 1, y: 2, z: 3 }, icon: 'atm' as const, label: { fr: 'Distributeur', en: 'ATM' } };
    expect(() => api.map.setPoint('a', atm)).toThrow(CyberRPStaleHandle);
    expect(() => api.map.removePoint('a')).toThrow(CyberRPStaleHandle);
    mp.events.emit('cyberrp:started');
    expect(core.scoped.map.setPoint).not.toHaveBeenCalled();
  });

  it('getCyberRP throws CyberRPUnavailable when the core does not answer', () => {
    expect(() => createCyberRP(fakeMp())).toThrow(CyberRPUnavailable);
  });

  it('getCyberRP throws CyberRPVersionMismatch on a different major', () => {
    const mp = fakeMp();
    serve(mp, fakeCore().handle, 2);
    expect(() => createCyberRP(mp)).toThrow(CyberRPVersionMismatch);
  });

  it('players obtained before cyberrp:stopping throw CyberRPStaleHandle', () => {
    const mp = fakeMp();
    const core = fakeCore();
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    const p = api.players.get(1) as RPPlayer;
    expect(p.id).toBe(1);
    mp.events.emit('cyberrp:stopping');
    expect(() => p.id).toThrow(CyberRPStaleHandle);
    expect(() => p.save()).toThrow(CyberRPStaleHandle);
    expect(p.isValid()).toBe(false);
    expect(() => api.players.get(1)).toThrow(CyberRPUnavailable);
  });

  it('registrations are replayed after cyberrp:started', () => {
    const mp = fakeMp();
    const first = fakeCore();
    serve(mp, first.handle);
    const api = createCyberRP(mp);
    const step = { id: 's' } as never;
    const provider = { name: 'p' } as never;
    const onHandler = vi.fn();
    api.creation.registerStep(step);
    api.identity.registerProvider(provider);
    api.i18n.register('ns', { fr: {}, en: {} });
    api.i18n.loadFiles('ns');
    void api.extensions.register({ name: 'e' } as never);
    api.on('playerLoaded', onHandler);
    expect(first.scoped.creation.registerStep).toHaveBeenCalledTimes(1);

    mp.events.emit('cyberrp:stopping');
    const second = fakeCore();
    // replace the serving core
    (mp as any).events.emit = ((orig) => (e: string, ...a: any[]) => {
      if (e === 'cyberrp:handshake') a[2]({ ok: true, handle: second.handle });
      else orig(e, ...a);
    })(mp.events.emit);
    mp.events.emit('cyberrp:started');

    expect(second.handle.forOwner).toHaveBeenCalledWith('my-res');
    expect(second.scoped.creation.registerStep).toHaveBeenCalledWith(step);
    expect(second.scoped.identity.registerProvider).toHaveBeenCalledWith(provider);
    expect(second.scoped.i18n.register).toHaveBeenCalledWith('ns', { fr: {}, en: {} });
    expect(second.scoped.i18n.loadFiles).toHaveBeenCalledWith('ns');
    expect(second.scoped.extensions.register).toHaveBeenCalledTimes(1);
    expect(second.scoped.on).toHaveBeenCalledWith('playerLoaded', expect.any(Function));
    expect(api.players.get(1)).toBeDefined();
  });

  it('a cyberrp:started while still connected does not replay', () => {
    // The runtime also calls listeners added during an emit: a resource that
    // connects inside its own cyberrp:started listener must not replay.
    const mp = fakeMp();
    const core = fakeCore();
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    api.creation.registerStep({ id: 's' } as never);
    mp.events.emit('cyberrp:started');
    expect(core.scoped.creation.registerStep).toHaveBeenCalledTimes(1);
    expect(core.handle.forOwner).toHaveBeenCalledTimes(1);
  });

  it('keys.register prefixes the id with the resource and hands the press a live player', () => {
    const mp = fakeMp('probe');
    const core = fakeCore();
    const off = vi.fn();
    const register = vi.fn((_def: unknown, _press: (p: RPPlayer) => void) => off);
    core.scoped.keys = { register } as never;
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    const onPress = vi.fn();
    const remove = api.keys.register({ id: 'hello', label: 'Hello', category: 'general', defaultKey: 'IK_G' }, onPress);
    expect(register).toHaveBeenCalledWith(
      { id: 'probe:hello', label: 'Hello', category: 'general', defaultKey: 'IK_G' },
      expect.any(Function),
    );
    register.mock.calls[0]![1](core.player);
    expect(onPress).toHaveBeenCalledOnce();
    expect(onPress.mock.calls[0]![0].isValid()).toBe(true);
    remove();
    expect(off).toHaveBeenCalledOnce();
  });

  it('key actions are registered again after a core restart, except the removed ones', () => {
    const mp = fakeMp('probe');
    const core = fakeCore();
    const register = vi.fn(() => vi.fn());
    core.scoped.keys = { register } as never;
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    const decl = { label: 'A', category: 'general', defaultKey: null };
    api.keys.register({ id: 'a', ...decl }, () => {});
    api.keys.register({ id: 'b', ...decl }, () => {})();
    mp.events.emit('cyberrp:stopping');
    mp.events.emit('cyberrp:started');
    expect(register).toHaveBeenCalledTimes(3);
    expect((register.mock.calls[2] as unknown[])[0]).toMatchObject({ id: 'probe:a' });
  });

  it('ui calls go to the live handle with the player id', async () => {
    const mp = fakeMp('probe');
    const core = fakeCore();
    const ui = {
      notify: vi.fn(),
      menu: { open: vi.fn(async () => ({ closed: 'gone' as const })), close: vi.fn() },
      input: vi.fn(async () => 'x'),
      confirm: vi.fn(async () => true),
    };
    core.scoped.ui = ui;
    serve(mp, core.handle);
    const api = createCyberRP(mp);
    const def = { title: 'T', items: [{ kind: 'button' as const, id: 'ok', label: 'OK' }] };
    api.ui.notify(core.player, { text: 'Hi' });
    expect(ui.notify).toHaveBeenCalledWith(1, { text: 'Hi' });
    await expect(api.ui.menu.open(1, def)).resolves.toEqual({ closed: 'gone' });
    expect(ui.menu.open).toHaveBeenCalledWith(1, def);
    api.ui.menu.close(core.player);
    expect(ui.menu.close).toHaveBeenCalledWith(1);
    await expect(api.ui.input(1, { title: 'T', label: 'L' })).resolves.toBe('x');
    await expect(api.ui.confirm(1, { title: 'T', text: 'Sure' })).resolves.toBe(true);
    mp.events.emit('cyberrp:stopping');
    expect(() => api.ui.notify(1, { text: 'Hi' })).toThrow(CyberRPStaleHandle);
  });

  it('own resourceStop releases the owner', () => {
    const mp = fakeMp();
    const core = fakeCore();
    serve(mp, core.handle);
    createCyberRP(mp);
    mp.events.emit('resourceStop');
    expect(core.handle.releaseOwner).toHaveBeenCalledWith('my-res');
  });

  describe('creation step schemas', () => {
    const findShared = (root: unknown): string | null => {
      const seen = new Map<object, string>();
      const walk = (v: unknown, path: string): string | null => {
        if (v === null || typeof v !== 'object') return null;
        const before = seen.get(v);
        if (before !== undefined) return `${path} (also at ${before})`;
        seen.set(v, path);
        for (const k of Object.keys(v)) {
          const f = walk((v as Record<string, unknown>)[k], `${path}.${k}`);
          if (f) return f;
        }
        return null;
      };
      return walk(root, '$');
    };
    const register = (def: Record<string, unknown>) => {
      const mp = fakeMp();
      const core = fakeCore();
      serve(mp, core.handle);
      createCyberRP(mp).creation.registerStep(def as never);
      const sent = (core.scoped.creation.registerStep as any).mock.calls[0][0];
      return sent as Record<string, any>;
    };
    const schema = z.object({ n: z.number() });

    it('reach the core as plain objects with an own safeParse', () => {
      const start = () => {};
      const def = { id: 's', schema, draftSchema: schema.partial(), start };
      const sent = register(def);
      for (const key of ['schema', 'draftSchema']) {
        const s = sent[key];
        expect(Object.keys(s)).toEqual(['safeParse']);
        expect([Object.prototype, null]).toContain(Object.getPrototypeOf(s));
        expect(typeof s.safeParse).toBe('function');
      }
      expect(sent.start).toBe(start);
      expect(def.schema).toBe(schema);
      expect(findShared(sent)).toBeNull();
    });

    it('parse into plain results', () => {
      const sent = register({ id: 's', schema });
      const ok = sent.schema.safeParse({ n: 1 });
      expect(ok).toEqual({ success: true, data: { n: 1 } });
      expect(Object.getPrototypeOf(ok.data)).toBe(Object.prototype);
      const bad = sent.schema.safeParse({ n: 'x' });
      expect(bad.success).toBe(false);
      expect(Array.isArray(bad.error.issues)).toBe(true);
      expect(bad.error.issues[0].path).toEqual(['n']);
      expect(Object.getPrototypeOf(bad.error)).toBe(Object.prototype);
      expect(findShared(ok)).toBeNull();
      expect(findShared(bad)).toBeNull();
    });
  });
});
