import { describe, expect, it } from 'vitest';
import type { InvView } from '../../server/src/inventory/schemas';
import { filterEntries, filterOf, slotOf, weaponsBySlot, wornBySlot } from '../src/components/inventory/layout';

type Entry = InvView['entries'][number];
const entry = (over: Partial<Entry> & Pick<Entry, 'id' | 'item'>): Entry =>
  ({ quantity: 1, quality: null, parts: [], worn: false, equipSlot: null, metadata: null, ...over });

const view: InvView = {
  entries: [
    entry({ id: 1, item: 'Items.Gun', equipSlot: '2' }),
    entry({ id: 2, item: 'Items.Jacket', worn: true, area: 'outfit' }),
    entry({ id: 3, item: 'Items.Jacket2', worn: false, area: 'outfit' }),
    entry({ id: 4, item: 'Items.Weird', worn: true, area: 'xyz' }),
    entry({ id: 5, item: 'rp:burger' }),
  ],
  weight: 0, max: 60, quick: { heal: null, throw: null }, ground: [], nearby: [],
  catalog: {
    'Items.Gun': { category: 'weapon' },
    'Items.Jacket': { category: 'clothing' },
    'Items.Jacket2': { category: 'clothing' },
    'Items.Weird': { category: 'clothing' },
    'rp:burger': { category: 'consumable' },
  },
};

describe('inventory layout helpers', () => {
  it('filters entries by category', () => {
    expect(filterEntries(view, 'weapons').map((e) => e.id)).toEqual([1]);
    expect(filterEntries(view, 'all')).toHaveLength(5);
  });

  it('maps catalog categories to filters, unknown to misc', () => {
    expect(filterOf('weapon')).toBe('weapons');
    expect(filterOf('whatever')).toBe('misc');
  });

  it('maps clothing areas to armor slots', () => {
    expect(slotOf('outfit')).toBe('outer_chest');
    expect(slotOf('xyz')).toBeUndefined();
    expect(slotOf(undefined)).toBeUndefined();
  });

  it('places worn pieces by slot and ignores unworn or unknown-area ones', () => {
    const worn = wornBySlot(view);
    expect(worn.outer_chest?.id).toBe(2);
    expect(Object.values(worn).filter(Boolean)).toHaveLength(1);
    expect(filterEntries(view, 'all').some((e) => e.id === 4)).toBe(true);
  });

  it('places weapons by equip slot', () => {
    const w = weaponsBySlot(view);
    expect(w[1]?.id).toBe(1);
    expect(w[0]).toBeUndefined();
    expect(w[2]).toBeUndefined();
  });
});
