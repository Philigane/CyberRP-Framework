import catalog from '../../shared/admin-catalog.json';
import { describe, expect, it } from 'vitest';
import {
  filterCatalog, filterCatalogGroups, indexCatalog, indexCatalogGroups, itemCategoryGroup, itemCategoryGroups,
} from '../src/components/admin-catalog-filter';

const entries = [
  { id: 'Preset_Knife_Default', name: 'Lame émoussée', category: 'blades' },
  { id: 'Preset_Pistol_Default', name: 'Pistolet', category: 'handguns' },
  { id: 'Preset_Katana_Default', name: 'Lame affûtée', category: 'blades' },
];
const index = indexCatalog(entries);
const largeIndex = indexCatalog(Array.from({ length: 6000 }, (_, i) => ({
  id: 'Item_' + i, name: 'Item ' + i, category: i < 61 ? 'small' : 'large',
})));

describe('admin catalog filtering and pagination', () => {
  it('filters by category and preserves catalog order', () => {
    expect(filterCatalog(index, 'blades', '', 1).entries).toEqual([entries[0], entries[2]]);
    expect(filterCatalog(index, '', '', 1).entries).toEqual(entries);
  });

  it('matches names without case or accents, including decomposed accents', () => {
    expect(filterCatalog(index, '', '  LAME EMOUSSEE  ', 1).entries).toEqual([entries[0]]);
    expect(filterCatalog(index, '', 'lame AFFÛTÉE', 1).entries).toEqual([entries[2]]);
    expect(filterCatalog(index, '', 'e\u0301mousse\u0301e', 1).entries).toEqual([entries[0]]);
  });

  it('searches French names without case or accents alongside English names and ids', () => {
    const bilingual = { id: 'Preset_Sword_Default', name: 'Sharp sword', nameFr: 'Épée affûtée' };
    const bilingualIndex = indexCatalog([bilingual]);
    for (const query of ['  EPEE AFFUTEE  ', 'e\u0301pe\u0301e', 'SHARP SWORD', 'SWORD_DEFAULT']) {
      expect(filterCatalog(bilingualIndex, '', query, 1).entries).toEqual([bilingual]);
    }
  });

  it('searches ids and combines the search with the category', () => {
    expect(filterCatalog(index, '', 'KNIFE_DEFAULT', 1).entries).toEqual([entries[0]]);
    expect(filterCatalog(index, 'handguns', 'knife', 1).entries).toEqual([]);
  });

  it('paginates 6000 entries in pages of 60 without overlap', () => {
    const first = filterCatalog(largeIndex, '', '', 1);
    const second = filterCatalog(largeIndex, '', '', 2);
    expect(first).toMatchObject({ page: 1, pageCount: 100, total: 6000 });
    expect(first.entries).toHaveLength(60);
    expect(first.entries[59]?.id).toBe('Item_59');
    expect(second.entries).toHaveLength(60);
    expect(second.entries[0]?.id).toBe('Item_60');
  });

  it('counts filtered pages and keeps the final partial page', () => {
    const result = filterCatalog(largeIndex, 'small', '', 2);
    expect(result).toMatchObject({ page: 2, pageCount: 2, total: 61 });
    expect(result.entries.map((entry) => entry.id)).toEqual(['Item_60']);
    expect(filterCatalog(index, '', 'pistol', 1)).toMatchObject({ pageCount: 1, total: 1 });
  });

  it('clamps pages to the available range', () => {
    expect(filterCatalog(largeIndex, '', '', -4).page).toBe(1);
    expect(filterCatalog(largeIndex, '', '', 0).page).toBe(1);
    expect(filterCatalog(largeIndex, '', '', 200).page).toBe(100);
    expect(filterCatalog(largeIndex, 'small', '', 100).page).toBe(2);
    expect(filterCatalog(largeIndex, '', '', 2.8).page).toBe(2);
    expect(filterCatalog(largeIndex, '', '', Number.NaN).page).toBe(1);
  });

  it('returns an empty first page when there are no results', () => {
    expect(filterCatalog(index, '', 'missing', 5)).toEqual({ entries: [], page: 1, pageCount: 1, total: 0 });
    expect(filterCatalog(indexCatalog([]), '', '', 1)).toEqual({ entries: [], page: 1, pageCount: 1, total: 0 });
  });
});


describe('item category groups', () => {
  const categories = ['ammo', 'melee', 'blades', 'handguns', 'smgs', 'rifles', 'shotguns', 'snipers', 'heavy',
    'grenades', 'consumables', 'headwear', 'eyewear', 'jackets', 'shirts', 'legwear', 'footwear',
    'outfits', 'implants', 'mods', 'crafting', 'junk', 'misc'];
  const items = categories.map((category) => ({ id: category, name: category, category }));
  const groupedIndex = indexCatalog(items);

  it('covers every category exactly once in the specified group order', () => {
    const mapped = itemCategoryGroups.flatMap((group) => [...group.categories]);
    expect([...mapped].sort()).toEqual([...categories].sort());
    expect(new Set(mapped).size).toBe(categories.length);
    expect(itemCategoryGroups.map((group) => group.id)).toEqual([
      'armor', 'firearms', 'melee', 'ammo', 'grenades', 'consumables', 'implants', 'mods', 'crafting', 'junk', 'misc',
    ]);
    for (const group of itemCategoryGroups) {
      for (const category of group.categories) expect(itemCategoryGroup(category)).toBe(group.id);
    }
  });

  it('filters every group and each subcategory while preserving catalog order', () => {
    for (const group of itemCategoryGroups) {
      const expected = items.filter((entry) => group.categories.some((category) => category === entry.category));
      expect(filterCatalog(groupedIndex, { group: group.id, subcategory: '' }, '', 1).entries).toEqual(expected);
      for (const category of group.categories) {
        expect(filterCatalog(groupedIndex, { group: group.id, subcategory: category }, '', 1).entries)
          .toEqual(items.filter((entry) => entry.category === category));
      }
    }
    expect(filterCatalog(groupedIndex, { group: '', subcategory: '' }, '', 1).entries).toEqual(items);
    expect(filterCatalog(groupedIndex, { group: 'armor', subcategory: 'blades' }, '', 1).entries).toEqual([]);
  });

  it('puts unknown and absent categories in misc', () => {
    const extras = [{ id: 'unknown', name: 'Unknown', category: 'future' }, { id: 'absent', name: 'Absent' }];
    expect(itemCategoryGroup('future')).toBe('misc');
    expect(itemCategoryGroup(undefined)).toBe('misc');
    expect(filterCatalog(indexCatalog([...items, ...extras]), { group: 'misc', subcategory: '' }, '', 1).entries)
      .toEqual([items.find((entry) => entry.category === 'misc'), ...extras]);
  });

  it('combines grouped filtering with accent-insensitive search and 60-item pages', () => {
    const many = indexCatalog(Array.from({ length: 61 }, (_, i) => ({ id: String(i), name: 'Épée', category: i % 2 ? 'blades' : 'melee' })));
    expect(filterCatalog(many, { group: 'melee', subcategory: '' }, ' EPEE ', 2))
      .toMatchObject({ page: 2, pageCount: 2, total: 61, entries: [{ id: '60' }] });
  });
});

it('finds police vehicles in the generated catalog', () => {
  expect(filterCatalog(indexCatalog(catalog.vehicles), '', 'police', 1).total).toBeGreaterThan(0);
});

describe('variant group filtering', () => {
  const groups = [
    { key: 'bat', variants: [
      { id: 'Bat_Default', name: 'Bat · Default', category: 'melee' },
      { id: 'Bat_Neon', name: 'Bat · Neon', category: 'melee' },
    ] },
    { key: 'pistol', variants: [{ id: 'Pistol', name: 'Pistol', category: 'handguns' }] },
  ];
  const index = indexCatalogGroups(groups);

  it('keeps a group when one of its variants matches and reports that variant', () => {
    expect(filterCatalogGroups(index, '', 'neon', 1)).toEqual({
      entries: [{ group: groups[0], match: groups[0]!.variants[1] }], page: 1, pageCount: 1, total: 1,
    });
    expect(filterCatalogGroups(index, '', '', 1).entries.map((hit) => hit.match.id)).toEqual(['Bat_Default', 'Pistol']);
  });

  it('needs the category and the search to match the same variant', () => {
    expect(filterCatalogGroups(index, 'handguns', 'neon', 1).total).toBe(0);
    expect(filterCatalogGroups(index, { group: 'melee', subcategory: '' }, '', 1).entries.map((hit) => hit.group.key)).toEqual(['bat']);
  });
});
