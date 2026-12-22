import { describe, expect, it, vi } from 'vitest';
import { createVView } from '../src/inventory/v-view';

const sword = { item: 'sword' };

function setup(opts: { weapon?: { item: unknown }; holsterAfter?: number; allowed?: boolean; screen?: boolean; itp?: boolean; equipped?: boolean } = {}) {
  const calls: string[] = [];
  let weapon = opts.weapon;
  let polls = 0;
  const pending: Array<() => void> = [];
  let manual = false;
  let allowed = opts.allowed ?? true;
  let screen = opts.screen ?? false;
  const deps = {
    activeWeapon: vi.fn(() => {
      polls++;
      return weapon;
    }),
    holster: vi.fn(() => {
      calls.push('holster');
      if (opts.holsterAfter === 0) weapon = undefined;
    }),
    draw: vi.fn((item: unknown) => void calls.push(`draw:${String(item)}`)),
    stillEquipped: vi.fn(() => opts.equipped ?? true),
    setMeta: vi.fn((on: boolean) => void calls.push(`meta:${on}`)),
    thirdPersonAllowed: vi.fn(() => allowed),
    inScreenMode: vi.fn(() => screen),
    itpReady: vi.fn(() => opts.itp ?? true),
    wait: vi.fn((ms: number) => {
      calls.push(`wait:${ms}`);
      if (ms === 100 && opts.holsterAfter !== undefined && ++waits >= opts.holsterAfter) weapon = undefined;
      if (manual) return new Promise<void>((r) => pending.push(r));
      return Promise.resolve();
    }),
  };
  let waits = 0;
  return {
    deps,
    calls,
    pending,
    hold: () => { manual = true; },
    release: () => { manual = false; pending.splice(0).forEach((r) => { r(); }); },
    polls: () => polls,
    setAllowed: (value: boolean) => { allowed = value; },
    setScreen: (value: boolean) => { screen = value; },
  };
}

describe('v-view', () => {
  it('without a weapon: meta on, no holster', async () => {
    const t = setup();
    const v = createVView(t.deps);
    await v.set(true);
    expect(t.deps.holster).not.toHaveBeenCalled();
    expect(t.calls).toEqual(['meta:true']);
    expect(v.isOn()).toBe(true);
  });

  it('holsters once and sets meta after the weapon is away (3rd poll)', async () => {
    const t = setup({ weapon: sword, holsterAfter: 3 });
    const v = createVView(t.deps);
    await v.set(true);
    expect(t.deps.holster).toHaveBeenCalledTimes(1);
    expect(t.calls).toEqual(['holster', 'wait:100', 'wait:100', 'wait:100', 'meta:true']);
  });

  it('meta on anyway after 2000 ms when the weapon never leaves', async () => {
    const t = setup({ weapon: sword });
    const v = createVView(t.deps);
    await v.set(true);
    expect(t.calls.filter((c) => c === 'wait:100')).toHaveLength(20);
    expect(t.calls.at(-1)).toBe('meta:true');
  });

  it('turning off after a weapon: meta off, wait 700, draw', async () => {
    const t = setup({ weapon: sword, holsterAfter: 0 });
    const v = createVView(t.deps);
    await v.set(true);
    t.calls.length = 0;
    await v.set(false);
    expect(t.calls).toEqual(['meta:false', 'wait:700', 'draw:sword']);
    expect(t.deps.draw).toHaveBeenCalledWith('sword');
    expect(v.isOn()).toBe(false);
  });

  it('no draw when the weapon is no longer equipped', async () => {
    const t = setup({ weapon: sword, holsterAfter: 0, equipped: false });
    const v = createVView(t.deps);
    await v.set(true);
    await v.set(false);
    expect(t.deps.draw).not.toHaveBeenCalled();
    expect(t.calls).toContain('meta:false');
  });

  it('close during holster wait: never meta on, meta off, weapon redrawn', async () => {
    const t = setup({ weapon: sword });
    t.hold();
    const v = createVView(t.deps);
    const on = v.set(true);
    const off = v.set(false);
    for (let i = 0; i < 5; i++) {
      t.release();
      await Promise.resolve();
    }
    await Promise.all([on, off]);
    expect(t.calls).not.toContain('meta:true');
    expect(t.calls).toContain('meta:false');
    expect(t.deps.draw).toHaveBeenCalledWith('sword');
    expect(v.isOn()).toBe(false);
  });

  it('set(false) while off does nothing', async () => {
    const t = setup();
    const v = createVView(t.deps);
    await v.set(false);
    expect(t.calls).toEqual([]);
  });

  it('refuses when third person is not allowed', async () => {
    const t = setup({ allowed: false });
    const v = createVView(t.deps);
    expect(v.allowed()).toBe(false);
    await v.set(true);
    expect(t.calls).toEqual([]);
    expect(v.isOn()).toBe(false);
  });

  it('locked third person: the view works in screen mode, is cut in game mode and comes back', async () => {
    const t = setup({ allowed: false, screen: true });
    const v = createVView(t.deps);
    expect(v.allowed()).toBe(true);
    await v.set(true);
    expect(v.isOn()).toBe(true);
    expect(t.calls).toEqual(['meta:true']);
    t.setScreen(false);
    await v.modeChanged('game');
    expect(v.isOn()).toBe(false);
    expect(v.allowed()).toBe(false);
    expect(t.calls).toEqual(['meta:true', 'meta:false']);
    t.setScreen(true);
    await v.modeChanged('screen');
    expect(v.isOn()).toBe(true);
    expect(t.calls).toEqual(['meta:true', 'meta:false', 'meta:true']);
  });

  it('locked third person: losing the permission in screen mode keeps the view, game mode then cuts it', async () => {
    const t = setup({ screen: true });
    const v = createVView(t.deps);
    await v.set(true);
    t.setAllowed(false);
    await v.permissionChanged(false);
    expect(v.isOn()).toBe(true);
    t.setScreen(false);
    await v.modeChanged('game');
    expect(v.isOn()).toBe(false);
    t.setScreen(true);
    await v.modeChanged('screen');
    expect(v.isOn()).toBe(true);
  });

  it('allowed third person: the mode changes nothing', async () => {
    const t = setup({ screen: true });
    const v = createVView(t.deps);
    await v.set(true);
    t.setScreen(false);
    await v.modeChanged('game');
    t.setScreen(true);
    await v.modeChanged('screen');
    expect(v.isOn()).toBe(true);
    expect(t.calls).toEqual(['meta:true']);
  });

  it('a view the player turned off does not come back with the screen mode', async () => {
    const t = setup({ allowed: false, screen: true });
    const v = createVView(t.deps);
    await v.set(true);
    t.setScreen(false);
    await v.modeChanged('game');
    await v.set(false);
    t.setScreen(true);
    await v.modeChanged('screen');
    expect(v.isOn()).toBe(false);
  });

  it('refuses when the ITP shim is not ready', async () => {
    const t = setup({ itp: false });
    const v = createVView(t.deps);
    expect(v.allowed()).toBe(false);
    await v.set(true);
    expect(t.calls).toEqual([]);
  });

  it('permission removed while active turns the view off', async () => {
    const t = setup();
    const v = createVView(t.deps);
    await v.set(true);
    v.permissionChanged(false);
    await Promise.resolve();
    expect(t.calls).toEqual(['meta:true', 'meta:false']);
    expect(v.isOn()).toBe(false);
  });

  it('permission granted does nothing', async () => {
    const t = setup();
    const v = createVView(t.deps);
    v.permissionChanged(true);
    await Promise.resolve();
    expect(t.calls).toEqual([]);
  });

  it('a throwing holster leaves the view off, and a later set(true) tries again', async () => {
    const t = setup({ weapon: sword, holsterAfter: 0 });
    t.deps.holster.mockImplementationOnce(() => { throw new Error('engine'); });
    const v = createVView(t.deps);
    await expect(v.set(true)).rejects.toThrow('engine');
    expect(v.isOn()).toBe(false);
    expect(t.calls).toContain('meta:false');
    await v.set(true);
    expect(t.deps.holster).toHaveBeenCalledTimes(2);
    expect(v.isOn()).toBe(true);
  });

  it('a throwing setMeta resets the state and draws the holstered weapon again', async () => {
    const t = setup({ weapon: sword, holsterAfter: 0 });
    t.deps.setMeta.mockImplementationOnce(() => { throw new Error('meta'); });
    const v = createVView(t.deps);
    await expect(v.set(true)).rejects.toThrow('meta');
    expect(v.isOn()).toBe(false);
    expect(t.calls).toContain('draw:sword');
    await v.set(true);
    expect(v.isOn()).toBe(true);
  });
});
