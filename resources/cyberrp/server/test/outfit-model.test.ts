import { expect, it } from 'vitest';
import { createOutfit, outfitData, planUse, carried } from '../src/outfit/model';

const hat = { area: 'head', item: 'hat', quality: null };
const suit = { area: 'outfit', item: 'suit', quality: 'Rare' };
const cap = { ...hat, item: 'cap' };
const data = createOutfit(' Uniforme ', [hat, suit])!;
const entries = [hat, suit, cap, { ...suit, item: 'coat' }].map((g, id) => ({ ...g, id, worn: id >= 2 }));
const area = (e: { item: string }) => entries.find(x => x.item === e.item)?.area;
it('validates names and unique areas and strips ids', () => {
  expect(data).toEqual({ name: 'Uniforme', garments: [hat, suit] });
  expect(createOutfit('x', [])).toBeNull();
  expect(createOutfit('x', [hat, cap])).toBeNull();
  expect(outfitData({ ...data, name: ' ' })).toBeNull();
  expect(outfitData({ ...data, garments: entries.slice(0, 2) })).toEqual(data);
});
const boots = { area: 'feet', item: 'boots', quality: null };
const all = [...entries, { ...boots, id: 4, worn: true }];
const areaOf = (e: { item: string }) => [...entries, { ...boots }].find(x => x.item === e.item)?.area;
const apply = (list: typeof all, ops: { id: number; worn: boolean }[]) => {
  const worn = new Set(list.filter(e => e.worn).map(e => e.id));
  for (const op of ops) op.worn ? worn.add(op.id) : worn.delete(op.id);
  return [...worn].sort();
};
it('applies the whole outfit and empties the areas it leaves empty', () => {
  const plan = planUse(all, data, areaOf);
  expect(plan.mode).toBe('wear');
  expect(apply(all, plan.ops)).toEqual([0, 1]);
});
it('applies it again in full instead of taking it off', () => {
  const dressed = all.map(e => ({ ...e, worn: e.id < 2 }));
  const plan = planUse(dressed, data, areaOf);
  expect(plan.mode).toBe('wear');
  expect(plan.ops).toEqual([]);
  expect(apply(dressed, planUse(dressed, { ...data, previous: [cap], on: true }, areaOf).ops)).toEqual([0, 1]);
});
it('keeps the current piece of an area whose outfit piece is missing', () => {
  const partial = all.filter(e => e.id !== 0);
  expect(apply(partial, planUse(partial, data, areaOf).ops)).toEqual([1, 2]);
  expect(planUse(all.slice(2), data, areaOf).mode).toBe('none');
});
it('carries one copy by quality, worn first then lowest id, never previous', () => {
  expect(carried([...entries, { ...hat, id: 7, worn: true }, { ...suit, id: 8, worn: false },
    { ...suit, id: -1, quality: null, worn: true }], { ...data, previous: [cap] })).toEqual([7, 1]);
});
