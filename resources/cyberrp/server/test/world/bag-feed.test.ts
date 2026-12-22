import { expect, it, vi } from 'vitest';
import type { GroundPile } from '../../src/inventory/schemas';
import { createBagFeed } from '../../src/world/bag-feed';

const item = (quantity: number) => ({ item: 'x', quantity, quality: null, parts: [], metadata: null });
const pile = (id: number, x: number, dimension = 0, quantity = 1): GroundPile => ({ id, x, y: 0, z: 0, dimension, items: [item(quantity)] });

function logged() {
  const log = vi.fn();
  const state = { piles: [pile(1, 10)], pos: new Map<number, { x: number; y: number; z: number }>() };
  const feed = createBagFeed({
    piles: () => state.piles, players: () => [1], position: id => state.pos.get(id), dimension: () => 0,
    radius: 100, send: vi.fn(), log,
  });
  return { state, log, feed };
}

it('logs the piles a player gets only when the id list changes', () => {
  const { state, log, feed } = logged();
  state.pos.set(1, { x: 0, y: 0, z: 0 });
  feed.tick();
  feed.tick();
  state.piles = [pile(1, 10, 0, 5)];
  feed.dirty();
  expect(log.mock.calls).toEqual([['CyberRP: [bags] player 1 gets 1 pile(s): 1']]);
  state.piles = [pile(1, 10), pile(2, 20)];
  feed.dirty();
  expect(log).toHaveBeenLastCalledWith('CyberRP: [bags] player 1 gets 2 pile(s): 1,2');
});

it('logs once when a player has no position', () => {
  const { log, feed } = logged();
  feed.tick();
  feed.tick();
  expect(log.mock.calls).toEqual([['CyberRP: [bags] player 1 skipped: no position']]);
});

function setup() {
  const state = {
    piles: [pile(2, 10), pile(1, 20), pile(3, 500), pile(4, 5, 1)],
    positions: new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 1000, y: 0, z: 0 }]]),
    dimensions: new Map([[1, 0], [2, 0]]),
  };
  const send = vi.fn();
  const feed = createBagFeed({
    piles: () => state.piles, players: () => [...state.positions.keys()],
    position: id => state.positions.get(id), dimension: id => state.dimensions.get(id),
    radius: 100, send,
  });
  return { state, send, feed };
}

it('feed sends piles within radius and dimension only', () => {
  const { send, feed } = setup();
  feed.tick();
  expect(send).toHaveBeenCalledTimes(1);
  const [id, piles] = send.mock.calls[0]!;
  expect(id).toBe(1);
  expect((piles as GroundPile[]).map(p => p.id)).toEqual([1, 2]);
});

it('feed does not resend when nothing changed', () => {
  const { send, feed } = setup();
  feed.tick();
  feed.tick();
  expect(send).toHaveBeenCalledTimes(1);
});

it('feed hides bags after a dimension change', () => {
  const { state, send, feed } = setup();
  feed.tick();
  state.dimensions.set(1, 1);
  feed.tick();
  expect(send).toHaveBeenLastCalledWith(1, [pile(4, 5, 1)]);
  state.dimensions.set(1, 2);
  feed.tick();
  expect(send).toHaveBeenLastCalledWith(1, []);
});

it('dirty sends at once to affected players', () => {
  const { state, send, feed } = setup();
  state.positions.set(3, { x: 0, y: 0, z: 0 });
  state.dimensions.set(3, 1);
  state.positions.set(1, { x: 0, y: 0, z: 0 });
  feed.tick();
  send.mockClear();
  state.piles[0] = pile(2, 10, 0, 5);
  feed.dirty();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toBe(1);
});

it('arrived sends at once', () => {
  const { send, feed } = setup();
  feed.tick();
  send.mockClear();
  feed.arrived(2);
  expect(send).toHaveBeenCalledExactlyOnceWith(2, []);
  feed.arrived(1);
  expect(send).toHaveBeenCalledTimes(2);
});

it('forget makes the next tick resend', () => {
  const { send, feed } = setup();
  feed.tick();
  feed.forget(1);
  feed.tick();
  expect(send).toHaveBeenCalledTimes(2);
});

it('feed sends at most 256 piles, nearest first', () => {
  const { state, send, feed } = setup();
  state.piles = Array.from({ length: 300 }, (_, i) => pile(i + 1, 90 - i * 0.3));
  state.positions.set(1, { x: 90, y: 0, z: 0 });
  state.positions.delete(2);
  feed.tick();
  const sent = send.mock.calls[0]![1] as GroundPile[];
  expect(sent).toHaveLength(256);
  expect(sent.some(p => p.id === 1)).toBe(true);
  expect(sent.some(p => p.id === 300)).toBe(false);
});

it('still sends when the diagnostic log throws', () => {
  const send = vi.fn();
  const feed = createBagFeed({
    piles: () => [pile(1, 10)], players: () => [1], position: () => ({ x: 0, y: 0, z: 0 }), dimension: () => 0,
    radius: 100, send, log: () => { throw new Error('log down'); },
  });
  expect(() => feed.tick()).not.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});
