import { describe, expect, it, vi } from 'vitest';
import type { RPPlayer } from '@cyberrp/sdk/types';
import { createAdminGive } from '../src/admin/give';

describe('admin give', () => {
  it('adds game records with the Items. prefix and CyberRP items as they are', () => {
    const add = vi.fn(() => ({ ok: true as const }));
    const give = createAdminGive({ inventory: { inventoryInternal: { add } } as never, notice: vi.fn(), t: () => '' });
    const actor = { id: 1 } as RPPlayer, target = { id: 2 } as RPPlayer;
    expect(give(actor, target, 'BlackLaceV1', 2)).toBe(true);
    expect(give(actor, target, 'cyberrp:cigarette', 3)).toBe(true);
    expect(add).toHaveBeenNthCalledWith(1, target, 'Items.BlackLaceV1', 2, undefined, 'admin');
    expect(add).toHaveBeenNthCalledWith(2, target, 'cyberrp:cigarette', 3, undefined, 'admin');
  });

  it('maps a full inventory to inventoryFull and any other refusal to invalid', () => {
    const add = vi.fn()
      .mockReturnValueOnce({ ok: false as const, reason: 'weight' })
      .mockReturnValueOnce({ ok: false as const, reason: 'unknown' });
    const give = createAdminGive({ inventory: { inventoryInternal: { add } } as never, notice: vi.fn(), t: () => '' });
    const actor = { id: 1 } as RPPlayer, target = { id: 2 } as RPPlayer;
    expect(give(actor, target, 'BlackLaceV1', 2)).toBe('inventoryFull');
    expect(give(actor, target, 'BlackLaceV1', 2)).toBe('invalid');
  });
});
