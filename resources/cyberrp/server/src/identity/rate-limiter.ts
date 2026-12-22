type Entry = { count: number; windowStart: number; blockedUntil: number };

/** Fixed-window failure counter: `max` failures lock the key for `windowMs`. */
export class RateLimiter {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly max = 5,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  isBlocked(key: string): boolean {
    const e = this.entries.get(key);
    if (!e) return false;
    const t = this.now();
    if (e.blockedUntil > t) return true;
    if (e.blockedUntil > 0 || t - e.windowStart >= this.windowMs) {
      this.entries.delete(key); // lock or window elapsed: forget
    }
    return false;
  }

  fail(key: string): void {
    const t = this.now();
    let e = this.entries.get(key);
    if (!e || e.blockedUntil > 0 || t - e.windowStart >= this.windowMs) {
      if (e && e.blockedUntil > t) return; // already locked: do not extend
      e = { count: 0, windowStart: t, blockedUntil: 0 };
      this.entries.set(key, e);
    }
    e.count += 1;
    if (e.count >= this.max) e.blockedUntil = t + this.windowMs;
  }

  /** Undo one reserved failure (e.g. the attempt succeeded) without wiping others. */
  release(key: string): void {
    const e = this.entries.get(key);
    if (!e) return;
    e.count -= 1;
    if (e.count <= 0) {
      this.entries.delete(key);
    } else if (e.count < this.max) {
      e.blockedUntil = 0;
    }
  }

  reset(key: string): void {
    this.entries.delete(key);
  }
}
