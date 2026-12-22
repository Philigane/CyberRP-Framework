import type { InvView } from '../../../../server/src/inventory/schemas';

type Entry = InvView['entries'][number];

export type Filter = 'all' | 'weapons' | 'clothing' | 'consumables' | 'ammo' | 'money' | 'misc';
export const FILTERS: Filter[] = ['all', 'weapons', 'clothing', 'consumables', 'ammo', 'money', 'misc'];

const FILTER_BY_CATEGORY: Record<InvView['catalog'][string]['category'], Exclude<Filter, 'all'>> = {
  weapon: 'weapons', clothing: 'clothing', consumable: 'consumables', ammo: 'ammo', money: 'money', misc: 'misc',
};

/** Filter of a catalog category; an unknown category falls into misc. */
export function filterOf(category: string): Exclude<Filter, 'all'> {
  return Object.hasOwn(FILTER_BY_CATEGORY, category)
    ? FILTER_BY_CATEGORY[category as keyof typeof FILTER_BY_CATEGORY] : 'misc';
}

export function filterEntries(view: InvView, filter: Filter): InvView['entries'] {
  if (filter === 'all') return view.entries;
  return view.entries.filter((e) => filterOf(view.catalog[e.item]?.category ?? 'misc') === filter);
}

export type ArmorSlot = 'head' | 'face' | 'outer_chest' | 'inner_chest' | 'legs' | 'feet';
export const ARMOR_SLOTS: ArmorSlot[] = ['head', 'face', 'outer_chest', 'inner_chest', 'legs', 'feet'];

/** Armor slot of a clothing area; the outfit area shows on the outer chest, an unknown area has no slot. */
export function slotOf(area: string | undefined): ArmorSlot | undefined {
  if (area === 'outfit') return 'outer_chest';
  return ARMOR_SLOTS.find((slot) => slot === area);
}

export function wornBySlot(view: InvView): Record<ArmorSlot, Entry | undefined> {
  const result: Record<ArmorSlot, Entry | undefined> = {
    head: undefined, face: undefined, outer_chest: undefined, inner_chest: undefined, legs: undefined, feet: undefined,
  };
  for (const entry of view.entries) {
    const slot = entry.worn ? slotOf(entry.area) : undefined;
    if (slot && !result[slot]) result[slot] = entry;
  }
  return result;
}

export function weaponsBySlot(view: InvView): [Entry | undefined, Entry | undefined, Entry | undefined] {
  const find = (slot: string) => view.entries.find((e) => e.equipSlot === slot);
  return [find('1'), find('2'), find('3')];
}
