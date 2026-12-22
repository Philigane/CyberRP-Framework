import { expect, it } from 'vitest';
import { computeMirror } from '../../src/inventory/mirror';
import { entry } from './fake-db';
const entries = [
  { ...entry(1), item: 'Items.Hat_Test', worn: true, quantity: 1 },
  { ...entry(2), item: 'Items.Preset_Lexington_Default', equipSlot: '1', quantity: 1 },
  { ...entry(3), item: 'Items.Preset_Unity_Default', equipSlot: '2', quantity: 1 },
  { ...entry(4), item: 'Items.HandgunAmmo', quantity: 200 },
  { ...entry(5), item: 'Items.FirstAidWhiffV0', quantity: 10 },
  { ...entry(7), item: 'Items.GrenadeFragRegular', quantity: 2 },
  { ...entry(6), item: 'Items.ShotgunAmmo', quantity: 50 },
];
const quick = { heal: 'Items.FirstAidWhiffV0', throw: 'Items.GrenadeFragRegular' };
const none = { heal: null, throw: null };
const caps = { ammo: 120, consumable: 3 };
it('mirror keeps worn clothes, equipped weapons, capped ammo and both quick stacks', () => {
  const mirror = computeMirror(entries, quick, caps, 'wheel3');
  expect(mirror.worn).toEqual([{ entryId: 1, item: 'Items.Hat_Test', area: 'head' }]);
  expect(mirror.weapons.map(w => w.entryId)).toEqual([2, 3]);
  expect(mirror.ammo).toEqual([{ item: 'Items.HandgunAmmo', quantity: 120 }]);
  expect(mirror.quick).toEqual({ heal: { item: 'Items.FirstAidWhiffV0', quantity: 3 }, throw: { item: 'Items.GrenadeFragRegular', quantity: 2 } });
  expect(mirror.money).toBe(0);
  expect(computeMirror(entries, none, caps, 'wheel3').quick).toEqual({ heal: null, throw: null });
  expect(computeMirror(entries, { ...quick, throw: null }, caps, 'wheel3').quick)
    .toEqual({ heal: { item: 'Items.FirstAidWhiffV0', quantity: 3 }, throw: null });
});
it('mirror with inHand1 keeps only the first equipped weapon', () => {
  expect(computeMirror(entries, quick, caps, 'inHand1').weapons.map(w => w.entryId)).toEqual([2]);
});
it('the hud shows both slots with the real stack, never capped', () => {
  expect(computeMirror(entries, quick, caps, 'wheel3').hud).toEqual({
    heal: { item: 'Items.FirstAidWhiffV0', quantity: 10 }, throw: { item: 'Items.GrenadeFragRegular', quantity: 2 } });
  expect(computeMirror(entries, none, caps, 'wheel3').hud).toEqual({
    heal: { item: null, quantity: 0 }, throw: { item: null, quantity: 0 } });
});
it('a slot with none left is empty in the hud and absent from the mirror', () => {
  const mirror = computeMirror(entries, { heal: 'Items.FirstAidWhiffV1', throw: 'Items.GrenadeFragRegular' }, caps, 'wheel3');
  expect(mirror.quick.heal).toBeNull();
  expect(mirror.hud.heal).toEqual({ item: null, quantity: 0 });
  expect(mirror.quick.throw?.quantity).toBe(2);
});
it('adds the stacks of every entry of the item', () => {
  const two = [...entries, { ...entry(8), item: 'Items.FirstAidWhiffV0', quantity: 4 }];
  expect(computeMirror(two, quick, { ...caps, consumable: 99 }, 'wheel3').quick.heal?.quantity).toBe(14);
  expect(computeMirror(two, quick, caps, 'wheel3').hud.heal).toEqual({ item: 'Items.FirstAidWhiffV0', quantity: 14 });
});

it('carries each weapon holster choice, defaulting invalid or missing values to null', () => {
  const weapons = [
    { ...entries[1]!, metadata: { holster: 'hipLeft' } },
    { ...entries[2]!, metadata: { holster: 'unknown' } },
  ];
  expect(computeMirror(weapons, none, caps, 'wheel3').weapons.map(w => w.holster)).toEqual(['hipLeft', null]);
  expect(computeMirror(entries, none, caps, 'wheel3').weapons.every(w => w.holster === null)).toBe(true);
});
