import { gamedataStatType as Stat } from '@cybermp/client-types/enums';

export const regenerationStats = [
  Stat.HealthOutOfCombatRegenEnabled,
  Stat.HealthOutOfCombatRegenRate,
  Stat.HealthInCombatRegenEnabled,
  Stat.HealthInCombatRegenRate,
] as const;

export interface OwnedModifiers<T> {
  hash: number;
  modifiers: T[];
}

// A spawn can rebuild stats on the same entity. Replace our own modifiers
// there, but never pass handles from an old body to the new one.
export function modifierPlan<T>(previous: OwnedModifiers<T> | undefined, hash: number, enabled: boolean) {
  return {
    remove: previous?.hash === hash ? previous.modifiers : [],
    add: enabled ? [] : regenerationStats,
  };
}

export function additiveCorrection(value: number) {
  return Number.isFinite(value) && value !== 0 ? -value : undefined;
}

/**
 * The game puts its own health regeneration back after our cut: shortly
 * after entering the world, and after heals. Any rise of health while the
 * cut is on means it is gone: send it again, at most once per cooldown.
 */
export function regenGuard(cooldownMs = 5000) {
  let previous = NaN;
  let lastApply = -Infinity;
  return {
    reset() {
      previous = NaN;
    },
    sample(health: number, now: number): boolean {
      const rose = Number.isFinite(previous) && Number.isFinite(health) && health > previous + 0.05;
      previous = health;
      if (!rose || now - lastApply < cooldownMs) return false;
      lastApply = now;
      return true;
    },
  };
}

export type RegenerationEvent = boolean | 'loaded' | 'spawn' | 'drop';
interface State {
  loaded: boolean;
  enabled?: boolean;
  request?: 'disable' | 'reset';
}

export const initialRegeneration: State = { loaded: false };

export function regenerationStep(state: State, event: RegenerationEvent): State {
  if (event === 'drop') {
    return { loaded: false, request: state.loaded && state.enabled === false ? 'reset' : undefined };
  }
  const enabled = typeof event === 'boolean' ? event : state.enabled;
  const loaded = state.loaded || event === 'loaded';
  const refresh = event === 'spawn' || event === 'loaded' || enabled !== state.enabled;
  if (!loaded || enabled === undefined || !refresh) return { loaded, enabled };
  return { loaded, enabled, request: enabled ? 'reset' : 'disable' };
}
