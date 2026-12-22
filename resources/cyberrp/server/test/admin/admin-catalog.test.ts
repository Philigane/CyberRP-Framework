import { describe, expect, it } from 'vitest';
import adminCatalog from '../../../shared/admin-catalog.json';
import inventoryCatalog from '../../../shared/inventory-catalog.json';
import { createCatalog } from '../../src/inventory/catalog';

import legacyVehicles from '../../../../../tools/item-icons/vehicle-legacy.json';

const cfg = { defaultItemWeight: 0.5, moneyWeightPerUnit: 0.0001 };
const categories = [
  'melee', 'blades', 'handguns', 'smgs', 'rifles', 'shotguns', 'snipers', 'heavy',
  'grenades', 'consumables', 'headwear', 'eyewear', 'jackets', 'shirts', 'legwear',
  'footwear', 'outfits', 'implants', 'mods', 'crafting', 'junk', 'misc',
];
const weaponCategories = ['melee', 'blades', 'handguns', 'smgs', 'rifles', 'shotguns', 'snipers', 'heavy'];
const clothingAreas: Record<string, string> = {
  headwear: 'head',
  eyewear: 'face',
  jackets: 'outer_chest',
  shirts: 'inner_chest',
  legwear: 'legs',
  footwear: 'feet',
  outfits: 'outfit',
};

describe('admin catalog', () => {
  it('has unique item ids, non-empty names, and supported categories', () => {
    const ids = new Set<string>();
    for (const item of adminCatalog.items) {
      expect(ids.has(item.id), item.id).toBe(false);
      ids.add(item.id);
      expect(item.name.trim(), item.id).not.toBe('');
      expect(categories, item.id).toContain(item.category);
    }
  });

  it('resolves weapons, consumables, and clothing with their equipment areas', () => {
    const catalog = createCatalog(inventoryCatalog, cfg);
    for (const item of adminCatalog.items) {
      const def = catalog.get('Items.' + item.id);
      if (weaponCategories.includes(item.category)) {
        expect(def, item.id).toMatchObject({ category: 'weapon' });
      } else if (['grenades', 'consumables'].includes(item.category)) {
        expect(def, item.id).toMatchObject({ category: 'consumable' });
      } else if (Object.hasOwn(clothingAreas, item.category)) {
        expect(def, item.id).toMatchObject({ category: 'clothing', area: clothingAreas[item.category] });
      }
    }
  });

  it('contains the default knife, machete, hammer, and baseball bat', () => {
    const ids = adminCatalog.items.map((item) => item.id);
    for (const id of ['Preset_Knife_Default', 'Preset_Machete_Default', 'Preset_Hammer_Default', 'Preset_Baseball_Bat_Default']) {
      expect(ids).toContain(id);
    }
  });
});

it('contains the complete vehicle catalog, unique ids, six supported categories and all legacy entries', () => {
  expect(adminCatalog.vehicles.length).toBeGreaterThan(200);
  const dlc = adminCatalog.vehicles.filter(v => 'dlc' in v);
  expect(dlc.length).toBeGreaterThan(50);
  expect(dlc.every(v => 'dlc' in v && v.dlc === true)).toBe(true);
  expect(new Set(adminCatalog.vehicles.map(v => v.id)).size).toBe(adminCatalog.vehicles.length);
  for (const vehicle of adminCatalog.vehicles) {
    expect(['sport', 'street', 'offroad', 'bikes', 'utility', 'service']).toContain(vehicle.category);
  }
  for (const vehicle of legacyVehicles) expect(adminCatalog.vehicles).toContainEqual(vehicle);
});
