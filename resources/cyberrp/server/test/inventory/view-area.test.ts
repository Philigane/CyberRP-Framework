import { expect, it, vi } from 'vitest';
// rpc-core resolves its environment at import time from the global mp object.
vi.hoisted(() => { (globalThis as { mp?: unknown }).mp ??= { isServer: () => true, events: { on() {}, emit() {} } }; });
import { createInventoryRpc } from '../../src/inventory/rpc';
import { viewSchema } from '../../src/inventory/schemas';
import { setup } from './harness';

async function ready() {
  const h = await setup();
  const rpc = createInventoryRpc(h.service, h.config, { mirror: vi.fn(), changed: vi.fn() }, h.world);
  return { ...h, rpc };
}
it('the view gives the clothing area of a worn piece and none for a weapon', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Jacket_Test', 1);
  h.api.of(1).add('Items.Preset_Test', 1);
  const { entries } = h.rpc.view(1);
  expect(entries.find(e => e.item === 'Items.Jacket_Test')?.area).toBe('outer_chest');
  const weapon = entries.find(e => e.item === 'Items.Preset_Test')!;
  expect(weapon.area).toBeUndefined();
  expect('area' in weapon).toBe(false);
});
it('the view schema keeps the area of an entry', async () => {
  const h = await ready();
  h.api.of(1).add('Items.Jacket_Test', 1);
  const view = h.rpc.view(1);
  expect(viewSchema.parse(view).entries[0]?.area).toBe('outer_chest');
});
