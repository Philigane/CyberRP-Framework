import { ELoadingScreenState } from '@cybermp/client-types/enums';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorldReady, WORLD_READY_CAP_MS, WORLD_SETTLE_MS } from '../src/game/world-ready';

function fakeLoadingScreen(initial: ELoadingScreenState | undefined) {
  let state = initial;
  const listeners: Array<(s: ELoadingScreenState) => void> = [];
  let player: object | undefined = {};
  return {
    deps: {
      getPlayer: () => player,
      loadingState: () => state,
      onStateChange: (fn: (s: ELoadingScreenState) => void) => {
        listeners.push(fn);
        return () => listeners.splice(listeners.indexOf(fn), 1);
      },
    },
    set(next: ELoadingScreenState) {
      state = next;
      for (const fn of [...listeners]) fn(next);
    },
    setPlayer(p: object | undefined) {
      player = p;
    },
  };
}

function track<T>(promise: Promise<T>) {
  const out: { value?: T } = {};
  promise.then((v) => (out.value = v));
  return out;
}

describe('world ready', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves after the settle when the loading screen stays Hidden', async () => {
    const fake = fakeLoadingScreen(ELoadingScreenState.Hidden);
    const done = track(createWorldReady(fake.deps).wait());
    await vi.advanceTimersByTimeAsync(WORLD_SETTLE_MS - 200);
    expect(done.value).toBeUndefined();
    await vi.advanceTimersByTimeAsync(400);
    expect(done.value).toMatchObject({ state: 'Hidden', player: true });
    expect(done.value!.waitedMs).toBeGreaterThanOrEqual(WORLD_SETTLE_MS);
    expect(done.value!.waitedMs).toBeLessThan(WORLD_SETTLE_MS + 400);
  });

  it('restarts the settle when the loading screen shows again (Hidden, Started, Hidden)', async () => {
    const fake = fakeLoadingScreen(ELoadingScreenState.Hidden);
    const done = track(createWorldReady(fake.deps).wait());
    await vi.advanceTimersByTimeAsync(600);
    // Shown and hidden again between two polls: the event alone restarts the settle.
    fake.set(ELoadingScreenState.Started);
    fake.set(ELoadingScreenState.Hidden);
    await vi.advanceTimersByTimeAsync(WORLD_SETTLE_MS - 200);
    expect(done.value).toBeUndefined();
    await vi.advanceTimersByTimeAsync(400);
    expect(done.value).toMatchObject({ state: 'Hidden' });
    expect(done.value!.waitedMs).toBeGreaterThanOrEqual(600 + WORLD_SETTLE_MS);
  });

  it('waits for the loading to end, then settles', async () => {
    const fake = fakeLoadingScreen(ELoadingScreenState.Loading);
    const done = track(createWorldReady(fake.deps).wait());
    await vi.advanceTimersByTimeAsync(5000);
    expect(done.value).toBeUndefined();
    fake.set(ELoadingScreenState.Hidden);
    await vi.advanceTimersByTimeAsync(WORLD_SETTLE_MS + 200);
    expect(done.value).toMatchObject({ state: 'Hidden' });
  });

  it('resolves at the cap when the loading screen is never Hidden', async () => {
    const fake = fakeLoadingScreen(ELoadingScreenState.Loading);
    const done = track(createWorldReady(fake.deps).wait());
    await vi.advanceTimersByTimeAsync(WORLD_READY_CAP_MS - 500);
    expect(done.value).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000);
    expect(done.value).toMatchObject({ state: 'Loading', capped: true });
    expect(done.value!.waitedMs).toBeGreaterThanOrEqual(WORLD_READY_CAP_MS);
  });

  it('waits for the player before settling, at most 10 s', async () => {
    const fake = fakeLoadingScreen(ELoadingScreenState.Hidden);
    fake.setPlayer(undefined);
    const done = track(createWorldReady(fake.deps).wait());
    await vi.advanceTimersByTimeAsync(3000);
    expect(done.value).toBeUndefined();
    fake.setPlayer({});
    await vi.advanceTimersByTimeAsync(WORLD_SETTLE_MS + 200);
    expect(done.value).toMatchObject({ state: 'Hidden', player: true });

    const none = fakeLoadingScreen(ELoadingScreenState.Hidden);
    none.setPlayer(undefined);
    const gaveUp = track(createWorldReady(none.deps).wait());
    await vi.advanceTimersByTimeAsync(10_000 + WORLD_SETTLE_MS + 200);
    expect(gaveUp.value).toMatchObject({ state: 'Hidden', player: false });
  });

  it('reads an unknown state when the loading screen system is not there', async () => {
    const fake = fakeLoadingScreen(undefined);
    const ready = createWorldReady(fake.deps);
    expect(ready.state()).toBe('unknown');
    fake.set(ELoadingScreenState.PreEnded);
    expect(ready.state()).toBe('PreEnded');
  });
});
