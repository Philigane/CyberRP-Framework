import { adminItemRecord } from '../../../shared/admin-rp-items';
import type { InventorySource, InvResult, RPPlayer } from '@cyberrp/sdk/types';

export interface AdminGiveDeps {
  inventory: { inventoryInternal: { add(p: RPPlayer, item: string, n: number, opts: undefined, source: InventorySource): InvResult } };
  notice(id: number, message: string): void;
  t(id: number, key: string): string;
}

/** Admin gifts land in the RP inventory (source 'admin'); the mirror then puts them in the game. */
export function createAdminGive(d: AdminGiveDeps) {
  return (actor: RPPlayer, target: RPPlayer, item: string, n: number): true | 'inventoryFull' | 'invalid' => {
    const result = d.inventory.inventoryInternal.add(target, adminItemRecord(item), n, undefined, 'admin');
    if (result.ok) return true;
    const full = result.reason === 'weight';
    d.notice(actor.id, d.t(actor.id, full ? 'inventory.receiverFull' : 'inventory.invalidAction'));
    return full ? 'inventoryFull' : 'invalid';
  };
}
