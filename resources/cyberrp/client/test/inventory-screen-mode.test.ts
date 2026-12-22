import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScreenMode, installCrouchBlock } from '../src/inventory/screen-mode';

function setup() {
  let t = 1000;
  const setInput = vi.fn();
  const close = vi.fn();
  const sm = createScreenMode({ now: () => t, setInput, close });
  return { sm, setInput, close, advance: (ms: number) => { t += ms; } };
}

describe('screen mode pause swallow', () => {
  it('swallows the pause menu for 300 ms after an Escape taken in game mode only', () => {
    const { sm, advance } = setup();
    sm.key('escape');
    expect(sm.swallowsPause()).toBe(false);
    sm.ctrl('page');
    advance(250);
    sm.key('i');
    expect(sm.swallowsPause()).toBe(false);
    advance(10);
    sm.key('escape');
    expect(sm.swallowsPause()).toBe(true);
    advance(299);
    expect(sm.swallowsPause()).toBe(true);
    advance(2);
    expect(sm.swallowsPause()).toBe(false);
  });
});

describe('screen mode', () => {
  it('toggles to the game on a page CTRL', () => {
    const { sm, setInput } = setup();
    sm.ctrl('page');
    expect(setInput).toHaveBeenCalledWith('game');
    expect(sm.mode()).toBe('game');
    expect(sm.blocksCrouch()).toBe(true);
  });
  it('counts the page and game signals of one press once', () => {
    const { sm, setInput, advance } = setup();
    sm.ctrl('page');
    advance(50);
    sm.ctrl('game');
    expect(setInput).toHaveBeenCalledTimes(1);
    expect(sm.mode()).toBe('game');
    advance(200);
    sm.ctrl('game');
    expect(setInput).toHaveBeenLastCalledWith('screen');
    expect(sm.mode()).toBe('screen');
  });
  it('ignores a game CTRL while the screen has control', () => {
    const { sm, setInput } = setup();
    sm.ctrl('game');
    expect(setInput).not.toHaveBeenCalled();
    expect(sm.mode()).toBe('screen');
  });
  it('closes on escape, i or tab in game mode and swallows the key', () => {
    for (const k of ['escape', 'i', 'tab'] as const) {
      const { sm, close, advance } = setup();
      sm.ctrl('page');
      advance(300);
      expect(sm.key(k)).toBe(true);
      expect(close).toHaveBeenCalledOnce();
    }
  });
  it('leaves the keys to the page in screen mode', () => {
    const { sm, close } = setup();
    expect(sm.key('escape')).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
  it('refuses to reopen for 500 ms after a close from the game', () => {
    const { sm, advance } = setup();
    expect(sm.canOpen()).toBe(true);
    sm.ctrl('page');
    advance(300);
    sm.key('escape');
    advance(400);
    expect(sm.canOpen()).toBe(false);
    advance(200);
    expect(sm.canOpen()).toBe(true);
  });
  it('is back on the screen after closed() and opened()', () => {
    const { sm } = setup();
    sm.ctrl('page');
    sm.closed();
    expect(sm.mode()).toBe('screen');
    sm.ctrl('page');
    sm.opened();
    expect(sm.mode()).toBe('screen');
  });
});

describe('crouch block', () => {
  afterEach(() => { delete (globalThis as { __cyberrpCrouchBlock?: unknown }).__cyberrpCrouchBlock; });

  function install(blocks: () => boolean) {
    let callback: ((self: unknown, ...args: unknown[]) => unknown) | undefined;
    const mp = { game: {
      override: (_c: string, _m: string, cb: typeof callback) => { callback = cb; },
      gameinputScriptListenerAction: { GetName: (a: { name: string }) => a.name },
      NameToString: (n: string) => n,
    } };
    installCrouchBlock(mp as never, blocks, () => {});
    return (name: string) => {
      const origin = vi.fn(() => 'origin');
      const result = callback?.({}, { name }, origin);
      return { result, origin };
    };
  }

  it('swallows a crouch action while blocking, passes it on otherwise', () => {
    let blocking = true;
    const run = install(() => blocking);
    const blocked = run('CrouchToggle');
    expect(blocked.result).toBe(true);
    expect(blocked.origin).not.toHaveBeenCalled();
    blocking = false;
    const passed = run('CrouchToggle');
    expect(passed.result).toBe('origin');
    expect(passed.origin).toHaveBeenCalledOnce();
  });
  it('always passes the other actions', () => {
    const run = install(() => true);
    const jump = run('Jump');
    expect(jump.result).toBe('origin');
    expect(jump.origin).toHaveBeenCalledOnce();
  });
});
