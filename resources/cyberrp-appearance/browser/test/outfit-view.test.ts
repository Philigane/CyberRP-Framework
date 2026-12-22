import { describe, expect, it } from 'vitest';
import { filterGarments, normalizeSearch, sortGarments, visibleRows, outfitView, type Garment } from '../src/lib/outfit';

const g = (record: string, area: string, name = record): Garment => ({ record, area, name });

describe('outfitView', () => {
  const garments = [g('Items.Shirt1', 'inner_chest'), g('Items.Pants1', 'legs'), g('Items.Shirt2', 'inner_chest'), g('Items.Cap', 'head')];

  it('keeps every area of the wardrobe order, the empty ones included', () => {
    expect(outfitView(garments, []).map((a) => a.area)).toEqual([
      'head',
      'face',
      'outer_chest',
      'inner_chest',
      'legs',
      'feet',
      'outfit',
    ]);
  });

  it('marks the garments V wears and the worn record of the area', () => {
    const chest = outfitView(garments, ['Items.Shirt2'], ['Items.Shirt1']).find(
      (a) => a.area === 'inner_chest',
    );
    expect(chest?.worn).toBe('Items.Shirt1');
    expect(chest?.items.find((i) => i.record === 'Items.Shirt1')?.equipped).toBe(true);
    expect(chest?.items.find((i) => i.record === 'Items.Shirt2')?.equipped).toBe(false);
  });

  it('keeps the order of the garments inside an area', () => {
    const area = outfitView(garments, []).find((a) => a.area === 'inner_chest');
    expect(area?.items.map((i) => i.record)).toEqual(['Items.Shirt1', 'Items.Shirt2']);
  });

  it('marks the None entry active when the area is empty, and only then', () => {
    const view = outfitView(garments, ['Items.Shirt2']);
    expect(view.find((a) => a.area === 'legs')?.noneActive).toBe(true);
    const chest = view.find((a) => a.area === 'inner_chest');
    expect(chest?.noneActive).toBe(false);
    expect(chest?.selected).toBe('Items.Shirt2');
  });

  it('selects at most one garment per area', () => {
    const chest = outfitView(garments, ['Items.Shirt1', 'Items.Shirt2']).find((a) => a.area === 'inner_chest');
    expect(chest?.items.filter((i) => i.selected).map((i) => i.record)).toEqual(['Items.Shirt1']);
    expect(chest?.selected).toBe('Items.Shirt1');
  });

  it('ignores a selected record that is not in the wardrobe', () => {
    const legs = outfitView(garments, ['Items.Ghost']).find((a) => a.area === 'legs');
    expect(legs?.noneActive).toBe(true);
  });

  it('never offers the empty entry without an explicit permission of the server', () => {
    const view = outfitView(garments, []);
    // the server sent garments for the chest, but the contract exposes no
    // permission to empty a slot: the entry is not offered
    expect(view.find((a) => a.area === 'inner_chest')?.canClear).toBe(false);
    // no garment for the feet: nothing to take off there either
    expect(view.find((a) => a.area === 'feet')?.canClear).toBe(false);
    expect(view.find((a) => a.area === 'face')?.canClear).toBe(false);
  });

  it('offers the empty entry only on the slots the server allows to empty', () => {
    const view = outfitView(garments, [], [], ['inner_chest']);
    expect(view.find((a) => a.area === 'inner_chest')?.canClear).toBe(true);
    expect(view.find((a) => a.area === 'legs')?.canClear).toBe(false);
  });
});

describe('wardrobe search and sorting', () => {
  const items = [{ record: 'Items.Z', name: 'Écharpe', selected: true, equipped: false }, { record: 'Items.A', name: 'Bottes', selected: false, equipped: true }];
  it('matches names and record ids without accents or case', () => {
    expect(normalizeSearch('  ÉTÉ  ')).toBe('ete');
    expect(filterGarments(items, 'ECHAR')).toEqual([items[0]]);
    expect(filterGarments(items, 'items.a')).toEqual([items[1]]);
    expect(filterGarments(items, 'absent')).toEqual([]);
    expect(filterGarments(items, ' ')).toEqual(items);
    expect(filterGarments(items, 'items.a ECHAR')).toEqual([]);
    expect(filterGarments([g('Items.X', 'head', 'Renforcé · tête · 005')], 'renforce 005')).toHaveLength(1);
  });
  it('sorts by locale without mutation or losing flags', () => {
    expect(sortGarments(items, 'fr')).toEqual([items[1], items[0]]);
    expect(items[0]!.selected).toBe(true);
    const names = [g('a', 'head', 'ä'), g('z', 'head', 'z')];
    expect(sortGarments(names, 'sv')[0]!.name).toBe('z');
    expect(sortGarments(names, 'de')[0]!.name).toBe('ä');
  });
});

describe('visibleRows', () => {
  const input = { scrollTop: 0, viewport: 300, rowHeight: 100, rows: 400, overscan: 2 };
  it('renders only the viewport and overscan', () => {
    expect(visibleRows(input)).toEqual({ start: 0, end: 5 });
    expect(visibleRows({ ...input, scrollTop: 1050 })).toEqual({ start: 8, end: 16 });
  });
  it('handles empty, short, negative and stale scroll positions', () => {
    expect(visibleRows({ ...input, rows: 0 })).toEqual({ start: 0, end: 0 });
    expect(visibleRows({ ...input, rows: 2 })).toEqual({ start: 0, end: 2 });
    expect(visibleRows({ ...input, scrollTop: -100 })).toEqual({ start: 0, end: 5 });
    expect(visibleRows({ ...input, rows: 10, scrollTop: 99999 })).toEqual({ start: 5, end: 10 });
  });
});
