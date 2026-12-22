// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { InventoryScreen } from '../src/components/inventory/inventory-screen';
import type { InvView } from '../../server/src/inventory/schemas';

vi.mock('../src/components/inventory/item-icon', () => ({ itemIcon: () => undefined, readableItemId: (s: string) => s }));
afterEach(cleanup);
function show(worn = true, locale: 'fr' | 'en' = 'fr', nearby = false) {
  const base = { quantity: 1, parts: [], quality: null, equipSlot: null };
  const view: InvView = {
    entries: [
      { ...base, id: 1, item: 'Items.Jacket_Test', area: 'outer_chest', worn, metadata: null },
      { ...base, id: 2, item: 'cyberrp:outfit', worn: false, metadata: { name: 'Police',
        garments: [{ item: 'Items.Jacket_Test', area: 'outer_chest', quality: null },
          { item: 'Items.Cap_Test', area: 'head', quality: null }], previous: [] } },
    ],
    weight: 1, max: 60, ground: [], nearby: [{ id: 2, name: 'B' }], quick: { heal: null, throw: null },
    catalog: { 'Items.Jacket_Test': { category: 'clothing' }, 'cyberrp:outfit': { category: 'misc' } },
  };
  if (nearby) view.ground.push({ id: 8, x: 0, y: 0, z: 0, dimension: 0,
    items: [{ ...base, item: 'cyberrp:outfit', metadata: { name: 'Police' } }] });
  const act = vi.fn();
  render(<InventoryScreen view={view} names={{ 'Items.Jacket_Test': 'Veste', 'Items.Cap_Test': 'Casquette' }}
    selected={null} locale={locale} onAction={act} vview={{ allowed: true, on: true }} />);
  return act;
}
it('disables creation with no worn clothing', () => {
  show(false);
  expect(screen.getByRole('button', { name: '+ Tenue' }).hasAttribute('disabled')).toBe(true);
});
it.each([['fr', 'Tenue'], ['en', 'Outfit']] as const)('creates a named shortcut in %s', (locale, label) => {
  const act = show(true, locale);
  fireEvent.click(screen.getByRole('button', { name: '+ ' + label }));
  const input = screen.getByDisplayValue(label);
  fireEvent.change(input, { target: { value: '  Civil  ' } });
  fireEvent.submit(input.closest('form')!);
  expect(act).toHaveBeenCalledWith({ action: 'outfitCreate', name: 'Civil' });
});
it('lists even missing garments, exposes four actions and renames the selected outfit', async () => {
  const act = show();
  const tile = screen.getByText('Police').closest('button')!;
  expect(tile.title).toBe('');
  fireEvent.mouseOver(tile);
  expect((await screen.findByRole('tooltip')).textContent).toContain('Casquette');
  fireEvent.contextMenu(tile);
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(screen.getAllByRole('menuitem').map(e => e.textContent)).toEqual(['Utiliser', 'Renommer', 'Donner (B)', 'Jeter']);
  fireEvent.click(screen.getByText('Renommer'));
  const input = screen.getByDisplayValue('Police');
  fireEvent.change(input, { target: { value: 'Police 2' } });
  fireEvent.submit(input.closest('form')!);
  expect(act).toHaveBeenCalledWith({ action: 'outfitRename', entryId: 2, name: 'Police 2' });
});

it('can pick up a nearby RP shortcut with its remaining garments', () => {
  const act = show(true, 'fr', true);
  fireEvent.click(screen.getByRole('button', { name: 'Ramasser Police' }));
  expect(act).toHaveBeenCalledWith({ action: 'pickupGround', pileId: 8 });
});
