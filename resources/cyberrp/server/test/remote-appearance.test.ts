import { expect, it, vi } from 'vitest';
import { remoteAppearance } from '../src/remote-appearance';

it('debounces each source, excludes the owner and cancels pending broadcasts', () => {
  vi.useFakeTimers();
  try {
    const players = [1, 2, 3].map(id => ({ id, emit: vi.fn() }));
    const relay = remoteAppearance(() => players);
    relay.changed(1, [[], [], [], []]);
    relay.changed(2, [[], [], [], []]);
    vi.advanceTimersByTime(200);
    relay.changed(1, [[], [], [], []]);
    vi.advanceTimersByTime(100);
    expect(players[2]!.emit.mock.calls).toEqual([['cyberrp:remoteAppearanceChanged', 2, []]]);
    vi.advanceTimersByTime(200);
    expect(players[1]!.emit.mock.calls).toEqual([['cyberrp:remoteAppearanceChanged', 1, []]]);
    expect(players[0]!.emit).toHaveBeenCalledTimes(1);
    relay.changed(1, [[], [], [], []]);
    relay.drop(1);
    vi.advanceTimersByTime(300);
    relay.changed(2, [[], [], [], []]);
    relay.stop();
    vi.advanceTimersByTime(300);
    expect(players[2]!.emit).toHaveBeenCalledTimes(2);
  } finally { vi.useRealTimers(); }
});

it('merges partial groups by rounded path and variant until disconnect', () => {
  vi.useFakeTimers();
  try {
    const emit = vi.fn();
    const relay = remoteAppearance(() => [{ id: 3, emit }]);
    const path = Number(16698743370284784001n);
    relay.changed(1, [[[1, true, path, 4, 0]], [[2, true, path, 5, 0]], [], []]);
    vi.advanceTimersByTime(300);
    relay.changed(1, null);
    relay.changed(1, [[[1, false, path, 4, 9], null, [1, 0, path, 5, 0]], [], [], []]);
    relay.changed(1, [[], {}, [[3, true, 6, 4, 0], [3, true, '7', 4, 0]], [[1, true, 8, 4, 0]]]);
    vi.advanceTimersByTime(300);
    expect(emit.mock.calls.map(call => call[2])).toEqual([
      [[path, 4, true], [path, 5, true]],
      [[path, 4, false], [path, 5, true], [6, 4, true]],
    ]);
    relay.drop(1);
    relay.changed(1, [[], [], [[3, false, 6, 4, 0]], []]);
    vi.advanceTimersByTime(300);
    expect(emit).toHaveBeenLastCalledWith('cyberrp:remoteAppearanceChanged', 1, [[6, 4, false]]);
  } finally { vi.useRealTimers(); }
});
