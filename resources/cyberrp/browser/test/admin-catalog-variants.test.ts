import catalog from '../../shared/admin-catalog.json';
import { describe, expect, it } from 'vitest';
import { groupVariants, modelName, variantLabel } from '../src/components/admin-catalog-variants';

const items = groupVariants(catalog.items, 'items');
const vehicles = groupVariants(catalog.vehicles, 'vehicles');
const groupOf = <E extends { id: string }>(groups: { variants: E[] }[], id: string) =>
  groups.find((group) => group.variants.some((variant) => variant.id === id));
const ids = (group: { variants: { id: string }[] } | undefined) => group?.variants.map((variant) => variant.id);

describe('catalog variant groups', () => {
  it('groups the baseball bats by the name before the separator', () => {
    const bat = groupOf(items, 'Preset_Baseball_Bat_Neon');
    expect(bat).toMatchObject({ name: 'Baseball Bat', nameFr: 'Batte de baseball' });
    expect(ids(bat)).toEqual([
      'Preset_Baseball_Bat_Aldecados', 'Preset_Baseball_Bat_Default', 'Preset_Baseball_Bat_Mox',
      'Preset_Baseball_Bat_Neon', 'Preset_Baseball_Bat_Pimp', 'Preset_Baseball_Bat_SixStreet',
      'Preset_Baseball_Bat_TygerClaws', 'Preset_Baseball_Bat_Valentinos', 'Preset_Baseball_Bat_Wraiths',
      'StartingWeaponNomad',
    ]);
    expect(ids(groupOf(items, 'VHard_50_BodyCool_Weapon4'))).toEqual(['VHard_50_BodyCool_Weapon4']);
    expect(groupOf(items, 'VHard_50_BodyCool_Weapon4')?.name).toBe('Baseball Bat x-MOD2');
  });

  it('labels item variants by the part after the separator, vehicles by their full name', () => {
    const neon = catalog.items.find((entry) => entry.id === 'Preset_Baseball_Bat_Neon')!;
    expect(variantLabel(neon, 'items', 'en')).toBe('Baseball Bat Neon');
    const plain = catalog.items.find((entry) => entry.id === 'VHard_50_BodyCool_Weapon4')!;
    expect(variantLabel(plain, 'items', 'fr')).toBe('Batte de baseball x-MOD2');
    const car = catalog.vehicles.find((entry) => entry.id === 'v_sport2_porsche_911turbo_cabrio')!;
    expect(variantLabel(car, 'vehicles', 'en')).toBe('911 Turbo Cabriolet (930)');
  });

  it('groups vehicles by appearance and names the group after the shortest variant', () => {
    const porsche = groupOf(vehicles, 'v_sport2_porsche_911turbo');
    expect(porsche?.name).toBe('911 Turbo');
    expect(ids(porsche)).toEqual(expect.arrayContaining([
      'v_sport2_porsche_911turbo', 'v_sport2_porsche_911turbo_cabrio',
      'v_sport2_porsche_911turbo_player', 'v_sport2_porsche_911turbo_cabrio_player',
    ]));
    const type66 = groupOf(vehicles, 'v_sport2_quadra_type66_base_player');
    expect(ids(type66)).toEqual(expect.arrayContaining([
      'v_sport2_quadra_type66_base_player', 'v_sport2_quadra_type66_02_player', 'v_sport2_quadra_type66_player',
    ]));
    expect(ids(groupOf(vehicles, 'v_sport1_quadra_turbo_player'))).toContain('v_sport1_quadra_turbo_r_player');
  });

  it('groups a model without any appearance by its name', () => {
    const group = groupVariants([
      { id: 'a', name: 'Turbo-R 740 (hackable)' }, { id: 'b', name: 'Turbo-R 740 (PlayerCar)' },
      { id: 'c', name: 'Turbo-R 740 (v sport1)' },
    ], 'vehicles');
    expect(group).toHaveLength(1);
    expect(group[0]).toMatchObject({ name: 'Turbo-R 740' });
    expect(group[0]!.variants).toHaveLength(3);
  });

  it('links vehicles transitively by model name and appearance', () => {
    const group = groupVariants([
      { id: 'a', name: '911 Turbo (930)', appearance: 'porsche_911turbo__basic_johnny' },
      { id: 'b', name: 'Porsche 911 Turbo', appearance: 'porsche_911turbo__basic_johnny' },
      { id: 'c', name: '911 Turbo Cabriolet (930)', appearance: 'porsche_911turbo__basic_cabrio_01' },
    ], 'vehicles');
    expect(group).toHaveLength(1);
    expect(group[0]).toMatchObject({ name: '911 Turbo' });
    expect(group[0]!.variants).toHaveLength(3);
  });

  it('names a group after its most frequent model name', () => {
    const group = groupVariants([
      { id: 'a', name: 'Delamain Cab (default)', appearance: 'cab__x' },
      { id: 'b', name: 'Cortes V5000 Valor (one)', appearance: 'cab__x' },
      { id: 'c', name: 'Cortes V5000 Valor (two)' },
      { id: 'd', name: 'Cortes V5000 Valor (three)' },
    ], 'vehicles');
    expect(group).toHaveLength(1);
    expect(group[0]).toMatchObject({ name: 'Cortes V5000 Valor' });
  });

  it('keeps a lone vehicle as a one-variant group', () => {
    const group = groupVariants([{ id: 'a', name: 'Solo (x)' }, { id: 'b', name: 'Other (y)' }], 'vehicles');
    expect(group.map((entry) => entry.variants.length)).toEqual([1, 1]);
  });

  it('strips the trailing parenthesis from a model name', () => {
    expect(modelName('Cortes V5000 Valor (v standard2 villefort cortes)')).toBe('Cortes V5000 Valor');
    expect(modelName('911 Turbo (930)')).toBe('911 Turbo');
    expect(modelName('Type-66 "BULITT"')).toBe('Type-66 "BULITT"');
  });

  it('collapses the real vehicle catalog to roughly a hundred groups', () => {
    expect(vehicles.length).toBeGreaterThanOrEqual(90);
    expect(vehicles.length).toBeLessThanOrEqual(130);
  });

  it('loses no entry and keeps the catalog order', () => {
    for (const [groups, entries] of [[items, catalog.items], [vehicles, catalog.vehicles]] as const) {
      expect(groups.reduce((sum, group) => sum + group.variants.length, 0)).toBe(entries.length);
      const firsts = groups.map((group) => entries.indexOf(group.variants[0] as never));
      expect(firsts).toEqual([...firsts].sort((a, b) => a - b));
      for (const group of groups) {
        const order = group.variants.map((variant) => entries.indexOf(variant as never));
        expect(order).toEqual([...order].sort((a, b) => a - b));
      }
    }
    expect(items.length).toBeLessThan(catalog.items.length);
    expect(vehicles.length).toBeLessThan(catalog.vehicles.length);
  });
});
