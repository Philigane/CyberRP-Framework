import { describe, expect, it } from 'vitest';
import json from '../../../shared/inventory-catalog.json';
import { createCatalog, type ItemDef } from '../../src/inventory/catalog';

const cfg = { defaultItemWeight: 0.5, moneyWeightPerUnit: 0.0001 };
const custom: ItemDef = { id: 'res:x', category: 'misc', weight: 1, stackable: true, maxStack: 10 };
describe('catalog', () => {
  it('prefix rule gives the category', () => {
    expect(createCatalog(json, cfg).get('Items.Preset_Lexington_Default')).toMatchObject({ category: 'weapon', stackable: false });
  });
  it('longest prefix wins', () => {
    const catalog = createCatalog({ rules: [
      { prefix: 'Items.A', category: 'misc', weight: 1, stackable: false, maxStack: 1 },
      { prefix: 'Items.Ab', category: 'ammo', weight: 2, stackable: true, maxStack: 999 },
    ], items: {} }, cfg);
    expect(catalog.get('Items.Abc').category).toBe('ammo');
  });
  it('item exception overrides the rule', () => {
    const catalog = createCatalog({ ...json, items: { 'Items.Preset_Test': { weight: 7 } } }, cfg);
    expect(catalog.get('Items.Preset_Test')).toMatchObject({ category: 'weapon', weight: 7 });
  });
  it('unknown game item is misc with defaultItemWeight', () => {
    expect(createCatalog(json, cfg).get('Items.Foo')).toMatchObject({ category: 'misc', weight: 0.5 });
  });
  it('cash weighs moneyWeightPerUnit', () => {
    for (const id of ['cash', 'dirty_cash']) expect(createCatalog(json, cfg).get(id)).toMatchObject({ category: 'money', weight: 0.0001, stackable: true, maxStack: 1e9 });
  });
  it('define refuses Items. ids and ids without owner prefix', () => {
    const catalog = createCatalog(json, cfg);
    expect(() => catalog.define({ ...custom, id: 'Items.X' }, 'res')).toThrow();
    expect(() => catalog.define({ ...custom, id: 'x' }, 'res')).toThrow();
    catalog.define(custom, 'res');
    expect(catalog.get('res:x')).toEqual({ ...custom, owner: 'res' });
  });
  it('unregisterOwner removes defined items', () => {
    const catalog = createCatalog(json, cfg);
    catalog.define(custom, 'res');
    catalog.unregisterOwner('other');
    expect(catalog.get('res:x').owner).toBe('res');
    catalog.unregisterOwner('res');
    expect(catalog.get('res:x').owner).toBeUndefined();
  });
});

it('covers the configured appearance garments with their equipment areas', () => {
  const catalog = createCatalog(json, cfg);
  for (const [id, area] of [
    ['Items.Q000_Corpo_FormalJacket', 'outer_chest'],
    ['Items.Q000_StreetKid_TShirt', 'inner_chest'],
    ['Items.Q000_Nomad_Pants', 'legs'],
    ['Items.Q000_Nomad_Boots', 'feet'],
    ['Items.Hat_01_rich_01', 'head'],
    ['Items.Q005_Johnny_Glasses', 'face'],
    ['Items.Trauma_Team_Outfit', 'outfit'],
  ]) expect(catalog.get(id)).toMatchObject({ category: 'clothing', stackable: false, area });
});

it('treats the drugs and boosters of the admin catalog as consumables', () => {
  const catalog = createCatalog(json, cfg);
  for (const id of ['BlackLaceV1', 'Blackmarket_MemoryBooster', 'Blackmarket_StaminaBooster', 'OxyBooster', 'HealthBooster',
    'StaminaBooster', 'MemoryBooster', 'CarryCapacityBooster']) {
    expect(catalog.get('Items.' + id)).toMatchObject({ category: 'consumable', stackable: true });
  }
});
