import { describe, expect, it } from 'vitest';
import { itemIcon, readableItemId } from '../src/components/inventory/item-icon';
import { itemTooltip } from '../src/components/inventory/item-tooltip';

describe('item icon', () => {
  it('gives the sheet, column and row of a manifest entry', () => {
    // sheet 0, cell 238: row 14, column 14 on 16 columns.
    const boots = itemIcon('Items.Boots_03_old_01');
    expect(boots).toMatchObject({ kind: 'sheet', cell: 128, col: 14, row: 14, columns: 16 });
    expect(boots?.src).toContain('item-atlas/sheet-0.webp');
    expect(itemIcon('Items.ARSMGLMGMod1_Base')).toMatchObject({ kind: 'sheet', col: 9, row: 6 });
  });
  it('finds the picture of a catalog record and nothing for an unknown one', () => {
    expect(itemIcon('Items.Boots_03_old_01')).toBeTruthy();
    expect(itemIcon('Items.NoSuchRecord')).toBeUndefined();
    expect(itemIcon('rp:burger')).toBeUndefined();
  });
  it('makes a raw record id readable', () => {
    expect(readableItemId('Items.BonesMcCoy70VLLegendaryPlus')).toBe('Bones Mc Coy70 VL Legendary Plus');
    expect(readableItemId('Items.Boots_03_old_01')).toBe('Boots 03 old 01');
    expect(readableItemId('rp:burger')).toBe('burger');
  });
  it('drops a quest prefix and nothing else', () => {
    expect(readableItemId('Items.Q005_Johnny_Glasses')).toBe('Johnny Glasses');
    expect(readableItemId('Items.sq017_spike_trap')).toBe('spike trap');
    expect(readableItemId('Items.mq001a_Some_Thing')).toBe('Some Thing');
    expect(readableItemId('Items.Q005_')).toBe('Q005');
    expect(readableItemId('Items.Quest_Thing')).toBe('Quest Thing');
    expect(readableItemId('Items.Boots_03_old_01')).toBe('Boots 03 old 01');
  });
});

describe('item tooltip', () => {
  const t = (key: string) => ({ 'inventory.quality': 'Qualité', 'inventory.parts': 'Pièces' }[key] ?? key);
  const entry = (quality: string | null, parts: { slot: string; item: string }[]) =>
    ({ id: 1, item: 'Items.Gun', quantity: 1, quality, parts, worn: false, equipSlot: null, metadata: null });
  it('lists the quality and the parts after the name', () => {
    expect(itemTooltip(entry('Rare', [{ slot: 'a', item: 'Items.Scope_01' }, { slot: 'b', item: 'Items.Mod_02' }]), readableItemId, t))
      .toBe('Gun\nQualité : Rare\nPièces : Scope 01, Mod 02');
  });
  it('is only the name for a plain item', () => {
    expect(itemTooltip(entry(null, []), readableItemId, t)).toBe('Gun');
  });
});
