/**
 * Bounded retry for client → server RPCs.
 *
 * The game can freeze for 10–30 s while the world loads after the
 * connection. Every RPC started just before the freeze then hits its timeout
 * at once; in the game the timeout's reason is lost, so it surfaces as
 * `RpcError [UNKNOWN] Request aborted`. Those requests are worth sending again
 * once the game runs; an answer the server meant (forbidden, bad input…) is
 * not.
 */

/** Waits before the 2nd, 3rd and 4th tries: 18 s in all, past a ~11 s freeze. */
export const DEFAULT_RETRY_DELAYS: readonly number[] = [2_000, 5_000, 11_000];

const TRANSIENT_CODES = new Set(['TIMEOUT', 'TOO_MANY_PENDING_REQUESTS']);

/** True for a request that never got its answer: aborted, timed out, queue full. */
export function isTransientRpcError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (typeof code === 'string' && TRANSIENT_CODES.has(code)) return true;
  return typeof message === 'string' && message === 'Request aborted';
}

export interface RetryOptions {
  /** Wait before each new try, in ms; its length is the number of retries. */
  delays?: readonly number[];
  /** Which failures to try again; defaults to {@link isTransientRpcError}. */
  retryable?: (error: unknown) => boolean;
  /** True once the answer no longer matters (character changed, newer request…). */
  stale?: () => boolean;
  /** Told before each wait: retry number (from 1), the wait, the failure. */
  onRetry?: (retry: number, delay: number, error: unknown) => void;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `call`, and runs it again after each delay while it fails with a
 * retryable error and the request is not stale. Rejects with the last error.
 */
export async function callWithRetry<T>(
  call: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const delays = options.delays ?? DEFAULT_RETRY_DELAYS;
  const retryable = options.retryable ?? isTransientRpcError;
  for (let retry = 0; ; retry++) {
    try {
      return await call();
    } catch (error) {
      if (retry >= delays.length || !retryable(error) || options.stale?.())
        throw error;
      const delay = delays[retry];
      options.onRetry?.(retry + 1, delay, error);
      await wait(delay);
      if (options.stale?.()) throw error;
    }
  }
}
