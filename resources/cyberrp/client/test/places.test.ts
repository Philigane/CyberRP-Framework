import { afterEach, expect, it, vi } from 'vitest';
import type { gameObject } from '@cybermp/client-types/game';
import { createWalkSmoking } from '../src/places/walk-smoke';
import { createPlaces } from '../src/places';
import type { Place } from '../../shared/interactions';
const place: Place = { kind: 'bench', x: 1, y: 2, z: 3, yaw: 90 };
function setup() {
  vi.useFakeTimers();
  let playing = false;
  let shown: Place | null = place;
  const actor = {} as gameObject;
  const playback = {
    start: vi.fn(async (..._args: unknown[]) => { playing = true; return true; }),
    stop: vi.fn(() => { playing = false; }), exit: vi.fn(), jump: vi.fn(),
    isPlaying: () => playing,
  };
  const deps = {
    enabled: () => true, interaction: vi.fn(), playback, localId: () => 1, actor: () => actor, free: vi.fn(() => true),
    unsafe: vi.fn(() => false), probe: vi.fn((): Place | null => place),
    prompt: { update: vi.fn((next: Place | null) => { shown = next; }), current: vi.fn((): Place | null => shown) },
    emotePlaying: vi.fn(() => false), stopEmote: vi.fn(),
    set: vi.fn(async (_place: Place | null) => true), meta: vi.fn(), log: vi.fn(),
  };
  return { deps, places: createPlaces(deps), leave: () => { playing = false; } };
}
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
it('prioritizes menu emotes and otherwise does nothing without a current place', () => {
  const { deps, places } = setup();
  deps.emotePlaying.mockReturnValue(true);
  expect(places.quickAction()).toBe(true);
  expect(deps.stopEmote).toHaveBeenCalledOnce();
  expect(deps.playback.start).not.toHaveBeenCalled();
  deps.emotePlaying.mockReturnValue(false); deps.prompt.current.mockReturnValue(null);
  expect(places.quickAction()).toBe(false);
});
it('rechecks the place at H and probes only when free', async () => {
  const { deps, places } = setup();
  deps.probe.mockReturnValue(null);
  expect(places.quickAction()).toBe(false);
  deps.probe.mockClear(); deps.free.mockReturnValue(false);
  await vi.advanceTimersByTimeAsync(500);
  expect(deps.probe).not.toHaveBeenCalled();
});
it('starts the place the prompt holds after the press revalidation', () => {
  const { deps, places } = setup();
  const wall: Place = { kind: 'wall', x: 1, y: 2, z: 3, yaw: 90 };
  deps.probe.mockReturnValue(wall);
  deps.prompt.current.mockReturnValue(wall);
  expect(places.quickAction()).toBe(true);
  expect(deps.prompt.update).toHaveBeenCalledWith(wall);
  expect(deps.playback.start.mock.calls[0]![5]).toEqual(wall);
});
it('two H presses during entry create one support and one exit, clearing server state', async () => {
  const { deps, places, leave } = setup();
  expect(places.quickAction()).toBe(true);
  expect(places.seated()).toEqual(place);
  places.quickAction(); places.quickAction();
  await vi.advanceTimersByTimeAsync(0);
  expect(deps.playback.start).toHaveBeenCalledOnce();
  expect(deps.playback.exit).toHaveBeenCalledOnce();
  expect(deps.set.mock.calls).toEqual([[place], [null]]);
  leave(); await vi.advanceTimersByTimeAsync(250);
  expect(places.seated()).toBeNull();
});
it('movement during entry exits and never republishes a stale place', async () => {
  const { deps, places, leave } = setup();
  let finish!: (ok: boolean) => void;
  deps.playback.start.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  places.quickAction(); places.quickAction();
  finish(false); leave(); await vi.advanceTimersByTimeAsync(250);
  expect(places.seated()).toBeNull();
  expect(deps.set.mock.calls).toEqual([[place], [null]]);
});
it('stops immediately on death or vehicle and on clear', async () => {
  const { deps, places } = setup();
  places.quickAction(); await vi.advanceTimersByTimeAsync(0);
  deps.unsafe.mockReturnValue(true);
  await vi.advanceTimersByTimeAsync(250);
  expect(deps.playback.stop).toHaveBeenCalledWith(1);
  expect(deps.set).toHaveBeenLastCalledWith(null);
  expect(places.seated()).toBeNull();
  places.clear();
});
function armSpy() {
  const cycle = { start: vi.fn(async () => true), stop: vi.fn(), clear: vi.fn(), smoking: vi.fn(() => false) };
  return { cycle, walking: vi.fn(() => cycle) };
}
it('plays remote poses at their received place and smokes on the right arm after entry', async () => {
  const { deps } = setup();
  const spy = armSpy();
  const places = createPlaces({ ...deps, walking: spy.walking });
  places.update({ playerId: 2, place, smoking: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(deps.playback.start).toHaveBeenCalledWith(2, deps.actor(), expect.objectContaining({ workspot: 'cyberrp\\interactions\\bench.workspot' }), false, false, place);
  expect(deps.playback.jump).not.toHaveBeenCalled();
  expect(spy.walking).toHaveBeenCalledWith(deps.actor());
  expect(spy.cycle.start).toHaveBeenCalledOnce();
  places.update({ playerId: 2, place: null });
  expect(spy.cycle.stop).toHaveBeenCalled();
  expect(deps.playback.stop).toHaveBeenCalledWith(2);
});
it('does not jump after a remote stop overtakes pending entry', async () => {
  const { deps, places } = setup();
  let finish!: (ok: boolean) => void;
  deps.playback.start.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  places.update({ playerId: 2, place, smoking: true });
  places.update({ playerId: 2, place: null }); finish(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(deps.playback.jump).not.toHaveBeenCalled();
});
it('keeps animated exit alive when the server echoes the local leave', async () => {
  const { deps, places } = setup();
  places.quickAction(); await vi.advanceTimersByTimeAsync(0);
  places.quickAction(); places.update({ playerId: 1, place: null });
  expect(deps.playback.stop).not.toHaveBeenCalled();
  expect(places.seated()).toEqual(place);
});
it('waits for remote entry before applying a newer smoking state without another support', async () => {
  const { deps } = setup();
  const spy = armSpy();
  const places = createPlaces({ ...deps, walking: spy.walking });
  let finish!: (ok: boolean) => void;
  deps.playback.start.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  places.update({ playerId: 2, place: { ...place } });
  places.update({ playerId: 2, place: { ...place }, smoking: true });
  expect(deps.playback.start).toHaveBeenCalledOnce();
  expect(spy.cycle.start).not.toHaveBeenCalled();
  finish(true); await vi.advanceTimersByTimeAsync(0);
  expect(deps.playback.jump).not.toHaveBeenCalled();
  expect(spy.cycle.start).toHaveBeenCalledOnce();
});
it('cleans up a server rejection and a natural interruption', async () => {
  const { deps, places, leave } = setup();
  deps.set.mockResolvedValueOnce(false);
  places.quickAction(); await vi.advanceTimersByTimeAsync(0);
  expect(deps.interaction).not.toHaveBeenCalled();
  expect(places.seated()).toBeNull();
  expect(deps.playback.stop).toHaveBeenCalledWith(1);
  places.quickAction(); await vi.advanceTimersByTimeAsync(0);
  leave(); await vi.advanceTimersByTimeAsync(250);
  expect(places.seated()).toBeNull();
  expect(deps.set).toHaveBeenLastCalledWith(null);
});

it('starts one remote cycle per streamed actor, throws on stop and clears on stream out', async () => {
  const { deps, places: original } = setup();
  original.dispose();
  const upper = { warm: vi.fn(async () => true), play: vi.fn(), stop: vi.fn(), fade: vi.fn() };
  const props = { hold: vi.fn(), drop: vi.fn() };
  const places = createPlaces({ ...deps, walking: actor => createWalkSmoking({
    actor: () => actor, upper, props, random: () => 0, meta: vi.fn(), blocked: () => false, log: vi.fn(),
  }) });
  const state = { playerId: 2, place: null, smoking: true };
  places.update(state); places.update(state);
  await vi.advanceTimersByTimeAsync(11700);
  expect(upper.warm).toHaveBeenCalledOnce();
  expect(upper.play).toHaveBeenLastCalledWith(deps.actor(), 'smoke_puff');
  expect(props.hold).toHaveBeenCalledOnce();
  places.update({ playerId: 2, place: null });
  expect(upper.play).toHaveBeenLastCalledWith(deps.actor(), 'smoke_throw');
  await vi.advanceTimersByTimeAsync(1100);
  expect(props.drop).toHaveBeenCalledOnce();
  places.streamOut(2);
  places.dispose();
  expect(vi.getTimerCount()).toBe(0);
});

it('clears disabled prompts and refuses H even with a cached place', () => {
  const { deps, places } = setup();
  deps.enabled = () => false;
  expect(places.quickAction()).toBe(false);
  vi.advanceTimersByTime(250);
  expect(deps.prompt.current()).toBeNull();
  expect(deps.probe).not.toHaveBeenCalled();
  places.dispose();
});
it('reports one confirmed local place only, including repeated cleanup', async () => {
  const { deps, places } = setup();
  places.quickAction();
  await vi.advanceTimersByTimeAsync(0);
  places.update({ playerId: 2, place });
  await vi.advanceTimersByTimeAsync(0);
  places.clear(); places.dispose();
  expect(deps.interaction.mock.calls).toEqual([['bench', true], ['bench', false]]);
});
