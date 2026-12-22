import type { MpClient } from '@cybermp/client-types';

export type ScreenMode = 'screen' | 'game';

export interface ScreenModeDeps {
  now(): number;
  setInput(mode: ScreenMode): void;
  close(): void;
}

/** Two CTRL signals (page and game) closer than this are the same key press. */
const CTRL_DEBOUNCE_MS = 200;
/** After a close from the game side the same key press must not reopen the screen. */
const REOPEN_DELAY_MS = 500;
/** The game raises its pause menu action for the same Escape press the screen just took. */
const PAUSE_SWALLOW_MS = 300;

/** The game-side keys that close a screen in game mode: the inventory's (escape, i, tab), the holo map's (escape, m). */
export type ScreenModeKey = 'escape' | 'i' | 'tab' | 'm';

/**
 * Who has control while the inventory (or the holo map) is open: the screen (mouse on the page) or the
 * game (CTRL held down by a toggle). The page and the game both report the CTRL key,
 * whichever sees it first wins and the other is ignored.
 */
export function createScreenMode(deps: ScreenModeDeps) {
  let mode: ScreenMode = 'screen';
  let toggledAt = -Infinity;
  let closedByGameAt = -Infinity;
  let escapeAt = -Infinity;

  return {
    mode: (): ScreenMode => mode,
    ctrl(source: 'page' | 'game'): void {
      // the page only sees CTRL while it has the focus, the game only while it has the input
      if (source === 'page' ? mode !== 'screen' : mode !== 'game') return;
      const now = deps.now();
      if (now - toggledAt < CTRL_DEBOUNCE_MS) return;
      toggledAt = now;
      mode = mode === 'screen' ? 'game' : 'screen';
      deps.setInput(mode);
    },
    /** Game-side key; true when swallowed. In screen mode the page handles its own keys. */
    key(key: ScreenModeKey): boolean {
      if (mode !== 'game') return false;
      closedByGameAt = deps.now();
      if (key === 'escape') escapeAt = closedByGameAt;
      deps.close();
      return true;
    },
    opened(): void { mode = 'screen'; },
    closed(): void { mode = 'screen'; },
    /** True just after an Escape the screen took: the game's pause menu must not open for it. */
    swallowsPause: (): boolean => deps.now() - escapeAt < PAUSE_SWALLOW_MS,
    canOpen: (): boolean => deps.now() - closedByGameAt >= REOPEN_DELAY_MS,
    blocksCrouch: (): boolean => mode === 'game',
  };
}

type CrouchSession = typeof globalThis & { __cyberrpCrouchBlock?: { blocks: () => boolean } };
const session = globalThis as CrouchSession;

/** Swallows the crouch actions while `blocks()` holds, so CTRL does not crouch V. */
export function installCrouchBlock(mp: MpClient, blocks: () => boolean, log: (message: string, error?: unknown) => void) {
  // Overrides have no uninstall API: install once per JS realm, swap the predicate instead.
  if (session.__cyberrpCrouchBlock) { session.__cyberrpCrouchBlock.blocks = blocks; return; }
  const state = { blocks };
  session.__cyberrpCrouchBlock = state;
  const game = mp.game;
  try {
    // Generated override generics only expose instance methods: keep the loose type at this boundary.
    (game.override as (name: string, method: string, callback: (self: any, ...args: any[]) => any) => void)
      .call(game, 'PlayerPuppet', 'OnAction', (_self: any, ...args: any[]) => {
        const origin = args.pop() as (...originalArgs: unknown[]) => unknown;
        try {
          if (state.blocks()) {
            const name = game.NameToString(game.gameinputScriptListenerAction.GetName(args[0]));
            if (/crouch/i.test(name)) return true;
          }
        } catch (e) { log('CyberRP: [inventory] crouch block failed', e); }
        return origin(...args);
      });
  } catch (e) { log('CyberRP: [inventory] crouch block not installed', e); }
}
