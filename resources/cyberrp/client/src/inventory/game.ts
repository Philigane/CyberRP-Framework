import { isKeptRecord } from './filter';
import type { MpClient } from '@cybermp/client-types';
import type { gameItemData, gameItemID } from '@cybermp/client-types/game';
import { gamedataEquipmentArea, gamedataItemType, gamedataStatPoolType } from '@cybermp/client-types/enums';
import { applyRecordEffects, describeHelper, nativeUse, type NativeUse } from './consumable-effects';
import type { ChargePool } from './charges';
import { partsToInstall, isFixedPartFailure, type Part } from './parts';

/**
 * Everything the RP inventory does to the native inventory goes through here.
 * Item names on this side are RP names (the mirror's); `toGame` / `toRp` convert the few
 * records the game spells differently (ammunition: seen as `Ammo.*` in the spike logs).
 */
const AMMO: Record<string, string> = {
  'Items.HandgunAmmo': 'Ammo.HandgunAmmo',
  'Items.RifleAmmo': 'Ammo.RifleAmmo',
  'Items.ShotgunAmmo': 'Ammo.ShotgunAmmo',
  'Items.SniperAmmo': 'Ammo.SniperRifleAmmo',
};
const AMMO_BACK = Object.fromEntries(Object.entries(AMMO).map(([rp, game]) => [game, rp]));
export const toGame = (item: string) => AMMO[item] ?? item;
export const toRp = (record: string) => AMMO_BACK[record] ?? record;

/** What emptying keeps: fists, cyberware, the body and the heads. Explicit by design. */
const KEEP_TYPES = new Set<number>([gamedataItemType.Wea_Fists, gamedataItemType.Cyb_Ability,
  gamedataItemType.Cyb_HealingAbility, gamedataItemType.Cyb_Launcher, gamedataItemType.Cyb_MantisBlades,
  gamedataItemType.Cyb_NanoWires, gamedataItemType.Cyb_StrongArms]);
/** Always removed on emptying: the game gives its own inhaler back at spawn; the RP one returns through the heal quick slot (mirror). */
const ALWAYS_REMOVE = 'Items.FirstAidWhiffV0';

export const AREAS: Record<string, gamedataEquipmentArea> = {
  head: gamedataEquipmentArea.Head, face: gamedataEquipmentArea.Face,
  outer_chest: gamedataEquipmentArea.OuterChest, inner_chest: gamedataEquipmentArea.InnerChest,
  legs: gamedataEquipmentArea.Legs, feet: gamedataEquipmentArea.Feet, outfit: gamedataEquipmentArea.Outfit,
};

export interface Hooks {
  /** Registered before every addition this adapter makes. */
  beforeAdd(record: string, n: number): void;
  /** Registered before every removal this adapter makes. */
  beforeRemove(record: string, n: number): void;
}

export function createGameInventory(mp: MpClient, hooks: Hooks) {
  const game = mp.game;
  const player = () => game.GetPlayerObject();
  const transactions = () => game.ScriptGameInstance.GetTransactionSystem();
  const equipment = () => game.ScriptGameInstance.GetScriptableSystemsContainer().Get('EquipmentSystem');
  const modification = () => game.ScriptGameInstance.GetScriptableSystemsContainer().Get('ItemModificationSystem');
  const json = (value: unknown) => JSON.stringify(value, (_k, v) => typeof v === 'bigint' ? String(v) : v);
  /** A TweakDBID serializes to its record name (Round 2 of the spike). */
  const recordName = (tdbid: unknown): string => {
    try { const text = JSON.parse(json(tdbid)); return typeof text === 'string' ? text : String(tdbid); }
    catch { return String(tdbid); }
  };
  const record = (id: gameItemID) => recordName(id.id);
  /** Seed and counter tell weapon copies of one record apart. */
  const key = (id: gameItemID) => json({ id: id.id, rngSeed: id.rngSeed, uniqueCounter: id.uniqueCounter });
  const items = (): gameItemData[] => {
    const [ok, list] = transactions().GetItemList(player());
    if (!ok || !list) throw new Error('GetItemList unavailable (player may not be ready)');
    return list;
  };
  const kept = (data: gameItemData) => {
    const id = data.GetID();
    const name = record(id);
    if (name === ALWAYS_REMOVE) return false;
    if (isKeptRecord(name)) return true;
    try { if (KEEP_TYPES.has(data.GetItemType())) return true; } catch { /* unreadable type: fall through */ }
    try { return game.RPGManager.IsItemCyberware(id); } catch { return false; }
  };
  const quantityOf = (record: string) => items().filter(d => recordName(d.GetID().id) === record)
    .reduce((n, d) => n + d.GetQuantity(), 0);
  const removeId = (id: gameItemID, n: number) => {
    hooks.beforeRemove(record(id), n);
    transactions().RemoveItem(player(), id, n);
  };
  /** Adds `n` of a record and returns the copy that appeared (new id or grown stack). */
  const add = (name: string, n: number): gameItemData | undefined => {
    const before = new Map(items().map(d => [key(d.GetID()), d.GetQuantity()]));
    hooks.beforeAdd(name, n);
    game.AddToInventory(name, n);
    return items().find(d => {
      const old = before.get(key(d.GetID()));
      return record(d.GetID()) === name && (old === undefined || d.GetQuantity() > old);
    });
  };
  const partsOf = (data: gameItemData): Part[] => game.ItemModificationSystem.GetAllSlotsFromItemData(data)
    .filter(p => game.gameItemID.IsValid(p.installedPart))
    .map(p => ({ slot: recordName(p.slotID), item: record(p.installedPart) }));

  return {
    key, record,
    /** Makes the game consume (eat, drink, apply) the first copy of a record in the inventory. */
    consume(rpItem: string) {
      const name = toGame(rpItem);
      const data = items().find(d => record(d.GetID()) === name);
      if (!data) throw new Error('no game copy of ' + name);
      const id = data.GetID();
      const how = nativeUse(game.ItemActionsHelper, id);
      if (!how) throw new Error('no item action helper to consume ' + name);
      const helper = game.ItemActionsHelper as unknown as Record<NativeUse, (...args: unknown[]) => unknown>;
      if (how === 'UseItem') helper.UseItem(player(), id);
      else helper[how](player(), id, true);
      return how;
    },
    /** True when one of the game consume helpers can be called (`ConsumeItem` is missing in some builds). */
    nativeConsume(): boolean {
      const h = game.ItemActionsHelper as unknown as Record<string, unknown> | undefined;
      return ['ConsumeItem', 'EatItem', 'DrinkItem', 'UseItem'].some(k => typeof h?.[k] === 'function');
    },
    /** Applies the status effects of the record consume action to V; returns them. No game copy is needed. */
    applyEffects(rpItem: string): string[] { return applyRecordEffects(game, player(), toGame(rpItem)); },
    /** The property names the helper exposes, for the journal. */
    describeHelper(): string { return describeHelper(game.ItemActionsHelper); },
    /** Puts the heal or grenade charge reserve of V back to its maximum. */
    refillCharges(pool: ChargePool) {
      const type = pool === 'heal' ? gamedataStatPoolType.HealingItemsCharges : gamedataStatPoolType.GrenadesCharges;
      const me = player();
      const id = me.GetEntityID() as unknown as Parameters<ReturnType<typeof game.ScriptGameInstance.GetStatPoolsSystem>['GetStatPoolMaxPointValue']>[0];
      const pools = game.ScriptGameInstance.GetStatPoolsSystem();
      const max = pools.GetStatPoolMaxPointValue(id, type);
      if (!Number.isFinite(max) || max <= 0) throw new Error('no maximum for the ' + pool + ' charges');
      pools.RequestSettingStatPoolValueIgnoreChangeMode(id, type, max, me, false);
    },
    /** Removes everything but the whitelist, the inhaler included. */
    empty() {
      for (const data of items()) if (!kept(data)) removeId(data.GetID(), data.GetQuantity());
    },
    isKept: kept,
    remove: removeId,
    /** Sets a stackable record (ammunition, the quick consumable) by a difference. */
    adjust(rpItem: string, difference: number) {
      const name = toGame(rpItem);
      if (difference > 0) add(name, difference);
      else if (difference < 0) {
        let left = -difference;
        for (const data of items()) {
          if (left <= 0) break;
          if (record(data.GetID()) !== name) continue;
          const n = Math.min(left, data.GetQuantity());
          removeId(data.GetID(), n);
          left -= n;
        }
      }
    },
    /** Adds a weapon copy, forces its quality, installs the parts that differ, puts it on a wheel slot. */
    addWeapon(w: { item: string; quality: string | null; parts: Part[]; slot: string }): gameItemID | undefined {
      const data = add(w.item, 1);
      if (!data) return undefined;
      const id = data.GetID();
      if (w.quality) try { game.RPGManager.ForceItemTier(player(), data, w.quality); } catch (e) { console.error('[inventory] quality', e); }
      for (const part of partsToInstall(partsOf(data), w.parts).install) {
        try {
          const copy = add(part.item, 1);
          if (!copy) continue;
          const installed = modification().InstallItemPart(player(), id, copy.GetID(), part.slot);
          // Fixed parts (Receiver, MagazineEmpty) refuse; never leave the loose copy behind.
          if (isFixedPartFailure(installed) && transactions().HasItem(player(), copy.GetID())) removeId(copy.GetID(), 1);
        } catch (e) { console.error('[inventory] part ' + part.slot, e); }
      }
      const slotIndex = Number(w.slot) - 1;
      if (slotIndex >= 0 && slotIndex <= 2) {
        const request = new game.GameplayEquipRequest();
        request.owner = player();
        request.itemID = id;
        request.slotIndex = slotIndex;
        request.addToInventory = false;
        request.blockUpdateWeaponActiveSlots = true;
        request.forceEquipWeapon = false;
        request.equipToCurrentActiveSlot = false;
        equipment().QueueRequest(request);
      }
      return id;
    },
    /** Adds the garment and wears it. */
    wear(item: string): gameItemID | undefined {
      const data = add(item, 1);
      if (!data) return undefined;
      const request = new game.GameplayEquipRequest();
      request.owner = player();
      request.itemID = data.GetID();
      request.addToInventory = false;
      equipment().QueueRequest(request);
      return data.GetID();
    },
    /** Takes the garment off its area and removes the copy. */
    unwear(id: gameItemID, area: string) {
      const areaType = AREAS[area];
      if (areaType !== undefined) {
        const request = new game.UnequipRequest();
        request.owner = player();
        request.areaType = areaType;
        request.slotIndex = 0;
        equipment().QueueRequest(request);
      }
      if (transactions().HasItem(player(), id)) removeId(id, 1);
    },
    moneyToZero() {
      const money = game.gameItemID.FromTDBID('Items.money');
      const n = transactions().GetItemQuantity(player(), money);
      if (n > 0) removeId(money, n);
    },
    /** The RP area name of a garment, read from the game; undefined when it is not clothing. */
    areaOf(id: gameItemID): string | undefined {
      const area = game.EquipmentSystem.GetEquipAreaType(id);
      return Object.entries(AREAS).find(([, value]) => value === area)?.[0];
    },
    quality(data: gameItemData): string | undefined {
      try { return String(game.gameUIItemsHelper.QualityEnumToName(game.RPGManager.GetItemDataQuality(data))); }
      catch { return undefined; }
    },
    parts(data: gameItemData): Part[] { try { return partsOf(data); } catch { return []; } },
    data(id: gameItemID) { return transactions().GetItemData(player(), id); },
    displayName(data: gameItemData): string {
      try { return game.gameUIItemsHelper.GetItemName(record(data.GetID()), data); } catch { return record(data.GetID()); }
    },
    quantityOf,
  };
}
export type GameInventory = ReturnType<typeof createGameInventory>;
