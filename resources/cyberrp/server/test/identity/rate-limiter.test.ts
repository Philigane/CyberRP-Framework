import { describe, expect, it } from 'vitest';
import { RateLimiter } from '../../src/identity/rate-limiter';

describe('RateLimiter', () => {
  it('blocks at the 5th failure for 60 s, then lets through', () => {
    let t = 1_000;
    const l = new RateLimiter(5, 60_000, () => t);
    for (let i = 0; i < 4; i++) l.fail('k');
    expect(l.isBlocked('k')).toBe(false);
    l.fail('k');
    expect(l.isBlocked('k')).toBe(true);
    t += 59_999;
    expect(l.isBlocked('k')).toBe(true);
    t += 1;
    expect(l.isBlocked('k')).toBe(false);
    // counter restarted: one failure does not block again
    l.fail('k');
    expect(l.isBlocked('k')).toBe(false);
  });

  it('reset clears the counter and keys are independent', () => {
    const l = new RateLimiter(2, 60_000, () => 0);
    l.fail('a');
    l.reset('a');
    l.fail('a');
    expect(l.isBlocked('a')).toBe(false);
    l.fail('a');
    expect(l.isBlocked('a')).toBe(true);
    expect(l.isBlocked('b')).toBe(false);
  });

  it('forgets failures older than the window', () => {
    let t = 0;
    const l = new RateLimiter(2, 60_000, () => t);
    l.fail('a');
    t += 60_000;
    l.fail('a');
    expect(l.isBlocked('a')).toBe(false);
  });

  it('release undoes one failure and lifts a lock it caused', () => {
    const l = new RateLimiter(2, 60_000, () => 0);
    l.fail('a');
    l.fail('a');
    expect(l.isBlocked('a')).toBe(true);
    l.release('a');
    expect(l.isBlocked('a')).toBe(false);
    l.release('missing');
  });
});
