import type { Locale } from '@cyberrp/sdk/types';
import {
  type ResolvedNotification,
  resolveNotification,
  type UiNotification,
} from '../../../shared/ui';

export interface ClientNotifierDeps {
  locale(): Locale;
  /** draws it on the page (nothing while the page is not loaded) */
  push(n: ResolvedNotification): void;
  log(message: string): void;
  /** `notifications.defaultSeconds` sent by the server (5 until then) */
  defaultSeconds?(): number;
}

/**
 * Lot 9: notifications on the client. Server ones arrive resolved; client SDK
 * ones are resolved here. Each is written to the F8 log too, so none is lost.
 */
export function createClientNotifier(d: ClientNotifierDeps) {
  const show = (n: ResolvedNotification): void => {
    if (!n.text.trim()) return;
    d.log(`CyberRP: ${n.title ? `${n.title}: ` : ''}${n.text}`);
    try {
      d.push(n);
    } catch (error) {
      d.log(`CyberRP: showing a notification failed: ${String(error)}`);
    }
  };
  return {
    /** a notification from the server, already in the player's language */
    show,
    /** a notification from a client resource (`owner` kept for the SDK handle) */
    notify(_owner: string, n: UiNotification): void {
      show(resolveNotification(n, d.locale(), d.defaultSeconds?.() ?? 5));
    },
  };
}

export type ClientNotifier = ReturnType<typeof createClientNotifier>;
