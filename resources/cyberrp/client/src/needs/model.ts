import type { Needs } from '@cyberrp/sdk/types';
import { NEEDS_VIEW_FIELDS, type NeedsShow, type NeedsView } from '../../../shared/needs';
export const starveTarget = (current: number, fraction: number) => Math.max(0, current - fraction * 100);
export function viewChanged(prev: NeedsView | null, next: NeedsView | null) {
  if (!prev || !next) return prev !== next;
  return (
    NEEDS_VIEW_FIELDS.some((k) => Math.round(prev[k]) !== Math.round(next[k])) ||
    (['hunger', 'thirst', 'cyberpsychosis'] as const).some((k) => prev.show[k] !== next.show[k])
  );
}
export interface ShowLimits { showBelow: number; psychosisShowFrom: number }
/** Hunger and thirst icons appear under `showBelow`, cyberpsychosis from `psychosisShowFrom`; all while revealing. */
export function needsShown(n: Needs, limits: ShowLimits, reveal: boolean): NeedsShow {
  return {
    hunger: reveal || n.hunger < limits.showBelow,
    thirst: reveal || n.thirst < limits.showBelow,
    cyberpsychosis: reveal || n.cyberpsychosis >= limits.psychosisShowFrom,
  };
}
export function hudOptions(base: Record<string, boolean>, needsHud: boolean) {
  return needsHud ? { ...base, healthbar: false, stamina_oxygen: false } : base;
}
