import { describeError } from '@cyberrp/sdk/describe-error';
import { CyberRPUnavailable } from '@cyberrp/sdk/server';

export interface StartWhenCoreReadyDeps<Core> {
  /** `getCyberRP()`: synchronous, throws CyberRPUnavailable while the core is not started. */
  getCore: () => Core;
  /** Subscribes to `cyberrp:started`. */
  onStarted: (handler: () => void) => void;
  start: (core: Core) => Promise<void> | void;
  /** Receives the described error. */
  logError: (message: string) => void;
}

/** The runtime rebuilds Error objects, so instanceof is not reliable: also match the name. */
function isUnavailable(err: unknown): boolean {
  return (
    err instanceof CyberRPUnavailable ||
    (err as { name?: unknown } | null)?.name === 'CyberRPUnavailable'
  );
}

/**
 * Resources load before the core has finished starting: when the core is not
 * available yet, wait for `cyberrp:started`. `start` runs at most once.
 */
export function startWhenCoreReady<Core>(deps: StartWhenCoreReadyDeps<Core>): void {
  let started = false;
  const attempt = (): void => {
    if (started) return;
    let core: Core;
    try {
      core = deps.getCore();
    } catch (err) {
      if (isUnavailable(err)) return;
      started = true;
      deps.logError(describeError(err));
      return;
    }
    started = true;
    try {
      Promise.resolve(deps.start(core)).catch((err) => deps.logError(describeError(err)));
    } catch (err) {
      deps.logError(describeError(err));
    }
  };
  deps.onStarted(attempt);
  attempt();
}
