import type { Db } from '@cyberrp/sdk/types';
import { purgeDrafts } from '../repos/drafts.repo';

type SetIntervalFn = (fn: () => void, ms: number) => unknown;

/** What the autosave needs from the creation flow. */
export interface DraftWriter {
  activePlayers(): number[];
  /** writes the draft only if its content changed; never throws */
  writeDraft(mpPlayerId: number): Promise<void>;
}

/** Every N seconds, writes the drafts whose content changed since the last write. */
export class DraftAutosave {
  private timer: unknown;

  constructor(
    private readonly flow: DraftWriter,
    private readonly intervalSeconds: number,
    private readonly setIntervalFn: SetIntervalFn = setInterval,
    private readonly clearIntervalFn: (t: unknown) => void = (t) =>
      clearInterval(t as ReturnType<typeof setInterval>),
  ) {}

  start(): void {
    if (this.timer !== undefined) return;
    this.timer = this.setIntervalFn(
      () => void this.tick(),
      this.intervalSeconds * 1000,
    );
  }

  stop(): void {
    if (this.timer === undefined) return;
    this.clearIntervalFn(this.timer);
    this.timer = undefined;
  }

  async tick(): Promise<void> {
    await Promise.all(
      this.flow.activePlayers().map((id) => this.flow.writeDraft(id)),
    );
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Purges expired drafts now, then every 24 h. Returns a stop function. */
export function startDraftPurge(
  db: Db,
  ttlDays: number,
  opts: {
    setIntervalFn?: SetIntervalFn;
    clearIntervalFn?: (t: unknown) => void;
    purge?: typeof purgeDrafts;
    log?: (message: string, error?: unknown) => void;
  } = {},
): () => void {
  const setIntervalFn = opts.setIntervalFn ?? setInterval;
  const clearIntervalFn =
    opts.clearIntervalFn ??
    ((t) => clearInterval(t as ReturnType<typeof setInterval>));
  const purge = opts.purge ?? purgeDrafts;
  const log = opts.log ?? ((m, e) => console.error(m, e));
  const run = () =>
    void purge(db, ttlDays).catch((err) =>
      log('CyberRP: draft purge failed', err),
    );
  run();
  const timer = setIntervalFn(run, DAY_MS);
  return () => clearIntervalFn(timer);
}
