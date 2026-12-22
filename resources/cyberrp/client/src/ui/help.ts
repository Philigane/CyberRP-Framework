import type { Locale } from '@cyberrp/sdk/types';
import {
  MAX_HELPS,
  resolveText,
  type ShownHelp,
  type UiHelp,
} from '../../../shared/ui';

export interface HelpDeps {
  /** the current key of an action (`IK_…`), null when it has none */
  keyOf(id: string): string | null;
  keyLabel(key: string): string;
  locale(): Locale;
  /** the full list the page draws */
  push(list: ShownHelp[]): void;
}

/**
 * Lot 9: « key + text » prompts at the bottom centre. With `action`, the key
 * shown follows the player's choice; an action without a key shows nothing.
 * The three most recent prompts are drawn.
 */
export function createHelp(d: HelpDeps) {
  const shown: { owner: string; id: string; help: UiHelp }[] = [];

  const refresh = (): void => {
    const list: ShownHelp[] = [];
    for (const { owner, id, help } of shown) {
      const key = help.action
        ? (d.keyOf(help.action) ?? null)
        : (help.key ?? null);
      if (!key) continue;
      list.push({
        id: `${owner}/${id}`,
        keyLabel: d.keyLabel(key),
        text: resolveText(help.text, d.locale()),
      });
    }
    d.push(list.slice(-MAX_HELPS));
  };
  const find = (owner: string, id: string) =>
    shown.findIndex((h) => h.owner === owner && h.id === id);

  return {
    show(owner: string, id: string, help: UiHelp): void {
      const at = find(owner, id);
      if (at >= 0) shown.splice(at, 1);
      shown.push({ owner, id, help });
      refresh();
    },
    hide(owner: string, id: string): void {
      const at = find(owner, id);
      if (at < 0) return;
      shown.splice(at, 1);
      refresh();
    },
    /** the resource stopped */
    releaseOwner(owner: string): void {
      const before = shown.length;
      for (let i = shown.length - 1; i >= 0; i--)
        if (shown[i]?.owner === owner) shown.splice(i, 1);
      if (shown.length !== before) refresh();
    },
    /** the character was dropped */
    clear(): void {
      shown.length = 0;
      refresh();
    },
    /** keys or language changed */
    refresh,
  };
}

export type Help = ReturnType<typeof createHelp>;
