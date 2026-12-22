import type { LoadingScreenOptions } from '@cyberrp/sdk/types';
import { subscribe } from 'valtio';
import { ui } from '../store/ui';

let latest = 0;

/** Avoid covering quick form submissions for a single frame. */
export async function withLoading<T>(options: LoadingScreenOptions, action: () => Promise<T>): Promise<T> {
  const version = ++latest;
  const timer = setTimeout(() => {
    if (version === latest) ui.pendingLoading = options;
  }, 200);
  try {
    return await action();
  } finally {
    clearTimeout(timer);
    if (version === latest) ui.pendingLoading = null;
  }
}


// The response can arrive before the UI push. Hold the cover until CyberRP
// presents the destination or takes ownership through a client loading ticket.
export async function withTransition<T extends { ok: boolean }>(
  options: LoadingScreenOptions,
  action: () => Promise<T>,
): Promise<T | { ok: false; reason: string }> {
  const version = ++latest;
  const initial = ui.screenVersion;
  const previousLoad = ui.loadingScreen;
  ui.pendingLoading = options;
  let unsubscribe: (() => void) | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await action();
    if (!result.ok) return result;

    const handedOff = () => {
      const next = ui.loadingScreen;
      return ui.screenVersion !== initial || Boolean(next && next !== previousLoad &&
        (next.title === options.title || (options.title === 'loading.character' && next.title === 'loading.restore')));
    };
    if (!handedOff()) {
      const ready = await new Promise<boolean>((resolve) => {
        unsubscribe = subscribe(ui, () => { if (handedOff()) resolve(true); });
        timeout = setTimeout(() => resolve(false), 10000);
        if (handedOff()) resolve(true);
      });
      if (!ready) return { ok: false, reason: 'loading.routeFailed' };
    }
    return result;
  } finally {
    unsubscribe?.();
    if (timeout !== undefined) clearTimeout(timeout);
    if (version === latest) ui.pendingLoading = null;
  }
}
