import { describe, expect, it, vi } from 'vitest';

// A manifest that knows nothing: the freeroam catalog image is the fallback.
vi.mock('../src/generated/item-icons.json', () => ({ default: { version: 2, base: 'item-atlas/', cell: 128, columns: 16, sheets: [], icons: {} } }));

describe('item icon without a manifest entry', () => {
  it('keeps the freeroam image, and gives nothing for an unknown item', async () => {
    const { itemIcon } = await import('../src/components/inventory/item-icon');
    const found = itemIcon('Items.Boots_03_old_01');
    expect(found?.kind).toBe('url');
    expect(found?.src).toBeTruthy();
    expect(found?.src).not.toContain('item-atlas/');
    expect(itemIcon('Items.NoSuchRecord')).toBeUndefined();
  });
});
