import { mp } from './mp';

/**
 * The name of a garment in the game language, for the wardrobe page. Falls
 * back to the record id when the game gives nothing.
 */
export function localizedGarmentName(record: string): string {
  try {
    const key = mp.game.TweakDBInterface.GetItemRecord(record).DisplayName();
    if (typeof key === 'string' && key) {
      const text =
        mp.game.GetLocalizedItemNameByCName(key) || mp.game.GetLocalizedText(key);
      if (typeof text === 'string' && text) return text;
    }
  } catch {
    // Unknown record or no localization: the id is shown.
  }
  return record;
}
