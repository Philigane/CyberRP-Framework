import { describe, expect, it, vi } from 'vitest';
import {
  CyberRPUnavailable,
  createCyberRP,
  type ClientPlayerInfo,
  type CyberRPClientEvents,
  type CyberRPClientHandle,
  type MpClientLike,
} from '../src/client';

/** A stand-in for the cyberrp client resource's exported handle. */
function fakeResource(apiMajor = 1) {
  let player: ClientPlayerInfo | undefined;
  const listeners = new Map<string, Set<(...a: any[]) => void>>();
  const handle: CyberRPClientHandle = {
    apiMajor,
    callbacks: { register: () => () => {}, call: async () => null },
    getPlayer: () => player,
    on(event, handler) {
      const set = listeners.get(event) ?? new Set();
      listeners.set(event, set);
      set.add(handler);
      return () => void set.delete(handler);
    },
  };
  const emit = <K extends keyof CyberRPClientEvents>(
    event: K,
    ...a: Parameters<CyberRPClientEvents[K]>
  ) => {
    if (event === 'playerLoaded') player = a[0] as ClientPlayerInfo;
    else player = undefined;
    for (const h of listeners.get(event) ?? []) h(...a);
  };
  return { handle, emit, listeners };
}

function fakeMp(exportsMap: Record<string, unknown>) {
  const events = new Map<string, ((...a: any[]) => void)[]>();
  const mp: MpClientLike = {
    exports: exportsMap as MpClientLike['exports'],
    events: {
      on: (e, h) => void events.set(e, [...(events.get(e) ?? []), h]),
    },
  };
  const fire = (e: string) => (events.get(e) ?? []).forEach((h) => h());
  return { mp, fire };
}

const alice: ClientPlayerInfo = { characterId: 7, name: 'Alice Doe', locale: 'fr' };

describe('client getCyberRP', () => {
  it('exposes the local player after playerLoaded and clears it after playerDropped', () => {
    const res = fakeResource();
    const { mp } = fakeMp({ cyberrp: { getApi: () => res.handle } });
    const api = createCyberRP(mp);
    const loaded = vi.fn();
    const dropped = vi.fn();
    api.on('playerLoaded', loaded);
    api.on('playerDropped', dropped);

    expect(api.apiMajor).toBe(1);
    expect(api.player).toBeUndefined();

    res.emit('playerLoaded', alice);
    expect(api.player).toEqual(alice);
    expect(loaded).toHaveBeenCalledWith(alice);

    res.emit('playerDropped');
    expect(api.player).toBeUndefined();
    expect(dropped).toHaveBeenCalledTimes(1);
  });

  it('stops calling a handler once it is unsubscribed', () => {
    const res = fakeResource();
    const { mp } = fakeMp({ cyberrp: { getApi: () => res.handle } });
    const api = createCyberRP(mp);
    const loaded = vi.fn();
    const off = api.on('playerLoaded', loaded);
    off();
    res.emit('playerLoaded', alice);
    expect(loaded).not.toHaveBeenCalled();
  });

  it('throws CyberRPUnavailable when cyberrp is not running', () => {
    const { mp } = fakeMp({});
    expect(() => createCyberRP(mp)).toThrowError(
      expect.objectContaining({ name: 'CyberRPUnavailable' }),
    );
    expect(() => createCyberRP(mp)).toThrow(CyberRPUnavailable);
  });

  it('throws CyberRPUnavailable when the export call itself fails', () => {
    const { mp } = fakeMp({
      cyberrp: {
        getApi: () => {
          throw new Error('resource unreachable');
        },
      },
    });
    expect(() => createCyberRP(mp)).toThrowError(
      expect.objectContaining({ name: 'CyberRPUnavailable' }),
    );
  });

  it('refuses a core of another API major', () => {
    const res = fakeResource(2);
    const { mp } = fakeMp({ cyberrp: { getApi: () => res.handle } });
    expect(() => createCyberRP(mp)).toThrowError(
      expect.objectContaining({ name: 'CyberRPVersionMismatch' }),
    );
  });

  it('re-attaches its listeners to the new handle after cyberrp restarts', () => {
    const first = fakeResource();
    const second = fakeResource();
    const table: Record<string, any> = { cyberrp: { getApi: () => first.handle } };
    const { mp, fire } = fakeMp(table);
    const api = createCyberRP(mp);
    const loaded = vi.fn();
    api.on('playerLoaded', loaded);

    table.cyberrp = { getApi: () => second.handle };
    fire('cyberrp:started');
    second.emit('playerLoaded', alice);

    expect(loaded).toHaveBeenCalledWith(alice);
    expect(api.player).toEqual(alice);
  });

  it('throws CyberRPUnavailable on use while cyberrp is stopped', () => {
    const res = fakeResource();
    const table: Record<string, any> = { cyberrp: { getApi: () => res.handle } };
    const { mp } = fakeMp(table);
    const api = createCyberRP(mp);
    delete table.cyberrp;
    expect(() => api.player).toThrowError(
      expect.objectContaining({ name: 'CyberRPUnavailable' }),
    );
  });
});

describe("client getCyberRP (default instance)", () => {
  it("re-attaches after cyberrp:started even when first called after the listener was registered at load", async () => {
    const first = fakeResource();
    const second = fakeResource();
    const table: Record<string, any> = { cyberrp: { getApi: () => first.handle } };
    const { mp, fire } = fakeMp(table);
    vi.resetModules();
    (globalThis as any).mp = mp;
    try {
      const sdk = await import("../src/client"); // listener registered here, at module load
      const api = sdk.getCyberRP(); // first call comes later
      const loaded = vi.fn();
      api.on("playerLoaded", loaded);

      table.cyberrp = { getApi: () => second.handle };
      fire("cyberrp:started");
      second.emit("playerLoaded", alice);
      expect(loaded).toHaveBeenCalledWith(alice);
    } finally {
      delete (globalThis as any).mp;
    }
  });

  it("does not throw at load when there is no runtime, and getCyberRP reports unavailable", async () => {
    vi.resetModules();
    delete (globalThis as any).mp;
    const sdk = await import("../src/client");
    expect(() => sdk.getCyberRP()).toThrowError(expect.objectContaining({ name: "CyberRPUnavailable" }));
  });
});

it('publishes owned loading events with an idempotent end', () => {
  const { handle } = fakeResource();
  const { mp } = fakeMp({ cyberrp: { getApi: () => handle } });
  const emit = vi.fn();
  mp.resources = { getCurrentName: () => 'wardrobe' };
  mp.events!.emit = emit;
  const ticket = createCyberRP(mp).loading.begin({ title: 'Opening wardrobe' });
  ticket.update({ progress: 40 });
  ticket.end();
  ticket.end();
  ticket.update({ progress: 100 });
  expect(emit.mock.calls).toEqual([
    ['cyberrp:loading:begin', 'wardrobe', '1', { title: 'Opening wardrobe' }],
    ['cyberrp:loading:update', 'wardrobe', '1', { progress: 40 }],
    ['cyberrp:loading:end', 'wardrobe', '1'],
  ]);
});

/** A handle with the lot 9 ui and keys, recording what reaches the core. */
function lot9Resource() {
  const res = fakeResource();
  const off = vi.fn();
  const keys = {
    register: vi.fn((_owner: string, _def: unknown) => off),
    keyOf: vi.fn((id: string) => (id === 'probe:hello' ? 'IK_G' : null)),
    releaseOwner: vi.fn(),
  };
  const ui = {
    notify: vi.fn(),
    help: { show: vi.fn(), hide: vi.fn() },
    menu: { open: vi.fn(() => ({ update: vi.fn(), close: vi.fn() })) },
    input: vi.fn(async () => 'x'),
    confirm: vi.fn(async () => true),
    releaseOwner: vi.fn(),
  };
  Object.assign(res.handle, { keys, ui });
  return { ...res, keys, ui, off };
}

function probeMp(table: Record<string, unknown>) {
  const events = new Map<string, ((...a: any[]) => void)[]>();
  const mp: MpClientLike = {
    exports: table as MpClientLike['exports'],
    resources: { getCurrentName: () => 'probe' },
    events: { on: (e, h) => void events.set(e, [...(events.get(e) ?? []), h]) },
  };
  const fire = (e: string) => (events.get(e) ?? []).forEach((h) => h());
  return { mp, fire };
}

describe('client getCyberRP ui and keys', () => {
  const decl = { id: 'hello', label: 'Hello', category: 'general', defaultKey: 'IK_G', onPress: () => {} };

  it('registers an action as resource:id and reads keys by short or full id', () => {
    const res = lot9Resource();
    const { mp } = probeMp({ cyberrp: { getApi: () => res.handle } });
    const api = createCyberRP(mp);
    const remove = api.keys.register(decl);
    expect(res.keys.register).toHaveBeenCalledWith('probe', expect.objectContaining({ id: 'probe:hello' }));
    expect(api.keys.keyOf('hello')).toBe('IK_G');
    expect(api.keys.keyOf('cyberrp:vehicles.lock')).toBeNull();
    expect(res.keys.keyOf).toHaveBeenLastCalledWith('cyberrp:vehicles.lock');
    remove();
    expect(res.off).toHaveBeenCalledOnce();
  });

  it('passes the resource to ui calls and prefixes the action of a help', async () => {
    const res = lot9Resource();
    const { mp } = probeMp({ cyberrp: { getApi: () => res.handle } });
    const api = createCyberRP(mp);
    api.ui.notify({ text: 'Hi' });
    expect(res.ui.notify).toHaveBeenCalledWith('probe', { text: 'Hi' });
    api.ui.help.show('greet', { action: 'hello', text: 'Greet' });
    expect(res.ui.help.show).toHaveBeenCalledWith('probe', 'greet', { action: 'probe:hello', text: 'Greet' });
    api.ui.help.hide('greet');
    expect(res.ui.help.hide).toHaveBeenCalledWith('probe', 'greet');
    const handlers = { onSelect: vi.fn() };
    const def = { title: 'T', items: [{ kind: 'button' as const, id: 'ok', label: 'OK' }] };
    api.ui.menu.open(def, handlers);
    expect(res.ui.menu.open).toHaveBeenCalledWith('probe', def, handlers);
    await expect(api.ui.input({ title: 'T', label: 'L' })).resolves.toBe('x');
    await expect(api.ui.confirm({ title: 'T', text: 'Sure' })).resolves.toBe(true);
  });

  it('registers its actions and shown helps again on the new handle after cyberrp restarts', () => {
    const first = lot9Resource();
    const second = lot9Resource();
    const table: Record<string, any> = { cyberrp: { getApi: () => first.handle } };
    const { mp, fire } = probeMp(table);
    const api = createCyberRP(mp);
    api.keys.register(decl);
    api.keys.register({ ...decl, id: 'gone' })();
    api.ui.help.show('greet', { action: 'hello', text: 'Greet' });
    api.ui.help.show('old', { key: 'IK_C', text: 'Old' });
    api.ui.help.hide('old');
    table.cyberrp = { getApi: () => second.handle };
    fire('cyberrp:started');
    expect(second.keys.register).toHaveBeenCalledExactlyOnceWith('probe', expect.objectContaining({ id: 'probe:hello' }));
    expect(second.ui.help.show).toHaveBeenCalledExactlyOnceWith('probe', 'greet', { action: 'probe:hello', text: 'Greet' });
  });

  it('own resourceStop removes its actions, helps and menus from the core', () => {
    const res = lot9Resource();
    const { mp, fire } = probeMp({ cyberrp: { getApi: () => res.handle } });
    const api = createCyberRP(mp);
    api.keys.register(decl);
    api.ui.help.show('greet', { key: 'IK_G', text: 'Greet' });
    fire('resourceStop');
    expect(res.off).toHaveBeenCalledOnce();
    expect(res.keys.releaseOwner).toHaveBeenCalledWith('probe');
    expect(res.ui.releaseOwner).toHaveBeenCalledWith('probe');
  });

  it('throws CyberRPUnavailable on an older core without ui or keys', () => {
    const res = fakeResource();
    const { mp } = probeMp({ cyberrp: { getApi: () => res.handle } });
    const api = createCyberRP(mp);
    expect(() => api.ui.notify({ text: 'Hi' })).toThrowError(expect.objectContaining({ name: 'CyberRPUnavailable' }));
    expect(() => api.keys.register(decl)).toThrowError(expect.objectContaining({ name: 'CyberRPUnavailable' }));
  });
});

it('eye glow scopes requests and releases the client resource on stop', () => {
  const res = fakeResource();
  const eyeGlow = { set: vi.fn(), isOn: vi.fn(() => true), releaseOwner: vi.fn() };
  res.handle.eyeGlow = eyeGlow;
  const { mp, fire } = fakeMp({ cyberrp: { getApi: () => res.handle } });
  mp.resources = { getCurrentName: () => 'police' };
  const api = createCyberRP(mp); api.eyeGlow.set(true);
  expect(eyeGlow.set).toHaveBeenCalledWith('police', true); expect(api.eyeGlow.isOn()).toBe(true);
  fire('resourceStop'); expect(eyeGlow.releaseOwner).toHaveBeenCalledWith('police');
});
it('set(true, \'call\') relays owner "res:call"; an invalid sub throws', () => {
  const res = fakeResource();
  const eyeGlow = { set: vi.fn(), isOn: vi.fn(() => true), releaseOwner: vi.fn() };
  res.handle.eyeGlow = eyeGlow;
  const { mp } = fakeMp({ cyberrp: { getApi: () => res.handle } });
  mp.resources = { getCurrentName: () => 'police' };
  const api = createCyberRP(mp);
  api.eyeGlow.set(true, 'call');
  expect(eyeGlow.set).toHaveBeenCalledWith('police:call', true);
  for (const bad of ['', 'Call', 'a:b', 'x y']) expect(() => api.eyeGlow.set(true, bad)).toThrow(TypeError);
  expect(eyeGlow.set).toHaveBeenCalledTimes(1);
});
it('eye glow rejects an older core', () => {
  const res = fakeResource(); const { mp } = fakeMp({ cyberrp: { getApi: () => res.handle } });
  mp.resources = { getCurrentName: () => 'police' };
  const api = createCyberRP(mp);
  expect(() => api.eyeGlow.set(true)).toThrow(CyberRPUnavailable);
  expect(() => api.eyeGlow.isOn()).toThrow(CyberRPUnavailable);
});
it('first person scopes to the resource, releases on stop, rejects an older core', () => {
  const res = fakeResource();
  const firstPerson = { set: vi.fn(), releaseOwner: vi.fn() };
  res.handle.firstPerson = firstPerson;
  const { mp, fire } = fakeMp({ cyberrp: { getApi: () => res.handle } });
  mp.resources = { getCurrentName: () => 'phone' };
  createCyberRP(mp).firstPerson.set(true);
  expect(firstPerson.set).toHaveBeenCalledWith('phone', true);
  fire('resourceStop'); expect(firstPerson.releaseOwner).toHaveBeenCalledWith('phone');
  const old = fakeResource(); const o = fakeMp({ cyberrp: { getApi: () => old.handle } });
  o.mp.resources = { getCurrentName: () => 'phone' };
  expect(() => createCyberRP(o.mp).firstPerson.set(true)).toThrow(CyberRPUnavailable);
});
it('crouch block scopes to the resource, releases on stop, rejects an older core', () => {
  const res = fakeResource();
  const crouchBlock = { set: vi.fn(), releaseOwner: vi.fn() };
  res.handle.crouchBlock = crouchBlock;
  const { mp, fire } = fakeMp({ cyberrp: { getApi: () => res.handle } });
  mp.resources = { getCurrentName: () => 'phone' };
  const api = createCyberRP(mp);
  api.crouchBlock.set(true);
  expect(crouchBlock.set).toHaveBeenCalledWith('phone', true);
  fire('resourceStop'); expect(crouchBlock.releaseOwner).toHaveBeenCalledWith('phone');
  const old = fakeResource(); const o = fakeMp({ cyberrp: { getApi: () => old.handle } });
  o.mp.resources = { getCurrentName: () => 'phone' };
  expect(() => createCyberRP(o.mp).crouchBlock.set(true)).toThrow(CyberRPUnavailable);
});
