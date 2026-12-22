import { afterEach, expect, it, vi } from 'vitest';
import { createUpperBody } from '../src/upper-body';
import { createOutfitArms, createOutfitGesture } from '../src/outfit';

const event = { token: 'first', ms: 3000 };
function setup() {
  vi.useFakeTimers();
  const pos = { x: 0, y: 0, z: 0 };
  const hooks = { progress: vi.fn(), position: () => pos, blocked: vi.fn(() => false), play: vi.fn(async () => true),
    stop: vi.fn(), finish: vi.fn(), cancel: vi.fn(), later: setTimeout, every: setInterval };
  return { ...hooks, pos, gesture: createOutfitGesture(hooks) };
}
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
it('allows movement during playback and finishes once after three seconds', async () => {
  const h = setup();
  await h.gesture.start(event);
  expect(h.play).toHaveBeenCalledOnce();
  expect(h.progress).toHaveBeenCalledWith({ startedAt: Date.now(), ms: 3000 });
  h.pos.x = 6;
  await vi.advanceTimersByTimeAsync(2999);
  expect(h.finish).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(h.progress).toHaveBeenLastCalledWith(null);
  expect(h.finish).toHaveBeenCalledWith(event.token);
  expect(h.stop).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
it.each(['blocked','replace','explicit','playback'])('cancels on %s', async mode => {
  const h = setup();
  if (mode === 'playback') h.play.mockResolvedValue(false);
  await h.gesture.start(event);
  if (mode === 'blocked') h.blocked.mockReturnValue(true);
  if (mode === 'replace') await h.gesture.start({ ...event, token: 'second' });
  if (mode === 'explicit') h.gesture.cancel();
  await vi.advanceTimersByTimeAsync(250);
  expect(h.cancel).toHaveBeenCalledWith('first');
  if (mode === 'blocked') expect(h.progress).toHaveBeenLastCalledWith(null);
  expect(h.stop).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(4000);
  expect(h.finish).not.toHaveBeenCalledWith('first');
});
it('refuses before playback if already blocked', async () => {
  const h = setup();
  h.blocked.mockReturnValue(true);
  await h.gesture.start(event);
  expect(h.play).not.toHaveBeenCalled();
  expect(h.cancel).toHaveBeenCalledWith('first');
});
it('cancels during warmup without arming a late finish', async () => {
  const h = setup();
  let resolve!: (ok: boolean) => void;
  h.play.mockImplementation(() => new Promise(done => { resolve = done; }));
  const start = h.gesture.start(event);
  h.blocked.mockReturnValue(true);
  await vi.advanceTimersByTimeAsync(250);
  resolve(true); await start;
  await vi.advanceTimersByTimeAsync(4000);
  expect(h.cancel).toHaveBeenCalledOnce();
  expect(h.finish).not.toHaveBeenCalled();
});

function armsSetup() {
  vi.useFakeTimers();
  const actors = [{}, {}];
  const relay = vi.fn(async () => true);
  const feature = vi.fn();
  const upper = createUpperBody({ wrapper: vi.fn(), duration: () => 1, feature });
  const fade = vi.spyOn(upper, 'fade');
  const arms = createOutfitArms({ upper, actor: id => actors[id], localId: () => 0, relay, log: vi.fn() });
  return { arms, feature, relay, actors, fade };
}
it('plays only the arms, fading out over the final 300ms', async () => {
  const { arms, feature, relay, actors, fade } = armsSetup();
  expect(await arms.play(0)).toBe(true);
  expect(relay).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(2700);
  expect(fade).toHaveBeenCalledWith(actors[0], 0, 300, 'cyberrp_arms');
  vi.advanceTimersByTime(300);
  expect(feature).toHaveBeenLastCalledWith(actors[0], 0, 1, 'cyberrp_arms');
  expect(vi.getTimerCount()).toBe(0);
});
it('does not echo remote playback and ignores stale starts after cancellation', async () => {
  const { arms, feature, relay, actors } = armsSetup();
  arms.update(0, 10);
  arms.update(1, 10);
  await vi.advanceTimersByTimeAsync(200);
  expect(feature).toHaveBeenLastCalledWith(actors[1], 1, 1, 'cyberrp_arms');
  arms.update(1, 10, true);
  arms.update(1, 10);
  await vi.advanceTimersByTimeAsync(200);
  expect(feature).toHaveBeenLastCalledWith(actors[1], 0, 1, 'cyberrp_arms');
  expect(relay).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
it('does not play on refusal or after stream out during warmup', async () => {
  const { arms, feature, relay } = armsSetup();
  relay.mockResolvedValue(false);
  expect(await arms.play(0)).toBe(false);
  arms.update(1, 12);
  arms.streamOut(1);
  await vi.advanceTimersByTimeAsync(500);
  expect(feature).not.toHaveBeenCalled();
});
