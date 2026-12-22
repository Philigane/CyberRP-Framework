import type { Wardrobe } from './wardrobe';

export type GarmentPort = Pick<Wardrobe, 'give' | 'equip' | 'isEquipped'>;

export const EQUIP_TRIES = 3;
export const EQUIP_RETRY_MS = 1000;
/** The game applies an equip request on the next frames: the first check is quick. */
export const FIRST_WAIT_MS = 300;

export interface EquipOptions {
  tries?: number;
  retryMs?: number;
  /**
   * Asks for the garment to be added to the inventory (default true). A new
   * copy takes a moment to show, so `owns` is still false right after a give:
   * the caller that already asked for this record passes false.
   */
  give?: boolean;
  /** False once the request is obsolete: no further request is made. */
  isCurrent?: () => boolean;
}

/**
 * Gives (once) then equips a garment. The new copy needs a moment to show in
 * the inventory, so the equip request is repeated (1 s apart, 3 tries at
 * most) until the garment is worn. The first request has no delay. Returns
 * false when the garment is not worn at the end or the request became obsolete.
 */
export async function equipGarment(
  wardrobe: GarmentPort,
  record: string,
  wait: (ms: number) => Promise<void>,
  options: EquipOptions = {},
): Promise<boolean> {
  const { tries = EQUIP_TRIES, retryMs = EQUIP_RETRY_MS, give = true, isCurrent = () => true } = options;
  if (!isCurrent()) return false;
  if (give) wardrobe.give(record);
  for (let attempt = 1; attempt <= tries; attempt++) {
    if (!isCurrent()) return false;
    // Refused while the copy is not in the inventory yet: asked again below.
    const equipped = wardrobe.equip(record);
    // The game queues the request and applies it on the next frames: the
    // first check is quick, the later ones wait longer for a copy that is
    // not in the inventory yet.
    await wait(attempt === 1 ? FIRST_WAIT_MS : retryMs);
    if (!isCurrent()) return false;
    const worn = wardrobe.isEquipped(record, true);
    console.log(
      `[equip] ${record}: try ${attempt}/${tries}, equip asked=${equipped}, worn after the wait=${worn}`,
    );
    if (worn) return true;
  }
  console.log(`[equip] ${record}: not worn after ${tries} tries`);
  return false;
}
