import { clone } from './clone';
import type { Report } from '../../../server/src/inventory/reports';
type WithoutStamp<T> = T extends unknown ? Omit<T, 'spawnId' | 'seq'> : never;
export type PendingReport = WithoutStamp<Report>;
export function createReportQueue<R = unknown>(send: (report: Report) => R | Promise<R>, { spawnId }: { spawnId: number }) {
  if (!Number.isSafeInteger(spawnId) || spawnId <= 0) throw new Error('Invalid inventory spawn id');
  let seq = 0;
  let closed = false;
  let tail = Promise.resolve();
  const ammunition = new Map<string, number>();
  /** Resolves with what `send` returned (the server's answer). */
  function push(report: PendingReport): Promise<Awaited<R>> {
    if (closed) throw new Error('Inventory report queue is closed');
    const stamped = { ...clone(report), spawnId, seq: ++seq } as Report;
    const pending = tail.then(() => send(stamped)) as Promise<Awaited<R>>;
    // Serialize all reports; one rejected request must not block later sequence numbers.
    tail = pending.then(() => undefined, error => { console.error('[inventory] report failed', error); });
    return pending;
  }
  function flush(): Promise<void> {
    const pending: Promise<unknown>[] = [];
    for (const [item, n] of ammunition) pending.push(push({ kind: 'ammoSpent', item, n }));
    ammunition.clear();
    return Promise.all(pending).then(() => tail);
  }
  const timer = setInterval(() => { void flush().catch(() => {}); }, 3000);
  return {
    push,
    ammo(item: string, n: number) {
      if (closed) throw new Error('Inventory report queue is closed');
      const total = (ammunition.get(item) ?? 0) + n;
      if (!Number.isSafeInteger(n) || n <= 0 || !Number.isSafeInteger(total) || total > 0xffffffff) throw new Error('Invalid ammunition quantity');
      ammunition.set(item, total);
    },
    /** Also call when putting a weapon away. */
    flush,
    async dispose() { clearInterval(timer); const pending = flush(); closed = true; await pending; },
  };
}
