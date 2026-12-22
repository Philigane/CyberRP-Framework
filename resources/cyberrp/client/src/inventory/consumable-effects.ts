import type { MpClient } from '@cybermp/client-types';

type Game = Pick<MpClient['game'], 'TweakDBInterface' | 'StatusEffectHelper'>;
const ACTIONS = new Set(['Consume', 'Eat', 'Drink', 'Use']);

/**
 * `ItemActionsHelper.ConsumeItem` is not callable at runtime, so apply what the item consume
 * action does by itself: each completion effect names a status effect to put on V.
 * Returns the status effects applied; throws when the record has nothing to apply.
 */
export function applyRecordEffects(game: Game, player: Parameters<Game['StatusEffectHelper']['ApplyStatusEffect']>[0], record: string): string[] {
  const item = game.TweakDBInterface.GetItemRecord(record);
  const count = item.GetObjectActionsCount();
  let found = false;
  const applied: string[] = [];
  for (let i = 0; i < count; i++) {
    const action = item.GetObjectActionsItem(i);
    if (!ACTIONS.has(String(action.ActionName()))) continue;
    found = true;
    for (let j = 0; j < action.GetCompletionEffectsCount(); j++) {
      const status = action.GetCompletionEffectsItem(j).StatusEffect();
      if (!status) continue;
      const id = status.GetID();
      game.StatusEffectHelper.ApplyStatusEffect(player, id);
      applied.push(id);
    }
  }
  if (!found) throw new Error('no consume action on ' + record);
  if (applied.length === 0) throw new Error('no effect to apply on ' + record);
  return applied;
}

/** Own and prototype property names of the helper, for the next trial journal. */
export function describeHelper(helper: unknown): string {
  if (helper === undefined || helper === null) return String(helper);
  try {
    const own = Object.getOwnPropertyNames(helper);
    const proto = Object.getPrototypeOf(helper);
    const inherited = proto ? Object.getOwnPropertyNames(proto) : [];
    return `own=[${own.join(',')}] prototype=[${inherited.join(',')}]`;
  } catch (e) { return 'unreadable: ' + String(e); }
}

export type NativeUse = 'ConsumeItem' | 'EatItem' | 'DrinkItem' | 'UseItem';

/**
 * Picks the `ItemActionsHelper` static that makes the game consume this item. Some builds do
 * not expose `ConsumeItem` but do expose `EatItem`, `DrinkItem` and `UseItem`: food goes to eat,
 * drinks to drink, the rest (drugs, boosters) to use. Null when nothing is callable.
 */
export function nativeUse(helper: unknown, itemID: unknown): NativeUse | null {
  const h = (helper ?? {}) as Record<string, unknown>;
  const callable = (name: string) => typeof h[name] === 'function';
  const has = (getter: string) => {
    if (!callable(getter)) return false;
    try { return !!(h[getter] as (id: unknown) => unknown)(itemID); } catch { return false; }
  };
  if (callable('ConsumeItem')) return 'ConsumeItem';
  if (callable('EatItem') && has('GetEatAction')) return 'EatItem';
  if (callable('DrinkItem') && has('GetDrinkAction')) return 'DrinkItem';
  if (callable('UseItem')) return 'UseItem';
  return null;
}
