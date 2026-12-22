import { expect, it, vi } from 'vitest';
import { createEmoteState } from '../src/emotes';

// Two catalogue entries (lot 4 ids, kept by the lot 11d catalogue).
const A = 'workspot-0af97254';
const B = 'workspot-742cec2f';

it('keeps start and stop in the actor dimension and serves late viewers', () => {
  const dimensions = new Map([[10, 0], [11, 0], [12, 2]]);
  const publish = vi.fn();
  const emotes = createEmoteState({
    dimension: (id) => dimensions.get(id),
    viewers: () => [...dimensions.keys()],
    publish,
  });
  expect(emotes.set(19, A)).toBe(false);
  expect(emotes.set(10, 'unknown')).toBe(false);
  expect(emotes.set(10, A)).toBe(true);
  expect(publish.mock.calls).toEqual([[10, { playerId: 10, emote: A }], [11, { playerId: 10, emote: A }]]);
  expect(emotes.list(12)).toEqual([]);
  dimensions.set(13, 0);
  expect(emotes.list(13)).toEqual([{ playerId: 10, emote: A }]);
  publish.mockClear();
  expect(emotes.set(10, A)).toBe(true);
  expect(publish).not.toHaveBeenCalled();
  expect(emotes.set(10, B)).toBe(true);
  expect(publish).toHaveBeenCalledWith(13, { playerId: 10, emote: B });
  expect(emotes.list(13)).toEqual([{ playerId: 10, emote: B }]);
  expect(emotes.set(10, 'reload')).toBe(false);
  expect(emotes.set(10, 'dance', true)).toBe(true);
  expect(emotes.list(13)).toEqual([{ playerId: 10, emote: 'dance', loop: true }]);
  expect(emotes.set(10, 'dance')).toBe(true);
  expect(emotes.list(13)).toEqual([{ playerId: 10, emote: 'dance' }]);
  emotes.stop(10);
  expect(emotes.list(13)).toEqual([]);
  expect(publish).toHaveBeenLastCalledWith(13, { playerId: 10, emote: null });
});

it('retires stale states after the actor leaves their dimension', () => {
  const dimensions = new Map([[10, 0], [11, 0]]);
  const publish = vi.fn();
  const emotes = createEmoteState({ dimension: (id) => dimensions.get(id), viewers: () => [10, 11], publish });
  emotes.set(10, A);
  dimensions.set(10, 2);
  expect(emotes.list(11)).toEqual([]);
  expect(publish).toHaveBeenLastCalledWith(11, { playerId: 10, emote: null });
});

it('disables meal emotes including loops without hiding unrelated activities', () => {
  const state = createEmoteState({ consumablesEnabled: () => false, dimension: () => 0, viewers: () => [], publish: vi.fn() });
  expect(state.set(1, 'cyberrp:eat')).toBe(false);
  expect(state.set(1, 'cyberrp:drink', true)).toBe(false);
  expect(state.set(1, A)).toBe(true);
});
