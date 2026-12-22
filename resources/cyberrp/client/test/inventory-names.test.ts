import { describe, expect, it } from 'vitest';
import { itemNames } from '../src/inventory/names';

describe('inventory item names', () => {
  it('reads the localized names, maps ammo records and skips RP and unknown items', () => {
    const asked: string[] = [];
    const mp = { game: {
      TweakDBInterface: { GetItemRecord: (id: string) => {
        asked.push(id);
        if (id === 'Items.Broken') throw new Error('no record');
        return { DisplayName: () => 'LocKey#' + id };
      } },
      GetLocalizedItemNameByCName: (key: string) => key === 'LocKey#Items.TShirt_01' ? 'T-shirt' : '',
      GetLocalizedText: (key: string) => key === 'LocKey#Ammo.HandgunAmmo' ? 'Munitions de pistolet' : '',
    } } as never;
    expect(itemNames(mp, ['Items.TShirt_01', 'Items.HandgunAmmo', 'rp:burger', 'Items.Broken'])).toEqual({
      'Items.TShirt_01': 'T-shirt',
      'Items.HandgunAmmo': 'Munitions de pistolet',
    });
    expect(asked).not.toContain('rp:burger');
  });
});
