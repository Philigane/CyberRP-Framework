import type { Mirror } from '../../../server/src/inventory/mirror';

/** The two quick items the HUD shows next to the voice range: heal, then throwable. */
export type QuickHudItems = Mirror['hud'];

/** What the page is told: both slots (item or null when empty, real quantity), or nothing before the first mirror. */
export function quickHudItem(mirror: Pick<Mirror, 'hud'> | undefined): QuickHudItems | null {
  return mirror?.hud ? { heal: { ...mirror.hud.heal }, throw: { ...mirror.hud.throw } } : null;
}

/**
 * Keeps the page's copy of the quick items. It only pushes a change, shows nothing
 * while no character stands in the world, and `refresh` re-sends once the page is ready.
 */
export function createQuickHud(show: (value: QuickHudItems | null) => void, log: (message: string, error?: unknown) => void = () => {}) {
  let latest: QuickHudItems | null = null;
  let present = false;
  let sent = 'null'; // the page starts with nothing
  const push = (force: boolean) => {
    const value = present ? latest : null;
    const signature = JSON.stringify(value);
    if (!force && signature === sent) return;
    sent = signature;
    try { show(value); } catch (error) { log('CyberRP: showing the quick items failed', error); }
  };
  return {
    update(mirror: Pick<Mirror, 'hud'> | undefined) { latest = quickHudItem(mirror); push(false); },
    setPresent(value: boolean) { present = value; push(false); },
    refresh() { push(true); },
  };
}
