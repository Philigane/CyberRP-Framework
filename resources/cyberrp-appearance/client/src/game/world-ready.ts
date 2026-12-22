import { ELoadingScreenState } from '@cybermp/client-types/enums';
import { mp } from './mp';

/** How long the loading screen must stay `Hidden` (a spawn may show it again). */
export const WORLD_SETTLE_MS = 1000;
/** Past this, the wait gives up and the caller goes on. */
export const WORLD_READY_CAP_MS = 30_000;
/** How long the player object is waited for. */
export const PLAYER_WAIT_MS = 10_000;
const POLL_MS = 100;

export interface WorldReady {
  waitedMs: number;
  /** The loading screen state at the end of the wait. */
  state: string;
  /** Whether the player object existed at the end of the wait. */
  player: boolean;
  /** The wait hit its cap. */
  capped: boolean;
}

export interface WorldReadyPort {
  /** Resolves once the world is loaded and settled, or at the cap. Never rejects. */
  wait(): Promise<WorldReady>;
  /** The loading screen state now, for the logs. */
  state(): string;
}

export interface WorldReadyDeps {
  getPlayer(): unknown;
  /** The current loading screen state, undefined when it cannot be read. */
  loadingState(): ELoadingScreenState | undefined;
  /** Subscribes to the loading screen state changes; returns the unsubscribe. */
  onStateChange(fn: (state: ELoadingScreenState) => void): () => void;
}

const nameOf = (state: ELoadingScreenState | undefined): string =>
  state === undefined ? 'unknown' : (ELoadingScreenState[state] ?? String(state));

export function createWorldReady(deps: WorldReadyDeps): WorldReadyPort {
  const read = (): ELoadingScreenState | undefined => {
    try {
      return deps.loadingState();
    } catch {
      return undefined;
    }
  };
  const hasPlayer = (): boolean => {
    try {
      return Boolean(deps.getPlayer());
    } catch {
      return false;
    }
  };

  return {
    state: () => nameOf(read()),
    wait: () =>
      new Promise<WorldReady>((resolve) => {
        const started = Date.now();
        /** When the loading screen was last seen turning `Hidden` (undefined: not hidden). */
        let hiddenSince: number | undefined = read() === ELoadingScreenState.Hidden ? started : undefined;
        let unsubscribe: (() => void) | undefined;
        try {
          unsubscribe = deps.onStateChange((state) => {
            // Any change restarts the settle, even a show and hide between two polls.
            hiddenSince = state === ELoadingScreenState.Hidden ? Date.now() : undefined;
          });
        } catch {
          // Polling alone then.
        }
        const finish = (capped: boolean) => {
          clearInterval(timer);
          try {
            unsubscribe?.();
          } catch {
            // Nothing to do.
          }
          resolve({ waitedMs: Date.now() - started, state: nameOf(read()), player: hasPlayer(), capped });
        };
        const tick = () => {
          const now = Date.now();
          if (now - started >= WORLD_READY_CAP_MS) return finish(true);
          const player = hasPlayer();
          if (!player && now - started < PLAYER_WAIT_MS) {
            // The settle counts from when the player exists.
            hiddenSince = undefined;
            return;
          }
          if (read() !== ELoadingScreenState.Hidden) {
            hiddenSince = undefined;
            return;
          }
          hiddenSince ??= now;
          if (now - hiddenSince >= WORLD_SETTLE_MS) finish(false);
        };
        const timer = setInterval(tick, POLL_MS);
      }),
  };
}

const listeners: Array<(state: ELoadingScreenState) => void> = [];

// Registered while the script loads, like the other observers.
(globalThis as any).mp?.game?.onInit(() => {
  mp.game.observeAfter('LoadingScreenSystem', 'OnLoadingScreenStateChange', (_self: unknown, state: unknown) => {
    const next = +String(state) as ELoadingScreenState;
    for (const fn of [...listeners]) {
      try {
        fn(next);
      } catch {
        // A listener failure must never break the game.
      }
    }
  });
});

/** The world-ready port on the live game. */
export function createGameWorldReady(): WorldReadyPort {
  return createWorldReady({
    getPlayer: () => mp.game.GetPlayer(),
    loadingState: () => {
      const state = mp.game.ScriptGameInstance.GetLoadingScreenSystem()?.GetLoadingScreenState();
      return state === undefined || state === null ? undefined : (+String(state) as ELoadingScreenState);
    },
    onStateChange: (fn) => {
      listeners.push(fn);
      return () => {
        const index = listeners.indexOf(fn);
        if (index !== -1) listeners.splice(index, 1);
      };
    },
  });
}
