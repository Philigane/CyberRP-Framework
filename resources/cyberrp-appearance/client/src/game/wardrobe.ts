import { gamedataEquipmentArea } from '@cybermp/client-types/enums';
import { isNullTdbid } from '../catalog-check';
import { mp } from './mp';
import { describeTdbid, isWornTdbid } from './worn-records';

export type GarmentArea =
  | 'head'
  | 'face'
  | 'outer_chest'
  | 'inner_chest'
  | 'legs'
  | 'feet'
  | 'outfit';

/** Garment slot -> name of the `gamedataEquipmentArea` member. */
export const EQUIPMENT_AREAS: Record<GarmentArea, string> = {
  head: 'Head',
  face: 'Face',
  outer_chest: 'OuterChest',
  inner_chest: 'InnerChest',
  legs: 'Legs',
  feet: 'Feet',
  outfit: 'Outfit',
};

/** The enum value of an area name; logs (never throws) when the name is unknown. */
function resolveArea(name: string): gamedataEquipmentArea | undefined {
  const area = gamedataEquipmentArea[name as keyof typeof gamedataEquipmentArea];
  if (area === undefined) console.error(`[wardrobe] unknown equipment area '${name}'`);
  return area;
}

/** `gameItemID.id` is the hash of the record, shared by every copy of an item. */
type RecordHash = string | number;

export interface ItemIdLike {
  id: RecordHash;
}

export interface ItemLike<I extends ItemIdLike = ItemIdLike> {
  GetID(): I;
}

/**
 * The copy of `record` the player owns. The id of an item carries a random
 * seed, so `gameItemID.FromTDBID(record)` is not the owned copy: the copy is
 * found by its `id`, whatever its seed.
 */
export function findOwnedId<I extends ItemIdLike>(
  items: ItemLike<I>[],
  record: string,
  idOf: (record: string) => RecordHash,
): I | undefined {
  const wanted = idOf(record);
  for (const item of items) {
    const id = item.GetID();
    if (id.id === wanted) return id;
  }
  return undefined;
}

/**
 * The TDBIDs of the items of an area.
 *
 * The game gives a new proxy of an item at every read, so the objects are
 * never compared: only the TDBID the game resolves for them is kept.
 */
export function tdbidsOfArea<I>(ids: readonly I[], getTdbid: (id: I) => string): string[] {
  return ids.map((id) => String(getTdbid(id)));
}

/**
 * The TDBID the game gives to a record: the record is turned into an item id
 * (`gameItemID.FromTDBID`) and the id is turned back into its TDBID
 * (`gameItemID.GetTDBID`). The catalog spelling of the record is never used
 * for the comparison.
 */
export function tdbidOfRecord<I>(
  record: string,
  fromTdbid: (record: string) => I,
  getTdbid: (id: I) => string,
): string {
  return String(getTdbid(fromTdbid(record)));
}

/**
 * The garments of V through the native inventory and `EquipmentSystem`.
 * The native inventory is not kept between sessions: the caller gives a
 * garment before equipping it.
 */
export class Wardrobe {
  private ownedId(record: string) {
    const player = mp.game.GetPlayerObject();
    const [, items] = mp.game.ScriptGameInstance.GetTransactionSystem().GetItemList(player);
    return findOwnedId(items ?? [], record, (r) => mp.game.gameItemID.FromTDBID(r).id);
  }

  private equipmentSystem() {
    return mp.game.ScriptGameInstance.GetScriptableSystemsContainer().Get('EquipmentSystem');
  }

  owns(record: string): boolean {
    return this.ownedId(record) !== undefined;
  }

  /** Adds the garment to the inventory unless it is already owned. */
  give(record: string): void {
    if (this.owns(record)) {
      console.log(`[wardrobe] give ${record}: already owned, nothing added`);
      return;
    }
    mp.game.AddToInventory(record, 1);
    console.log(`[wardrobe] give ${record}: added to the inventory`);
  }

  /**
   * Equips a garment. When no owned copy is found (the copy may not show
   * yet, or the ids may not compare), the game's own helper equips it by
   * record and adds it if needed.
   */
  equip(record: string): boolean {
    const itemID = this.ownedId(record);
    if (!itemID) {
      try {
        mp.game.RPGManager.ForceEquipItemOnPlayer(mp.game.GetPlayerObject(), record, true);
        console.log(`[wardrobe] equip ${record}: no owned copy yet, forced by record`);
        return true;
      } catch (error) {
        console.error(`[wardrobe] equip of ${record} by record failed: ${String(error)}`);
        return false;
      }
    }
    const request = new mp.game.GameplayEquipRequest();
    request.owner = mp.game.GetPlayerObject();
    request.itemID = itemID;
    request.addToInventory = false;
    this.equipmentSystem().QueueRequest(request);
    console.log(`[wardrobe] equip ${record}: equip request queued on the owned copy`);
    return true;
  }

  /** Takes off whatever V wears in every garment area. */
  unequipAll(): void {
    for (const area of Object.keys(EQUIPMENT_AREAS) as GarmentArea[]) this.unequipArea(area);
  }

  /** Takes off whatever V wears in one garment area. */
  unequipArea(area: GarmentArea): void {
    const name = EQUIPMENT_AREAS[area];
    const areaType = resolveArea(name);
    if (areaType === undefined) return;
    const owner = mp.game.GetPlayerObject();
    try {
      const request = new mp.game.UnequipRequest();
      request.owner = owner;
      request.areaType = areaType;
      request.slotIndex = 0;
      this.equipmentSystem().QueueRequest(request);
    } catch {
      // Fallback: the static helper of the game builds the same request.
      // One failing area must never skip the remaining ones.
      try {
        mp.game.EquipmentSystem.RequestUnequipItem(owner, areaType, 0);
      } catch (error) {
        console.error(`[wardrobe] unequip of area ${name} failed: ${String(error)}`);
      }
    }
  }

  /** Removes the owned copy of the garment from the inventory. */
  remove(record: string): void {
    const itemID = this.ownedId(record);
    if (!itemID) {
      console.log(`[wardrobe] remove ${record}: no owned copy, nothing removed`);
      return;
    }
    mp.game.ScriptGameInstance.GetTransactionSystem().RemoveItem(
      mp.game.GetPlayerObject(),
      itemID,
      1,
    );
    console.log(`[wardrobe] remove ${record}: removed from the inventory`);
  }

  /** What the game sees of a garment: owned copy, id type, worn items of its area. */
  diagnose(record: string): string {
    const parts: string[] = [];
    const tryPart = (label: string, read: () => unknown) => {
      try {
        parts.push(`${label}: ${String(read())}`);
      } catch (error) {
        parts.push(`${label}: error ${String(error)}`);
      }
    };
    const player = mp.game.GetPlayerObject();
    const queried = mp.game.gameItemID.FromTDBID(record);
    tryPart('id type', () => typeof queried.id);
    tryPart('id', () => JSON.stringify(queried.id));
    tryPart('tdbid', () => this.recordTdbid(record));
    tryPart('items', () => mp.game.ScriptGameInstance.GetTransactionSystem().GetItemList(player)[1]?.length);
    tryPart('owned copy', () => this.ownedId(record) !== undefined);
    tryPart('has (by record)', () => mp.game.ScriptGameInstance.GetTransactionSystem().HasItem(player, queried));
    tryPart('area worn', () => {
      const area = mp.game.EquipmentSystem.GetEquipAreaType(queried);
      return mp.game.EquipmentSystem.GetItemsInArea(player, area)
        .map((id) => JSON.stringify(mp.game.gameItemID.GetTDBID(id)))
        .join(',');
    });
    return parts.join(', ');
  }

  /** Whether the game knows the record name (an unknown name hashes to an empty id). */
  isKnown(record: string): boolean {
    return !isNullTdbid(mp.game.gameItemID.FromTDBID(record).id);
  }

  /**
   * The TDBIDs the game lists in the area of `record`.
   *
   * The equipment system lists the items of an area by their id; `GetTDBID`
   * turns that id back into the TDBID of the item (the record the game knows
   * it by). The ids are never compared to each other: the game gives a new
   * proxy at every read.
   */
  private wornTdbids(record: string): string[] {
    const player = mp.game.GetPlayerObject();
    const queried = mp.game.gameItemID.FromTDBID(record);
    const area = mp.game.EquipmentSystem.GetEquipAreaType(queried);
    const ids = mp.game.EquipmentSystem.GetItemsInArea(player, area) || [];
    return tdbidsOfArea(ids, (id) => mp.game.gameItemID.GetTDBID(id));
  }

  /**
   * The TDBID the game gives to the record.
   *
   * The catalog and the game may not spell a record the same way, so the
   * comparison of the worn state uses the spelling of the game.
   */
  private recordTdbid(record: string): string {
    return tdbidOfRecord(
      record,
      (r) => mp.game.gameItemID.FromTDBID(r),
      (id) => mp.game.gameItemID.GetTDBID(id),
    );
  }

  equippedFrom(records: string[]): string[] {
    const player = mp.game.GetPlayerObject();
    if (!player) return [];
    const wore = new Set<string>();
    for (const name of Object.values(EQUIPMENT_AREAS)) {
      const area = resolveArea(name);
      if (area === undefined) continue;
      const ids = mp.game.EquipmentSystem.GetItemsInArea(player, area) || [];
      for (const id of tdbidsOfArea(ids, (value) => mp.game.gameItemID.GetTDBID(value))) wore.add(id);
    }
    return records.filter((record) => wore.has(this.recordTdbid(record)));
  }

  /**
   * The name the game itself gives to the record (its own id).
   *
   * A diagnostic only: it is never compared with the worn state, and it never
   * makes the unknown id of a record the game does not know match.
   */
  private canonicalName(record: string): string {
    return String(mp.game.gameItemID.FromTDBID(record).id);
  }

  /**
   * Whether V wears the garment.
   *
   * The game's own `IsEquipped` answers false for a garment that is worn (the
   * copy of the item it is given is not the one on the player), so the area
   * is read instead: what the game lists in the area of the record is what V
   * wears, and the ids of the area are compared by their TDBID.
   */
  isEquipped(record: string, trace = false): boolean {
    try {
      const worn = this.wornTdbids(record);
      const tdbid = this.recordTdbid(record);
      const yes = isWornTdbid(worn, tdbid);
      if (trace) {
        const canonical = this.canonicalName(record);
        console.log(
          `[wardrobe] worn state of ${describeTdbid(record, tdbid, canonical)}, area holds [${worn.join(', ') || 'none'}] -> ${yes}`,
        );
      }
      return yes;
    } catch (error) {
      console.error(`[wardrobe] reading the worn state of ${record} failed: ${String(error)}`);
      return false;
    }
  }
}
