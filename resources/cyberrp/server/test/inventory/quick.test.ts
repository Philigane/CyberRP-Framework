import { describe, expect, it } from 'vitest';
import { fitsQuickSlot, isHealItem, isThrowItem, normalizeQuick } from '../../src/inventory/quick';

describe('quick slot item types', () => {
  it('recognises every inhaler and injector variant as a heal item', () => {
    for (const item of ['Items.FirstAidWhiffV0', 'Items.FirstAidWhiffV1', 'Items.FirstAidWhiffVLegendaryPlus',
      'Items.BonesMcCoy70V0', 'Items.BonesMcCoy70VEpicPlus', 'Items.BonesMcCoy70VLLegendaryPlus']) {
      expect(isHealItem(item), item).toBe(true);
      expect(isThrowItem(item), item).toBe(false);
    }
  });
  it('recognises every grenade variant as a throwable', () => {
    for (const item of ['Items.GrenadeFragRegular', 'Items.GrenadeEMPRare', 'Items.GrenadeBiohazardHoming']) {
      expect(isThrowItem(item), item).toBe(true);
      expect(isHealItem(item), item).toBe(false);
    }
  });
  it('knows nothing else', () => {
    for (const item of ['Items.Food_Test', 'Items.FirstAid', 'Items.Bonesaw', 'rp:Items.GrenadeFragRegular', 'cash', '']) {
      expect(isHealItem(item), item).toBe(false);
      expect(isThrowItem(item), item).toBe(false);
    }
  });
  it('a slot takes only its own type, or nothing', () => {
    expect(fitsQuickSlot('heal', 'Items.FirstAidWhiffV0')).toBe(true);
    expect(fitsQuickSlot('heal', 'Items.GrenadeFragRegular')).toBe(false);
    expect(fitsQuickSlot('throw', 'Items.GrenadeFragRegular')).toBe(true);
    expect(fitsQuickSlot('throw', 'Items.FirstAidWhiffV0')).toBe(false);
    expect(fitsQuickSlot('heal', null)).toBe(true);
    expect(fitsQuickSlot('throw', null)).toBe(true);
  });
  it('reads the stored list: slot 0 is the heal slot, slot 1 the throwable, anything else is ignored', () => {
    expect(normalizeQuick(['Items.FirstAidWhiffV0', 'Items.GrenadeFragRegular', 'Items.Food_Test', null]))
      .toEqual({ heal: 'Items.FirstAidWhiffV0', throw: 'Items.GrenadeFragRegular' });
    expect(normalizeQuick(['Items.GrenadeFragRegular', 'Items.FirstAidWhiffV0'])).toEqual({ heal: null, throw: null });
    expect(normalizeQuick(['Items.Food_Test', null, null, null])).toEqual({ heal: null, throw: null });
    expect(normalizeQuick([])).toEqual({ heal: null, throw: null });
    expect(normalizeQuick(undefined)).toEqual({ heal: null, throw: null });
  });
});
