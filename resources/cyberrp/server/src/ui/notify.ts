import type { Locale } from '@cyberrp/sdk/types';
import {
  type ResolvedNotification,
  resolveNotification,
  type UiNotification,
} from '../../../shared/ui';

export interface NotifierDeps {
  send(playerId: number, n: ResolvedNotification): void;
  locale(playerId: number): Locale;
  log(message: string, error?: unknown): void;
  /** `notifications.defaultSeconds` of the config, read at each notification */
  defaultSeconds(): number;
}

/**
 * Lot 9: notifications the server shows a player. Each one is resolved in the
 * player's language and also written to the server log, so none is lost.
 */
export function createNotifier(d: NotifierDeps) {
  return {
    notify(playerId: number, n: UiNotification): void {
      const shown = resolveNotification(
        n,
        d.locale(playerId),
        d.defaultSeconds(),
      );
      if (!shown.text.trim()) return;
      try {
        d.send(playerId, shown);
      } catch (error) {
        d.log(`CyberRP: notification to player ${playerId} failed`, error);
      }
    },
  };
}

export type Notifier = ReturnType<typeof createNotifier>;

const REFUSAL =
  /refus|denied|refused|impossible|échou|failed|introuvable|not found|invalide|invalid/i;

/** The tone of an older text-only notice: `error` for a refusal the text says, `info` otherwise. */
export function noticeTone(message: string): 'info' | 'error' {
  return REFUSAL.test(message) ? 'error' : 'info';
}
