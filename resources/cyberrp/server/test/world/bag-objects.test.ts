import { expect, it, vi } from 'vitest';
import type { GroundPile } from '../../src/inventory/schemas';
import { BAG_MODEL_PATH, createBagObjects } from '../../src/world/bag-objects';

const pile = (id: number): GroundPile => ({ id, x: 0, y: 0, z: 0, dimension: 0, items: [] });
const setup = () => {
  let next = 100;
  const d = { create: vi.fn(() => next++), destroy: vi.fn(), log: vi.fn() };
  return { d, objects: createBagObjects(d) };
};

it('the model path keeps its double backslashes', () => {
  expect(BAG_MODEL_PATH).toBe(String.raw`base\gameplay\loot\loot_bags\base_player_drop_bag.ent`);
});

it('a pile gets one bag object', () => {
  const { d, objects } = setup();
  objects.show(pile(1));
  objects.show(pile(1));
  expect(d.create).toHaveBeenCalledTimes(1);
});

it('logs the created and destroyed object', () => {
  const { d, objects } = setup();
  objects.show({ ...pile(7), x: 1.234, y: -2, z: 3.005, dimension: 2 });
  expect(d.log).toHaveBeenCalledWith('CyberRP: [bags] object 100 for pile 7 at 1.23,-2.00,3.00 dim 2');
  objects.hide(7);
  expect(d.log).toHaveBeenCalledWith('CyberRP: [bags] object 100 destroyed (pile 7)');
});

it('removing a pile destroys its object', () => {
  const { d, objects } = setup();
  objects.show(pile(1));
  objects.hide(1);
  objects.hide(1);
  objects.hide(2);
  expect(d.destroy).toHaveBeenCalledExactlyOnceWith(100);
});

it('a failing create is logged and the pile stays', () => {
  const { d, objects } = setup();
  d.create.mockImplementationOnce(() => { throw new Error('boom'); });
  expect(() => objects.show(pile(1))).not.toThrow();
  expect(d.log).toHaveBeenCalledOnce();
  objects.show(pile(1));
  expect(d.create).toHaveBeenCalledTimes(2);
});

it('clear destroys every object', () => {
  const { d, objects } = setup();
  objects.show(pile(1));
  objects.show(pile(2));
  objects.clear();
  expect(d.destroy.mock.calls.map(c => c[0]).sort()).toEqual([100, 101]);
});
