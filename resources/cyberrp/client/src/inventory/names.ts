import type { MpClient } from '@cybermp/client-types';
import { toGame } from './game';

/**
 * The names the game shows for these items, in the game language, for the RP
 * inventory screen. An item the game cannot name is left out: the page then
 * shows its RP label or its id.
 */
export function itemNames(mp: Pick<MpClient, 'game'>, items: string[]): Record<string, string> {
  const names: Record<string, string> = {};
  for (const item of items) {
    if (item.startsWith('rp:')) continue;
    try {
      const key = mp.game.TweakDBInterface.GetItemRecord(toGame(item)).DisplayName();
      if (typeof key !== 'string' || !key) continue;
      const text = mp.game.GetLocalizedItemNameByCName(key) || mp.game.GetLocalizedText(key);
      if (typeof text === 'string' && text) names[item] = text;
    } catch {
      // unknown record or no localization: the page falls back
    }
  }
  return names;
}
