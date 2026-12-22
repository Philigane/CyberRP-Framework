import { gamedataItemType as ItemType } from '@cybermp/client-types/enums';
import { HOLSTER_KINDS, HOLSTER_ITEM_TYPES, HOLSTER_KIND_FAMILIES, HOLSTER_KIND_TRANSFORMS, holsterTransform, type HolsterKind, type HolsterFamily } from './holster-placement';
import { describe, expect, it } from 'vitest';
import { HOLSTER_CHEST, HOLSTER_HIPS, holsterBinding, HOLSTER_TRANSFORMS, placeHolsterWeapons, type HolsterWeapon } from './holster-placement';
import { HOLSTER_CHOICES, holsterSpot } from '../../server/src/inventory/holster';
const place = (weapons: Omit<HolsterWeapon, 'key'>[]) => placeHolsterWeapons(weapons.map((w, i) => ({ ...w, key: String(i) })));
describe('holster placement', () => {
  it('uses family defaults and ignores incompatible stored choices', () => {
    expect(place([{ family: 'blade' }, { family: 'pistol', preferred: 'back' }, { family: 'rifle' }]).map(w => w.slot))
      .toEqual(['hipLeft', 'hipRight', 'backLeftTilted']);
    expect(place([])).toEqual([]);
  });
  it('moves a default blade away from an explicitly chosen hip', () => {
    expect(place([{ family: 'pistol', preferred: 'hipLeft' }, { family: 'blade' }]).map(w => w.slot))
      .toEqual(['hipLeft', 'hipRight']);
  });
  it('fills both hips and then the back for blades without choices', () => {
    expect(place([{ family: 'blade' }, { family: 'blade' }]).map(w => w.slot)).toEqual(['hipLeft', 'hipRight']);
    expect(place([{ family: 'blade' }, { family: 'blade' }, { family: 'blade' }]).map(w => w.slot))
      .toEqual(['hipLeft', 'hipRight', 'back']);
  });
  it('reserves explicit choices before defaults regardless of wheel order', () => {
    const pistol = { family: 'pistol' as const };
    const blade = { family: 'blade' as const, preferred: 'hipRight' as const };
    expect(place([pistol, blade]).map(w => w.slot)).toEqual(['hipLeft', 'hipRight']);
    expect(place([blade, pistol]).map(w => w.slot)).toEqual(['hipRight', 'hipLeft']);
    expect(place([{ family: 'blade', preferred: 'backLeftTilted' }, { family: 'pistol', preferred: 'hipLeft' }]).map(w => w.slot))
      .toEqual(['hipRight', 'hipLeft']);
  });
  it('resolves conflicting explicit choices in wheel order before filling defaults', () => {
    expect(place([{ family: 'blade', preferred: 'hipRight' }, { family: 'pistol', preferred: 'hipRight' }, { family: 'blade' }]).map(w => w.slot))
      .toEqual(['hipRight', 'hipLeft', 'back']);
    expect(place([{ family: 'blade', preferred: 'back' }, { family: 'blade', preferred: 'back' }]).map(w => w.slot))
      .toEqual(['back', 'hipLeft']);
  });
  it.each([
    ['backLeftTilted', 'backLeftStraight', 'backRightStraight'],
    ['backRightTilted', 'backRightStraight', 'backLeftStraight'],
    ['backLeftStraight', 'backLeftTilted', 'backRightTilted'],
    ['backRightStraight', 'backRightTilted', 'backLeftTilted'],
  ] as const)('resolves %s / %s conflicts while preserving the fallback style', (first, second, fallback) => {
    expect(place([{ family: 'rifle', preferred: first }, { family: 'rifle', preferred: second }]).map(w => w.slot))
      .toEqual([first, fallback]);
  });
  it('uses both tilted back spots for default rifles and drops only when full', () => {
    expect(place([{ family: 'rifle' }, { family: 'rifle' }]).map(w => w.slot)).toEqual(['backLeftTilted', 'backRightTilted']);
    expect(place([{ family: 'rifle' }, { family: 'rifle' }, { family: 'rifle' }]).map(w => w.slot))
      .toEqual(['backLeftTilted', 'backRightTilted']);
    expect(place([{ family: 'pistol' }, { family: 'pistol' }, { family: 'pistol' }]).map(w => w.key)).toEqual(['0', '1', '2']);
    expect(place([{ family: 'pistol' }, { family: 'pistol' }, { family: 'pistol' }]).map(w => w.slot)).toEqual(['hipRight', 'hipLeft', 'lowerBack']);
    expect(place([{ family: 'pistol' }, { family: 'pistol' }, { family: 'pistol' }, { family: 'pistol' }]).map(w => w.key)).toEqual(['0', '1', '2']);
  });
  it.each(HOLSTER_CHOICES.rifle)('places a blade on the back alongside a rifle on %s in either wheel order', (preferred) => {
    const blade = { family: 'blade' as const, preferred: 'back' as const };
    const rifle = { family: 'rifle' as const, preferred };
    expect(place([blade, rifle]).map(w => w.slot)).toEqual(['back', preferred]);
    expect(place([rifle, blade]).map(w => w.slot)).toEqual([preferred, 'back']);
  });
  it('preserves choices when another weapon is removed', () => {
    const weapons: HolsterWeapon[] = [{ key: 'a', family: 'pistol' }, { key: 'b', family: 'blade', preferred: 'hipRight' }];
    expect(placeHolsterWeapons(weapons.slice(1))).toEqual([{ ...weapons[1], slot: 'hipRight' }]);
  });
  it('does not mutate the input and considers only three wheel weapons', () => {
    const input = Object.freeze([{ key: '0', family: 'pistol' as const }, { key: '1', family: 'pistol' as const },
      { key: '2', family: 'blade' as const }, { key: '3', family: 'rifle' as const }].map(w => Object.freeze(w)));
    expect(placeHolsterWeapons(input).map(w => w.key)).toEqual(['0', '1', '2']);
    expect(placeHolsterWeapons(input).map(w => w.slot)).toEqual(['hipRight', 'hipLeft', 'back']);
  });
  it('uses only family slots and unique physical spots for every choice pair', () => {
    const options = (Object.keys(HOLSTER_CHOICES) as HolsterWeapon['family'][]).flatMap(family =>
      [undefined, ...Object.values(HOLSTER_CHOICES).flat()].map(preferred => ({ family, preferred })));
    for (const a of options) for (const b of options) {
      const result = place([a, b]);
      expect(result.map(w => w.key)).toEqual(['0', '1']);
      expect(new Set(result.map(w => holsterSpot(w.slot))).size).toBe(result.length);
      for (const w of result) {
        expect(HOLSTER_CHOICES[w.family]).toContain(w.slot);
        expect(HOLSTER_TRANSFORMS[w.family][w.slot]).toBeDefined();
      }
    }
  });
});

it('uses measured hip transforms and keeps every back slot on Chest', () => {
  expect(HOLSTER_CHEST).toEqual({ bindName: 'ItemAttachmentSlots', slotName: 'Chest' });
  expect(HOLSTER_HIPS).toEqual({ bindName: 'slots', slotName: 'hips' });
  for (const slot of Object.values(HOLSTER_CHOICES).flat()) {
    expect(holsterBinding(slot)).toBe(slot === 'hipLeft' || slot === 'hipRight' || slot === 'lowerBack' ? HOLSTER_HIPS : HOLSTER_CHEST);
  }
  expect(HOLSTER_TRANSFORMS.blade.hipLeft).toEqual([0.0295, 0.0462, -0.1916, -0.4859, -0.4627, -0.5246, 0.5240]);
  expect(HOLSTER_TRANSFORMS.blade.hipRight).toEqual([0.0380, 0.0061, 0.1863, -0.4859, -0.4627, -0.5246, 0.5240]);
  expect(HOLSTER_TRANSFORMS.pistol.hipLeft).toEqual([0.0295, -0.0738, -0.1916, 0.2658, -0.6830, 0.4115, 0.5417]);
  expect(HOLSTER_TRANSFORMS.pistol.hipRight).toEqual([0.0380, -0.0439, 0.1963, 0.3804, -0.6265, 0.3112, 0.6050]);
});

it('preserves the original blade back and rifle transforms', () => {
  expect(HOLSTER_TRANSFORMS.blade.back).toEqual([0, 0.13, 0, 0.3536, -0.3536, -0.6124, 0.6124]);
  expect(HOLSTER_TRANSFORMS.rifle).toEqual({
    backLeftTilted: [0, 0.15, 0, 0.1830, 0.1830, 0.6830, 0.6830],
    backRightTilted: [0, 0.15, 0, -0.6830, 0.6830, -0.1830, 0.1830],
    backLeftStraight: [0, 0.15, -0.08, 0, 0, 0.7071, 0.7071],
    backRightStraight: [0, 0.15, 0.12, 0.7071, -0.7071, 0, 0],
  });
});

describe('weapon kind corrections', () => {
  const cases: [HolsterKind, HolsterFamily, number[]][] = [
    ['katana', 'blade', [ItemType.Wea_Katana, ItemType.Wea_LongBlade, ItemType.Wea_Sword]],
    ['shortBlade', 'blade', [ItemType.Wea_ShortBlade, ItemType.Wea_Knife]],
    ['machete', 'blade', [ItemType.Wea_Machete]],
    ['club', 'blade', [ItemType.Wea_OneHandedClub]],
    ['twoHandedClub', 'blade', [ItemType.Wea_TwoHandedClub]],
    ['hammer', 'blade', [ItemType.Wea_Hammer]],
    ['axe', 'blade', [ItemType.Wea_Axe]],
    ['chainsword', 'blade', [ItemType.Wea_Chainsword]],
    ['handgun', 'pistol', [ItemType.Wea_Handgun]],
    ['revolver', 'pistol', [ItemType.Wea_Revolver]],
    ['smg', 'pistol', [ItemType.Wea_SubmachineGun]],
    ['assaultRifle', 'rifle', [ItemType.Wea_AssaultRifle, ItemType.Wea_Rifle]],
    ['shotgun', 'rifle', [ItemType.Wea_Shotgun, ItemType.Wea_ShotgunDual]],
    ['sniper', 'rifle', [ItemType.Wea_SniperRifle, ItemType.Wea_PrecisionRifle]],
    ['machineGun', 'rifle', [ItemType.Wea_LightMachineGun, ItemType.Wea_HeavyMachineGun]],
  ];
  it.each(cases)('maps every %s ItemType to its family and kind', (kind, family, types) => {
    expect(HOLSTER_KIND_FAMILIES[kind]).toBe(family);
    for (const type of types) expect(HOLSTER_ITEM_TYPES.get(type)).toEqual({ family, kind });
  });
  it('covers exactly the supported kinds and ignores unknown ItemTypes', () => {
    expect(cases.map(([kind]) => kind)).toEqual(HOLSTER_KINDS);
    expect(HOLSTER_ITEM_TYPES.size).toBe(cases.flatMap(([, , types]) => types).length);
    expect(HOLSTER_ITEM_TYPES.get(-1)).toBeUndefined();
  });
  it('uses a kind correction only for its configured slot and otherwise falls back', () => {
    const correction = [1, 2, 3, 0, 0, 0, 1] as const;
    HOLSTER_KIND_TRANSFORMS.hammer = { hipLeft: correction };
    try {
      expect(holsterTransform('blade', 'hammer', 'hipLeft')).toBe(correction);
      expect(holsterTransform('blade', 'hammer', 'back')).toBe(HOLSTER_TRANSFORMS.blade.back);
      expect(holsterTransform('blade', 'katana', 'hipLeft')).toBe(HOLSTER_TRANSFORMS.blade.hipLeft);
      expect(holsterTransform('blade', undefined, 'hipLeft')).toBe(HOLSTER_TRANSFORMS.blade.hipLeft);
      expect(holsterTransform('blade', undefined, 'backLeftTilted')).toBeUndefined();
    } finally { delete HOLSTER_KIND_TRANSFORMS.hammer; }
  });
});
