/** The two fixed quick slots: one for healing charges, one for throwables. */
export type QuickSlot = 'heal' | 'throw';
export interface Quick { heal: string | null; throw: string | null }

/** Charge healing items of the game: inhalers (FirstAidWhiff) and injectors (BonesMcCoy), every variant. */
export const isHealItem = (item: string) => /^Items\.(?:FirstAidWhiff|BonesMcCoy)/.test(item);
/** Grenades of the game, every variant. */
export const isThrowItem = (item: string) => /^Items\.Grenade/.test(item);

/** Whether `item` may sit in `slot`; an empty slot always fits. */
export function fitsQuickSlot(slot: QuickSlot, item: string | null): boolean {
  if (item === null) return true;
  return slot === 'heal' ? isHealItem(item) : isThrowItem(item);
}
export const emptyQuick = (): Quick => ({ heal: null, throw: null });

/**
 * Reads the stored list: index 0 is the heal slot, index 1 the throwable slot. An item of the wrong
 * type for its slot is ignored, as are the older slots beyond the second.
 */
export function normalizeQuick(stored: readonly (string | null)[] | undefined): Quick {
  const heal = stored?.[0] ?? null;
  const thrown = stored?.[1] ?? null;
  return { heal: fitsQuickSlot('heal', heal) ? heal : null, throw: fitsQuickSlot('throw', thrown) ? thrown : null };
}
/** The list stored in `character_quickslots.slots`. */
export const storedQuick = (quick: Quick): (string | null)[] => [quick.heal, quick.throw];
