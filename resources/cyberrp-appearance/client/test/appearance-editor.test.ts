import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (self: any) => void;

/** A fake `mp.game` that records the observers, to fire the game events by hand. */
function fakeGame() {
  const handlers = new Map<string, Handler[]>();
  const on = (cls: string, fn: string, handler: Handler) => {
    const key = `${cls}.${fn}`;
    handlers.set(key, [...(handlers.get(key) ?? []), handler]);
  };
  return {
    game: {
      observeAfter: on,
      observeRaw: on,
    },
    fire(key: string, self: any = {}) {
      for (const handler of handlers.get(key) ?? []) handler(self);
    },
  };
}

function pauseMenu() {
  return { SwitchToScenario: vi.fn(), GotoIdleState: vi.fn(), CloseMenu: vi.fn() };
}

async function setup() {
  const fake = fakeGame();
  (globalThis as any).mp = { game: fake.game };
  vi.resetModules();
  const { AppearanceEditor, PAUSE_ASK_VALID_MS, CONFIRM_RETURN_MS } = await import('../src/game/appearance-editor');
  const editor = new AppearanceEditor();
  editor.install();
  const inGameMenu = { SpawnMenuInstanceEvent: vi.fn() };
  fake.fire('gameuiInGameMenuGameController.RegisterGlobalBlackboards', inGameMenu);
  return { editor, fire: fake.fire, inGameMenu, PAUSE_ASK_VALID_MS, CONFIRM_RETURN_MS: CONFIRM_RETURN_MS as number };
}

describe('AppearanceEditor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).mp;
  });

  it('after a leave, the player\'s next pause menu (ESC) is not sent to idle', async () => {
    const t = await setup();
    const opened = t.editor.open().catch(() => 'given up');
    expect(t.inGameMenu.SpawnMenuInstanceEvent).toHaveBeenCalledWith('OnOpenPauseMenu');
    t.editor.leave();
    await expect(opened).resolves.toBe('given up');
    vi.advanceTimersByTime(t.PAUSE_ASK_VALID_MS + 1000);
    const esc = pauseMenu();
    t.fire('MenuScenario_PauseMenu.OnEnterScenario', esc);
    expect(esc.GotoIdleState).not.toHaveBeenCalled();
    expect(esc.SwitchToScenario).not.toHaveBeenCalled();
  });

  it('a pause menu it asked just before a leave is still sent to idle', async () => {
    const t = await setup();
    const opened = t.editor.open().catch(() => 'given up');
    t.editor.leave();
    await opened;
    const late = pauseMenu();
    t.fire('MenuScenario_PauseMenu.OnEnterScenario', late);
    expect(late.GotoIdleState).toHaveBeenCalled();
  });

  it('after the open timeout, the player\'s next pause menu is not sent to idle', async () => {
    const t = await setup();
    const opened = t.editor.open().catch((e: Error) => e.message);
    vi.advanceTimersByTime(20_000);
    await expect(opened).resolves.toMatch(/Timed out/);
    const esc = pauseMenu();
    t.fire('MenuScenario_PauseMenu.OnEnterScenario', esc);
    expect(esc.GotoIdleState).not.toHaveBeenCalled();
  });

  it('whenClosed runs now when closed, else once at the mirror leave', async () => {
    const t = await setup();
    const now = vi.fn();
    t.editor.whenClosed(now);
    expect(now).toHaveBeenCalledTimes(1);

    t.fire('MenuScenario_CharacterCustomizationMirror.OnEnterScenario', pauseMenu());
    const later = vi.fn();
    t.editor.whenClosed(later);
    expect(later).not.toHaveBeenCalled();
    t.fire('MenuScenario_CharacterCustomizationMirror.OnLeaveScenario');
    expect(later).toHaveBeenCalledTimes(1);
    t.fire('MenuScenario_CharacterCustomizationMirror.OnEnterScenario', pauseMenu());
    t.fire('MenuScenario_CharacterCustomizationMirror.OnLeaveScenario');
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('closeMenu calls CloseMenu on the stored mirror, and says when there is none', async () => {
    const t = await setup();
    expect(t.editor.closeMenu()).toBe('no mirror');
    const mirror = pauseMenu();
    t.fire('MenuScenario_CharacterCustomizationMirror.OnEnterScenario', mirror);
    expect(t.editor.closeMenu()).toBe('mirror CloseMenu sent');
    expect(mirror.CloseMenu).toHaveBeenCalledTimes(1);
    mirror.CloseMenu.mockImplementation(() => {
      throw new Error('gone');
    });
    expect(t.editor.closeMenu()).toBe('mirror CloseMenu failed');
  });

  it('after our confirm, the pause menu the mirror goes back to is sent to idle', async () => {
    const t = await setup();
    t.fire('MenuScenario_CharacterCustomizationMirror.OnEnterScenario', pauseMenu());
    t.fire('characterCreationBodyMorphMenu.OnInitialize', { ConfirmCustomizedCharacter: vi.fn() });
    expect(t.editor.confirm()).toBe(true);
    t.fire('MenuScenario_CharacterCustomizationMirror.OnLeaveScenario');
    const back = pauseMenu();
    t.fire('MenuScenario_PauseMenu.OnEnterScenario', back);
    expect(back.GotoIdleState).toHaveBeenCalledTimes(1);
  });

  it('after our confirm, a pause menu already up when the mirror leaves is sent to idle', async () => {
    const t = await setup();
    t.fire('MenuScenario_CharacterCustomizationMirror.OnEnterScenario', pauseMenu());
    t.fire('characterCreationBodyMorphMenu.OnInitialize', { ConfirmCustomizedCharacter: vi.fn() });
    t.editor.confirm();
    const back = pauseMenu();
    t.fire('MenuScenario_PauseMenu.OnEnterScenario', back);
    expect(back.GotoIdleState).not.toHaveBeenCalled(); // the mirror is still there
    t.fire('MenuScenario_CharacterCustomizationMirror.OnLeaveScenario');
    expect(back.GotoIdleState).toHaveBeenCalledTimes(1);
  });

  it("the player's pause menu (ESC) long after our confirm is left alone", async () => {
    const t = await setup();
    t.fire('MenuScenario_CharacterCustomizationMirror.OnEnterScenario', pauseMenu());
    t.fire('characterCreationBodyMorphMenu.OnInitialize', { ConfirmCustomizedCharacter: vi.fn() });
    t.editor.confirm();
    t.fire('MenuScenario_CharacterCustomizationMirror.OnLeaveScenario');
    vi.advanceTimersByTime(t.CONFIRM_RETURN_MS + 1000);
    const esc = pauseMenu();
    t.fire('MenuScenario_PauseMenu.OnEnterScenario', esc);
    expect(esc.GotoIdleState).not.toHaveBeenCalled();
  });

  it('without our confirm, the pause menu after the mirror is left alone', async () => {
    const t = await setup();
    t.fire('MenuScenario_CharacterCustomizationMirror.OnEnterScenario', pauseMenu());
    t.fire('MenuScenario_CharacterCustomizationMirror.OnLeaveScenario');
    const back = pauseMenu();
    t.fire('MenuScenario_PauseMenu.OnEnterScenario', back);
    expect(back.GotoIdleState).not.toHaveBeenCalled();
  });
});
