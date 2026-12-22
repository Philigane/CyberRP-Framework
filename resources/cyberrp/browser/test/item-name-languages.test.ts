import { describe, expect, it } from 'vitest';
import { itemName } from '../src/components/inventory/inventory-screen';
import { uiActions } from '../src/store/ui';

describe('item names in a third language', () => {
  it('fall back to the server default, then English, before the raw id', () => {
    uiActions.setLocale({ locale: 'de', defaultLocale: 'fr', locales: [], texts: {} });
    const view = { catalog: { 'cyberrp:cigarette': { category: 'consumable', labels: { fr: 'Cigarette FR', en: 'Cigarette EN' } } } } as never;
    expect(itemName(view, {}, 'cyberrp:cigarette', 'de')).toBe('Cigarette FR');
    const deView = { catalog: { 'cyberrp:cigarette': { category: 'consumable', labels: { fr: 'a', de: 'Zigarette' } } } } as never;
    expect(itemName(deView, {}, 'cyberrp:cigarette', 'de')).toBe('Zigarette');
  });
});
