import { consumableKind } from '../../../shared/consumables';
import type { NeedsConfig } from '../config/config';
import type { Needs, NeedKey } from '@cyberrp/sdk/types';
export type { Needs, NeedKey };
export const DEFAULT_NEEDS: Needs = { hunger: 100, thirst: 100, cyberpsychosis: 0 };
export const clampNeed = (v: number) => Math.max(0, Math.min(100, v));
export function parseNeeds(raw: unknown): Needs {
  const input = raw as Partial<Needs> | null;
  function read(key: NeedKey) {
    const v = input?.[key];
    return typeof v === 'number' && Number.isFinite(v) ? clampNeed(v) : DEFAULT_NEEDS[key];
  }
  return { hunger: read('hunger'), thirst: read('thirst'), cyberpsychosis: read('cyberpsychosis') };
}
export function decay(n: Needs, cfg: NeedsConfig, seconds: number): Needs {
  const subtract = (value: number, hours: number) => {
    const next = value - (100 * seconds) / (hours * 3600);
    return next < 1e-10 ? 0 : clampNeed(next);
  };
  return { ...n, hunger: subtract(n.hunger, cfg.hungerHours), thirst: subtract(n.thirst, cfg.thirstHours) };
}
export function restoreFor(
  item: string,
  cfg: NeedsConfig,
): Partial<Pick<Needs, 'hunger' | 'thirst'>> | undefined {
  if (Object.hasOwn(cfg.items, item)) return cfg.items[item];
  switch (consumableKind(item)) {
    case 'eat':
      return { hunger: cfg.eatRestore };
    case 'drink':
      return { thirst: cfg.drinkRestore };
  }
}
export function applyDelta(n: Needs, delta: Partial<Needs>): Needs {
  return {
    hunger: clampNeed(n.hunger + (delta.hunger ?? 0)),
    thirst: clampNeed(n.thirst + (delta.thirst ?? 0)),
    cyberpsychosis: clampNeed(n.cyberpsychosis + (delta.cyberpsychosis ?? 0)),
  };
}
export function starveFraction(n: Needs, cfg: NeedsConfig) {
  return Math.min(1, cfg.starveDamage * (Number(n.hunger === 0) + Number(n.thirst === 0)));
}
export function wakeFloor(n: Needs, cfg: NeedsConfig): Needs {
  return { ...n, hunger: Math.max(n.hunger, cfg.wakeValue), thirst: Math.max(n.thirst, cfg.wakeValue) };
}
export function roundNeeds(n: Needs): Needs {
  return {
    hunger: Math.round(n.hunger),
    thirst: Math.round(n.thirst),
    cyberpsychosis: Math.round(n.cyberpsychosis),
  };
}
