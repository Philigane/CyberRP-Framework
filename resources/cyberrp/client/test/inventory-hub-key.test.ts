import { describe, expect, it, vi } from 'vitest';
import { hubDecision, installHubKey } from '../src/inventory/hub-key';

describe('hub key decision', () => {
  it('passes every action through outside an RP session', () => {
    expect(hubDecision('OpenInventoryMenu', 0, false)).toBe('pass');
    expect(hubDecision('OpenMapMenu', 0, false)).toBe('pass');
  });
  it('opens the RP inventory on the press of the inventory action and blocks its release', () => {
    expect(hubDecision('OpenInventoryMenu', 0, true)).toBe('open');
    expect(hubDecision('OpenInventoryMenu', 1, true)).toBe('block');
  });
  it('opens the holo map on the press of the map action and blocks its release', () => {
    expect(hubDecision('OpenMapMenu', 0, true)).toBe('map');
    expect(hubDecision('OpenMapMenu', 1, true)).toBe('block');
  });
  it('blocks the other hub menus but keeps the pause menu and non-menu actions', () => {
    expect(hubDecision('OpenJournalMenu', 1, true)).toBe('block');
    expect(hubDecision('OpenPauseMenu', 0, true)).toBe('pass');
    expect(hubDecision('Jump', 0, true)).toBe('pass');
  });
});

describe('pause menu after the screen took Escape', () => {
  it('blocks the pause menu action only while the swallow window holds', () => {
    expect(hubDecision('OpenPauseMenu', 0, true, true)).toBe('block');
    expect(hubDecision('OpenPauseMenu', 1, true, true)).toBe('block');
    expect(hubDecision('OpenPauseMenu', 0, true, false)).toBe('pass');
    expect(hubDecision('OpenPauseMenu', 0, false, true)).toBe('pass');
  });
  it('the override swallows the pause menu action inside the window', () => {
    let callback: ((self: unknown, ...args: unknown[]) => unknown) | undefined;
    const mp = { game: {
      override: (_c: string, _m: string, cb: typeof callback) => { callback = cb; },
      gameinputScriptListenerAction: { GetName: () => 'n', GetType: () => 0 },
      NameToString: () => 'OpenPauseMenu',
    } };
    delete (globalThis as { __cyberrpHubKey?: unknown }).__cyberrpHubKey;
    let swallow = true;
    const origin = vi.fn(() => false);
    installHubKey(mp as never, { active: () => true, swallowsPause: () => swallow, canOpen: () => true, open: vi.fn(), canOpenMap: () => true, openMap: vi.fn() }, () => {});
    expect(callback?.({}, {}, origin)).toBe(true);
    expect(origin).not.toHaveBeenCalled();
    swallow = false;
    callback?.({}, {}, origin);
    expect(origin).toHaveBeenCalledOnce();
  });
});

describe('hub key override', () => {
  it('opens the holo map after the game callback returns, only while its guard allows', () => {
    vi.useFakeTimers();
    let callback: ((self: unknown, ...args: unknown[]) => unknown) | undefined;
    const mp = { game: {
      override: (_c: string, _m: string, cb: typeof callback) => { callback = cb; },
      gameinputScriptListenerAction: { GetName: () => 'n', GetType: () => 0 },
      NameToString: () => 'OpenMapMenu',
    } };
    delete (globalThis as { __cyberrpHubKey?: unknown }).__cyberrpHubKey;
    const open = vi.fn();
    const openMap = vi.fn();
    let allowed = false;
    installHubKey(mp as never, { active: () => true, canOpen: () => true, open, canOpenMap: () => allowed, openMap }, () => {});
    expect(callback?.({}, {}, () => false)).toBe(true);
    vi.runAllTimers();
    expect(openMap).not.toHaveBeenCalled();
    allowed = true;
    expect(callback?.({}, {}, () => false)).toBe(true);
    expect(openMap).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(openMap).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('opens the screen after the game callback returns, so the page can take the mouse', () => {
    vi.useFakeTimers();
    let callback: ((self: unknown, ...args: unknown[]) => unknown) | undefined;
    const mp = { game: {
      override: (_c: string, _m: string, cb: typeof callback) => { callback = cb; },
      gameinputScriptListenerAction: { GetName: () => 'n', GetType: () => 0 },
      NameToString: () => 'OpenInventoryMenu',
    } };
    delete (globalThis as { __cyberrpHubKey?: unknown }).__cyberrpHubKey;
    const open = vi.fn();
    installHubKey(mp as never, { active: () => true, canOpen: () => true, open, canOpenMap: () => true, openMap: vi.fn() }, () => {});
    expect(callback?.({}, {}, () => false)).toBe(true);
    expect(open).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(open).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('does not open the screen while the guard refuses, and still blocks the game hub', () => {
    vi.useFakeTimers();
    let callback: ((self: unknown, ...args: unknown[]) => unknown) | undefined;
    const mp = { game: {
      override: (_c: string, _m: string, cb: typeof callback) => { callback = cb; },
      gameinputScriptListenerAction: { GetName: () => 'n', GetType: () => 0 },
      NameToString: () => 'OpenInventoryMenu',
    } };
    delete (globalThis as { __cyberrpHubKey?: unknown }).__cyberrpHubKey;
    const open = vi.fn();
    installHubKey(mp as never, { active: () => true, canOpen: () => false, open, canOpenMap: () => true, openMap: vi.fn() }, () => {});
    expect(callback?.({}, {}, () => false)).toBe(true);
    vi.runAllTimers();
    expect(open).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
