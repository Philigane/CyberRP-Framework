import { describe, expect, it } from 'vitest';
import { createGps, GPS_POLL_MS, GPS_TIMEOUT_MS, GPS_TRACK_GRACE_MS, type GpsDestination, type MappinPort } from '../src/holo-map/gps';

type Pos = { x: number; y: number; z: number };

function setup() {
  let t = 0;
  let next = 100;
  const timers: { ms: number; fn: () => void; last: number; live: boolean }[] = [];
  const calls: string[] = [];
  const existing = new Set<number>();
  const positions = new Map<number, Pos>();
  let tracked: number | undefined;
  let lag = false;
  const port: MappinPort = {
    register(at) { const id = next++; positions.set(id, at); calls.push(`register ${id}`); return id; },
    exists: (id) => existing.has(id),
    track(id) { if (!lag) tracked = id; calls.push(`track ${id}`); },
    untrack() { tracked = undefined; calls.push('untrack'); },
    unregister(id) { calls.push(`unregister ${id}`); },
    trackedId: () => tracked,
    position: (id) => positions.get(id),
  };
  const clock = {
    now: () => t,
    every(ms: number, fn: () => void) {
      const timer = { ms, fn, last: t, live: true };
      timers.push(timer);
      return () => { timer.live = false; };
    },
  };
  const changes: (GpsDestination | null)[] = [];
  const gps = createGps(port, clock, (d) => changes.push(d));
  const advance = (ms: number) => {
    for (let i = 0; i < ms; i += 1) {
      t += 1;
      for (const timer of timers) if (timer.live && t - timer.last >= timer.ms) { timer.last = t; timer.fn(); }
    }
  };
  return { gps, advance, setLag: (v: boolean) => { lag = v; }, calls, existing, changes, positions, setTracked: (id?: number) => { tracked = id; } };
}

const at = { x: 1, y: 2, z: 3 };

describe('gps set', () => {
  it('registers, tracks on the first tick where the pin exists, never before', () => {
    const s = setup();
    s.gps.set(at);
    expect(s.calls).toEqual(['register 100']);
    s.advance(GPS_POLL_MS * 5);
    expect(s.calls).toEqual(['register 100']);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    expect(s.calls).toEqual(['register 100', 'track 100']);
    expect(s.changes.map((d) => d?.state)).toEqual(['pending', 'active']);
    expect(s.gps.current()).toEqual({ ...at, mine: true, state: 'active' });
    s.advance(GPS_POLL_MS * 5);
    expect(s.calls).toHaveLength(2);
  });

  it('untracks then unregisters the previous own pin before registering', () => {
    const s = setup();
    s.gps.set(at);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    s.calls.length = 0;
    s.gps.set({ x: 9, y: 9, z: 9 });
    expect(s.calls).toEqual(['untrack', 'unregister 100', 'register 101']);
  });

  it('replaces a pending pin: the first is unregistered, only the second is tracked', () => {
    const s = setup();
    s.gps.set(at);
    s.advance(GPS_POLL_MS * 2);
    s.gps.set({ x: 9, y: 9, z: 9 });
    expect(s.calls).toEqual(['register 100', 'unregister 100', 'register 101']);
    s.existing.add(100);
    s.existing.add(101);
    s.advance(GPS_POLL_MS);
    expect(s.calls.filter((c) => c.startsWith('track'))).toEqual(['track 101']);
  });

  it('gives up after the timeout', () => {
    const s = setup();
    s.gps.set(at);
    s.advance(GPS_TIMEOUT_MS + GPS_POLL_MS);
    expect(s.calls).toEqual(['register 100', 'unregister 100']);
    expect(s.changes.at(-1)).toBeNull();
    expect(s.gps.current()).toBeNull();
  });

  it('never unregisters a foreign tracked destination', () => {
    const s = setup();
    s.positions.set(7, { x: 5, y: 5, z: 5 });
    s.setTracked(7);
    expect(s.gps.current()).toEqual({ x: 5, y: 5, z: 5, mine: false, state: 'active' });
    s.gps.set(at);
    expect(s.calls).toEqual(['register 100']);
    expect(s.calls.some((c) => c === 'unregister 7')).toBe(false);
  });
});

describe('gps destinationId', () => {
  it('is the id of our pending then active pin', () => {
    const s = setup();
    expect(s.gps.destinationId()).toBeUndefined();
    s.gps.set(at);
    expect(s.gps.destinationId()).toBe(100);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    expect(s.gps.destinationId()).toBe(100);
  });

  it('is the foreign tracked id when we have no pin', () => {
    const s = setup();
    s.positions.set(7, { x: 5, y: 5, z: 5 });
    s.setTracked(7);
    expect(s.gps.destinationId()).toBe(7);
  });

  it('is undefined when the tracked pin has no position', () => {
    const s = setup();
    s.setTracked(7);
    expect(s.gps.destinationId()).toBeUndefined();
  });
});

describe('gps clearMine', () => {
  it('returns false and calls nothing when the destination is foreign', () => {
    const s = setup();
    s.positions.set(7, { x: 5, y: 5, z: 5 });
    s.setTracked(7);
    expect(s.gps.clearMine()).toBe(false);
    expect(s.calls).toEqual([]);
  });

  it('untracks and unregisters our active pin', () => {
    const s = setup();
    s.gps.set(at);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    s.calls.length = 0;
    expect(s.gps.clearMine()).toBe(true);
    expect(s.calls).toEqual(['untrack', 'unregister 100']);
    expect(s.changes.at(-1)).toBeNull();
  });
});

describe('gps refresh', () => {
  it('drops our pin when the tracked id is no longer ours and shows the foreign one', () => {
    const s = setup();
    s.gps.set(at);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    s.calls.length = 0;
    s.advance(GPS_TRACK_GRACE_MS);
    s.positions.set(7, { x: 5, y: 5, z: 5 });
    s.setTracked(7);
    s.gps.refresh();
    expect(s.calls).toEqual(['unregister 100']);
    expect(s.gps.current()).toEqual({ x: 5, y: 5, z: 5, mine: false, state: 'active' });
    expect(s.changes.at(-1)).toMatchObject({ mine: false });
  });

  it('reports null when our pin was reached (nothing tracked)', () => {
    const s = setup();
    s.gps.set(at);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    s.advance(GPS_TRACK_GRACE_MS);
    s.setTracked(undefined);
    s.gps.refresh();
    expect(s.gps.current()).toBeNull();
    expect(s.changes.at(-1)).toBeNull();
  });

  it('keeps our pin when the game has not reported the tracked id yet, then drops it after the grace', () => {
    const s = setup();
    s.setLag(true);
    s.gps.set(at);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    s.advance(100);
    s.gps.refresh();
    expect(s.gps.current()).toEqual({ ...at, mine: true, state: 'active' });
    expect(s.calls).not.toContain('unregister 100');
    s.advance(GPS_TRACK_GRACE_MS);
    s.gps.refresh();
    expect(s.calls).toContain('unregister 100');
    expect(s.gps.current()).toBeNull();
  });

  it('keeps our pin while it is still tracked', () => {
    const s = setup();
    s.gps.set(at);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    const n = s.changes.length;
    s.gps.refresh();
    expect(s.changes).toHaveLength(n);
    expect(s.gps.current()?.mine).toBe(true);
  });
});

describe('gps dispose', () => {
  it('unregisters a pending pin and stops polling', () => {
    const s = setup();
    s.gps.set(at);
    s.gps.dispose();
    s.existing.add(100);
    s.advance(GPS_POLL_MS * 3);
    expect(s.calls).toEqual(['register 100', 'unregister 100']);
  });

  it('untracks and unregisters an active pin', () => {
    const s = setup();
    s.gps.set(at);
    s.existing.add(100);
    s.advance(GPS_POLL_MS);
    s.calls.length = 0;
    s.gps.dispose();
    expect(s.calls).toEqual(['untrack', 'unregister 100']);
    expect(s.changes.at(-1)).toBeNull();
  });

  it('does nothing without a pin of ours', () => {
    const s = setup();
    s.gps.dispose();
    expect(s.calls).toEqual([]);
  });
});
