import type { MpClient } from '@cybermp/client-types';
import type { gameItemData, gameItemID, MpClasses } from '@cybermp/client-types/game';

/** What the game tells the inventory; replaced on every install, the hooks themselves stay. */
export interface HookHandlers {
  added(id: gameItemID, data: gameItemData | undefined): void;
  removing(id: gameItemID, difference: number): void;
  equipped(id: gameItemID): void;
  /** A container or a drop pile lost `n` of an item, heading for the player. */
  looted(id: gameItemID, n: number): void;
  /** `source` is the entity id of the drop object the item left, when known. */
  pickedUp(id: gameItemID, source?: string): void;
  consuming(): void;
  /** V healed with a charge item (inhaler, injector): the game never removes those, so this is the count. */
  healing(): void;
  /** V threw a grenade: the game keeps it by charges, so the shot is the count. */
  thrown(): void;
}

// Hooks have no uninstall API: install once per JS realm, swap the handlers instead.
type Session = typeof globalThis & { __cyberrpInventoryHooks?: { handlers: HookHandlers | undefined } };
const session = globalThis as Session;

export function installHooks(mp: MpClient, handlers: HookHandlers, log: (message: string, error?: unknown) => void) {
  if (session.__cyberrpInventoryHooks) { session.__cyberrpInventoryHooks.handlers = handlers; return; }
  const state: { handlers: HookHandlers | undefined } = { handlers };
  session.__cyberrpInventoryHooks = state;
  const game = mp.game;
  const isPlayer = (entity: { GetEntityID(): { hash: unknown } } | undefined) => {
    try { return !!entity && String(entity.GetEntityID().hash) === String(game.GetPlayerObject().GetEntityID().hash); }
    catch { return false; }
  };
  // Generated hook generics only expose instance methods: keep the loose type at this boundary.
  const observe = (className: keyof MpClasses, method: string, body: (h: HookHandlers, self: any, ...args: any[]) => void, after = false) => {
    const where = className + '.' + method;
    try {
      const hook = (after ? game.observeAfter : game.observeBefore) as (
        name: keyof MpClasses, method: string, callback: (self: any, ...args: any[]) => void) => void;
      hook.call(game, className, method, (self, ...args) => {
        const h = state.handlers;
        if (!h) return;
        try { body(h, self, ...args); } catch (e) { log('CyberRP: inventory hook ' + where + ' failed', e); }
      });
    } catch (e) { log('CyberRP: inventory hook ' + where + ' not installed', e); }
  };
  observe('PlayerPuppet', 'OnItemAddedToInventory', (h, _self, evt) => h.added(evt.itemID, evt.itemData), true);
  observe('PlayerPuppet', 'OnItemBeingRemovedFromInventory', (h, _self, evt) => h.removing(evt.itemID, evt.difference));
  observe('PlayerPuppet', 'OnItemEquipped', (h, _self, _slot, id) => h.equipped(id));
  observe('gameLootContainerBase', 'OnItemRemoveddEvent', (h, _self, evt) => h.looted(evt.itemID, -evt.difference));
  observe('gameTransactionSystem', 'TransferItem', (h, _self, _source, target, id, quantity) => {
    if (isPlayer(target)) h.looted(id, quantity);
  });
  // World pickup (Task 1 found no dedicated hook; drop piles are the observed case).
  observe('gameItemDropObject', 'OnItemRemoveddEvent', (h, _self, evt) => h.pickedUp(evt.itemID, String(_self.GetEntityID().hash)));
  observe('ConsumeAction', 'CompleteAction', (h) => h.consuming());
  observe('ConsumeAction', 'RemoveConsumableItem', (h) => h.consuming());
  // Reading `self` throws "Invalid instance" here: the call itself is the signal.
  observe('UseHealChargeAction', 'CompleteAction', (h) => h.healing());
  // Grenades: the shot of V's grenade is the count (the release request never fires); NPCs throw too,
  // so only V's. The release stays hooked: the throw filter drops the second signal of one throw.
  let userFailed = false;
  const thrown = (h: HookHandlers, self: any, where: string) => {
    let mine = false;
    try { mine = isPlayer(self.GetUser()); }
    catch (e) { if (!userFailed) { userFailed = true; log('CyberRP: [grenade] cannot read the thrower (' + where + ')', e); } return; }
    if (mine) { log('CyberRP: [grenade] thrown'); h.thrown(); }
  };
  observe('BaseGrenade', 'OnShoot', (h, self) => thrown(h, self, 'OnShoot'));
  observe('BaseGrenade', 'OnReleaseRequestEvent', (h, self) => thrown(h, self, 'OnReleaseRequestEvent'));
  // Probes: journal only, to settle at the trial which signal fires.
  observe('BaseChargesStatListener', 'OnStatPoolValueChanged', (_h, _self, oldValue, newValue) => {
    if (newValue < oldValue) log('CyberRP: [grenade probe] charges ' + oldValue + ' -> ' + newValue);
  });
  return () => { state.handlers = undefined; };
}
