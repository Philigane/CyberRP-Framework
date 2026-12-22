import type { MpClient } from '@cybermp/client-types';
import type { gameItemID, gameObject } from '@cybermp/client-types/game';
import type { installInventory } from '../inventory';
import { setClientGlobal } from '../client-meta';

type Prop = { actor: gameObject; id: gameItemID; record: string; slot: string; baseline: number };
export function createProps({ mp, inventory, log, remote }: {
  mp: MpClient;
  remote?: gameObject;
  inventory: ReturnType<typeof installInventory>['props'];
  log(message: string, error?: unknown): void;
}) {
  const tx = () => mp.game.ScriptGameInstance.GetTransactionSystem();
  let current: Prop | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // True while a prop is held in either hand: ITP then never fetches the hand slots (Lua crashes).
  const meta = (record = '') => { if (!remote) setClientGlobal(mp.meta, 'cyberrp:interactionPropRight', record !== ''); };
  meta();
  function drop() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    const prop = current;
    if (!prop) { meta(); return; }
    const slotItem = tx().GetItemInSlot(prop.actor, prop.slot);
    if (slotItem && inventory.key(slotItem.GetItemID()) === inventory.key(prop.id)) {
      if (!tx().RemoveItemFromSlot(prop.actor, prop.slot, true, false, true))
        throw new Error('Held prop detachment refused');
    }
    meta();
    // Never consume a copy that belonged to the player before hold().
    if (tx().GetItemQuantity(prop.actor, prop.id) > prop.baseline) {
      if (!remote) inventory.expectRemove(prop.record);
      let removed = false;
      try { removed = tx().RemoveItem(prop.actor, prop.id, 1); }
      finally { if (!remote && !removed) inventory.cancelRemove(prop.record); }
      if (!removed) throw new Error('Held prop removal refused');
    }
    if (!remote) inventory.own(prop.id, false);
    current = undefined;
  }
  function hold(record: string, slot: string, delayMs = 0) {
    if (!remote && !inventory.ready()) throw new Error('Inventory is not ready');
    if (!/^Items\.[A-Za-z0-9_]+$/.test(record) || !/^AttachmentSlots\.[A-Za-z0-9_]+$/.test(slot) ||
      !Number.isFinite(delayMs) || delayMs < 0) throw new Error('Invalid held prop');
    drop();
    const actor = remote ?? mp.game.GetPlayerObject();
    if (!actor) throw new Error('Player is unavailable');
    if (tx().GetItemInSlot(actor, slot)) throw new Error('Held prop slot is occupied');
    const [listed, before] = tx().GetItemList(actor);
    if (!listed) throw new Error('Inventory listing unavailable');
    const quantities = new Map(before.map(item => [inventory.key(item.GetID()), item.GetQuantity()]));
    const request = mp.game.gameItemID.FromTDBID(record);
    const baseline = tx().GetItemQuantity(actor, request);
    if (!remote) inventory.expectAdd(record);
    let given = false;
    try { given = tx().GiveItem(actor, request, 1); }
    finally { if (!remote && !given) inventory.cancelAdd(record); }
    if (!given) throw new Error('Held prop creation refused');
    const prop: Prop = { actor, id: request, record, slot, baseline };
    current = prop;
    try {
      const [ok, after] = tx().GetItemList(actor);
      const copy = ok ? after.find(item => inventory.record(item.GetID()) === record &&
        item.GetQuantity() > (quantities.get(inventory.key(item.GetID())) ?? 0)) : undefined;
      if (!copy) throw new Error('Held prop copy not found');
      prop.id = copy.GetID();
      prop.baseline = quantities.get(inventory.key(prop.id)) ?? 0;
      if (!remote) inventory.own(prop.id, true);
      const attach = () => {
        if (current !== prop) return;
        timer = undefined;
        if (tx().GetItemInSlot(actor, slot)) throw new Error('Held prop slot became occupied');
        meta(record);
        if (!tx().AddItemToSlot(actor, slot, prop.id, true)) throw new Error('Held prop attachment refused');
      };
      if (!delayMs) attach();
      else timer = setTimeout(() => {
        try { attach(); }
        catch (error) {
          log('CyberRP: held prop attachment failed', error);
          try { drop(); } catch (cleanupError) { log('CyberRP: held prop cleanup failed', cleanupError); }
        }
      }, delayMs);
    } catch (error) { drop(); throw error; }
  }
  return { hold, drop, held: () => current?.record ?? null };
}
