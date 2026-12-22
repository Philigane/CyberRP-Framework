import { expect, it, vi } from 'vitest';
import { createAdminGive } from '../../src/admin/give';
import { setup } from './harness';

it('admin give adds to the RP inventory with source admin', async () => {
  const h = await setup();
  const seen = vi.fn();
  h.emitter.on('inventory:changed', seen);
  const give = createAdminGive({ inventory: h.service, notice: h.notice, t: h.world.t });
  expect(give(h.a, h.b, 'BlackLaceV1', 3)).toBe(true);
  expect(h.api.of(h.b).count('Items.BlackLaceV1')).toBe(3);
  await h.service.drain(h.b.character.id);
  expect(seen).toHaveBeenCalledWith(expect.objectContaining({ source: 'admin' }));
  expect(h.notice).not.toHaveBeenCalled();
});

it('admin give over the receiver weight is refused and reported to the admin', async () => {
  const h = await setup();
  h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: h.config.maxWeight, stackable: false, maxStack: 1 });
  expect(h.api.of(h.b).add('res:heavy', 1).ok).toBe(true);
  const give = createAdminGive({ inventory: h.service, notice: h.notice, t: h.world.t });
  expect(give(h.a, h.b, 'BlackLaceV1', 1)).toBe('inventoryFull');
  expect(h.api.of(h.b).count('Items.BlackLaceV1')).toBe(0);
  expect(h.notice).toHaveBeenCalledWith(h.a.id, 'That player cannot carry this.');
});

it('a refusal stays a refusal when the runtime replaces Error', async () => {
  const native = globalThis.Error;
  function Replaced(this: unknown, message?: string) { return new native(message); }
  Replaced.prototype = native.prototype;
  vi.resetModules();
  vi.stubGlobal('Error', Replaced);
  try {
    const { setup: fresh } = await import('./harness');
    const h = await fresh();
    h.api.defineItem({ id: 'res:heavy', category: 'misc', weight: h.config.maxWeight, stackable: false, maxStack: 1 });
    expect(h.api.of(h.b).add('res:heavy', 1).ok).toBe(true);
    expect(h.api.of(h.b).add('res:heavy', 1)).toEqual({ ok: false, reason: 'weight' });
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});
