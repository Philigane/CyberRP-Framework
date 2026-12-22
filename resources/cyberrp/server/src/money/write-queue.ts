import type { Db } from '../db/db';
import type { Stmt } from './repo';

const DELAYS = [100, 500, 2000];
const STEADY_DELAY = 30_000;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/**
 * A database refusal that no retry can fix: integrity constraint (SQLSTATE 23,
 * foreign key, duplicate) or data error (SQLSTATE 22, too long, out of range).
 * Connection errors (fatal, no SQLSTATE or another class) are not.
 */
export function isPermanentDbError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { sqlState, fatal } = error as { sqlState?: unknown; fatal?: unknown };
  return fatal !== true && typeof sqlState === 'string' && /^2[23]/.test(sqlState);
}

/**
 * One global ordered queue: each enqueued batch is one transaction. A failing
 * batch is retried until it commits (100, 500, 2000 ms, then every 30 s) and
 * later batches wait behind it. Writes are relative deltas, so a late retry
 * is still correct. A batch refused for good by the database (see
 * `isPermanentDbError`) is dropped instead: reported through `onDrop`, then
 * its own `undo` puts memory back in line with the database. Once `stop` is
 * called a failing batch is given up (the pool is closing) and reported
 * through `onAbandon`.
 */
export function createMoneyWriteQueue({ db, onFailure, onAbandon, onDrop, wait = sleep }: {
  db: Db;
  /** Called on every failed attempt (1-based), before waiting for the next one. */
  onFailure(statements: Stmt[], error: unknown, attempt: number): void;
  /** A batch given up during the stop: it is not in the database. */
  onAbandon(statements: Stmt[], error: unknown): void;
  /** A batch refused for good: it is not in the database and never will be. */
  onDrop(statements: Stmt[], error: unknown): void;
  wait?: (ms: number) => Promise<void>;
}) {
  let tail: Promise<void> = Promise.resolve();
  let stopping = false;
  // Cuts the current backoff short when the stop begins.
  let wake: (() => void) | undefined;

  async function run(statements: Stmt[], undo?: () => void): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await db.transaction(async tx => {
          for (const stmt of statements) await tx.execute(stmt.sql, stmt.params);
        });
        return;
      } catch (error) {
        if (isPermanentDbError(error)) {
          try { onDrop(statements, error); } catch { /* Keep going. */ }
          try { undo?.(); } catch { /* Keep going. */ }
          return;
        }
        if (stopping) {
          try { onAbandon(statements, error); } catch { /* Keep stopping. */ }
          return;
        }
        try { onFailure(statements, error, attempt); } catch { /* Keep retrying. */ }
        await new Promise<void>(resolve => {
          wake = resolve;
          void wait(DELAYS[attempt - 1] ?? STEADY_DELAY).then(resolve);
        });
        wake = undefined;
      }
    }
  }

  async function drain(): Promise<void> {
    let seen: Promise<void> | undefined;
    while (seen !== tail) { seen = tail; await seen; }
  }

  return {
    /** `undo` runs if the database refuses the batch for good, to undo its memory changes. */
    enqueue(statements: readonly Stmt[], undo?: () => void): void {
      if (!statements.length) return;
      const batch = structuredClone([...statements]);
      tail = tail.then(() => run(batch, undo));
    },
    /** Resolves once everything queued so far, and appended meanwhile, is committed. */
    drain,
    /**
     * Before the pool closes: retries once more without waiting, gives up on
     * failures, and resolves when the queue is empty or after `timeoutMs`.
     */
    async stop(timeoutMs: number): Promise<void> {
      stopping = true;
      wake?.();
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([drain(), new Promise<void>(resolve => { timer = setTimeout(resolve, timeoutMs); })]);
      clearTimeout(timer);
    },
  };
}
