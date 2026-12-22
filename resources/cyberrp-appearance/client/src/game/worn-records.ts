/**
 * How the worn state is decided.
 *
 * The equipment system lists the items V wears by their id; `gameItemID.GetTDBID`
 * turns such an id back into the TDBID of the item (the record the game knows
 * it by). The worn state is therefore a comparison of **TDBIDs**, never of
 * objects: the game gives a new proxy of an item at every read, so two objects
 * are never the same object even when they are the same item.
 *
 * The TDBID of the record is read from the game itself (the record is turned
 * into an item id, the id is turned back into its TDBID): the catalog writes
 * the record its own way, the game writes it its own way, and only the game's
 * spelling can be compared with what the game lists in the area.
 */

/** The TDBID the game gives to a record it does not know. */
export const UNKNOWN_TDBID = '<TDBID:00000000:00>';

/**
 * Whether the game does not know the TDBID.
 *
 * An unknown record has an empty hash: `<TDBID:00000000:00>`. Such a TDBID
 * never matches anything, so a record the game does not know can never be
 * seen as worn.
 */
export function isUnknownTdbid(tdbid: string): boolean {
  return /^<tdbid:0+:0+>$/i.test(String(tdbid).trim());
}

/**
 * Whether the record is one of the garments the game says are worn.
 *
 * `worn` holds the TDBIDs the game lists in the area of the record
 * (`gameItemID.GetTDBID` of every id of the area), `recordTdbid` the TDBID the
 * game gives to the record. The comparison is exact: two TDBIDs are the same
 * garment when the game says so, and nothing else.
 *
 * This is the decision the game's own `IsEquipped` gets wrong: it answers
 * false for a garment that is worn, because the copy of the item it is given
 * is not the one the player wears. What the equipment system lists in the area
 * of the record is what V wears.
 */
export function isWornTdbid(worn: readonly string[], recordTdbid: string): boolean {
  // The game resolves the record to an unknown TDBID: the garment does not
  // exist, so nothing can wear it.
  if (isUnknownTdbid(recordTdbid)) return false;
  return worn.some((tdbid) => !isUnknownTdbid(tdbid) && tdbid === recordTdbid);
}

/**
 * What the log says of the spellings of the record: the TDBID the game gives
 * to the record and the name the game resolves it to (`FromTDBID(record).id`,
 * a diagnostic only). A difference between the two is the sign of a catalog
 * that does not spell the record the way the game does.
 */
export function describeTdbid(record: string, recordTdbid: string, canonicalName: string): string {
  const differs = recordTdbid !== canonicalName;
  return (
    `record ${record}, tdbid "${recordTdbid}", game name "${canonicalName}"` +
    (differs ? ' (the game spells the record differently)' : '')
  );
}
