/** The part of the appearance config that names garments. */
export interface GarmentCatalog {
  allGarments?: boolean;
  outfits: Record<string, { record: string }[]>;
  defaultOutfit: Record<string, string[]>;
}

/**
 * Every garment record of the catalog, once, in the order first met. With
 * `allGarments`, the wardrobe also offers every fittable garment, so those are
 * checked too.
 */
export function catalogRecords(config: GarmentCatalog, fittable: readonly string[] = []): string[] {
  const records = new Set<string>();
  for (const garments of Object.values(config.outfits)) for (const g of garments) records.add(g.record);
  for (const list of Object.values(config.defaultOutfit)) for (const r of list) records.add(r);
  if (config.allGarments) for (const record of fittable) records.add(record);
  return [...records];
}

/**
 * Whether a `gameItemID.FromTDBID(record).id` is the id the game gives to a
 * record name it does not know: the hash of an unknown name is empty.
 */
export function isNullTdbid(id: unknown): boolean {
  if (typeof id === 'number') return id === 0;
  return /^<TDBID:0+:0+>$/.test(String(id));
}

/**
 * Logs once which catalog records the game does not know (a garment it
 * cannot give nor equip) and returns them. A check that throws counts the
 * record as unknown.
 */
export function checkCatalog(
  records: string[],
  isKnown: (record: string) => boolean,
  log: (message: string) => void,
): string[] {
  const unknown = records.filter((record) => {
    try {
      return !isKnown(record);
    } catch {
      return true;
    }
  });
  if (unknown.length === 0) {
    log(`CyberRP appearance: garment catalog checked, all ${records.length} records are known to the game`);
  } else {
    log(
      `CyberRP appearance: garment catalog checked, ${unknown.length} of ${records.length} records are unknown to the game: ${unknown.join(', ')}`,
    );
  }
  return unknown;
}
