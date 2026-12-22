import { EInputAction } from '@cybermp/client-types/enums';
import { validKey } from './storage';

export function createCapture(deps: {
  onKey(key: string): void;
  onCancel?(): void;
  onForbidden?(key: string): void;
  changed?(active: boolean): void;
}) {
  let active = false;
  const consumed = new Set<string>();
  function set(on: boolean) {
    active = on;
    deps.changed?.(on);
  }
  /** One captured key, with no release to wait for (the page caught it while it had the keyboard). */
  function take(key: string) {
    if (!active) return false;
    set(false);
    if (key === 'IK_Escape') deps.onCancel?.();
    else if (!validKey(key)) deps.onForbidden?.(key);
    else deps.onKey(key);
    return true;
  }
  return {
    set,
    take,
    active: () => active,
    input(action: EInputAction, key: string) {
      if (action === EInputAction.IACT_Release && consumed.delete(key))
        return true;
      if (!active) return consumed.has(key);
      if (action !== EInputAction.IACT_Press) return true;
      consumed.add(key);
      set(false);
      if (key === 'IK_Escape') deps.onCancel?.();
      else if (!validKey(key)) deps.onForbidden?.(key);
      else deps.onKey(key);
      return true;
    },
  };
}
