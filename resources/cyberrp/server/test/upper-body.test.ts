import { expect, it, vi } from 'vitest';
import { createUpperBodyRelay } from '../src/upper-body';

it('relays to other players in dimension with authoritative id and time', () => {
  const publish = vi.fn();
  const relay = createUpperBodyRelay({
    dimension: id => [undefined, 0, 0, 2][id], viewers: () => [1, 2, 3], now: () => 123, publish,
  });
  expect(relay.play(1, 'drink')).toBe(true);
  expect(relay.play(4, 'eat')).toBe(false);
  expect(publish.mock.calls).toEqual([[2, { playerId: 1, kind: 'drink', startedAt: 123 }]]);
});

it('refuses the inventory animation when consumables are disabled', () => {
  const publish = vi.fn();
  const relay = createUpperBodyRelay({ enabled: () => false, dimension: () => 1, viewers: () => [2], now: Date.now, publish });
  expect(relay.play(1, 'eat')).toBe(false);
  expect(publish).not.toHaveBeenCalled();
});

it('requires outfit authorization and keeps it independent of meals and other dimensions', () => {
  const publish = vi.fn();
  const relay = createUpperBodyRelay({ enabled: () => false, dimension: id => id === 3 ? 2 : 1,
    viewers: () => [1, 2, 3], now: () => 55, publish });
  expect(relay.play(1, 'outfit')).toBe(false);
  expect(relay.play(1, 'outfit', () => true)).toBe(true);
  expect(publish.mock.calls).toEqual([[2, { playerId: 1, kind: 'outfit', startedAt: 55 }]]);
});
