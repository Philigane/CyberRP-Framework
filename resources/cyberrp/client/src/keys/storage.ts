import { EInputKey } from '@cybermp/client-types/enums';
import { isEmote } from '../../../shared/emotes';
import { isBindableKey } from '../../../shared/ui-keys';

export interface QuickEmote {
  id: string;
  emote: string;
  loop: boolean;
}
export interface KeyPrefs {
  version: 1;
  bindings: Record<string, string | null>;
  emotes: QuickEmote[];
}
export interface KeyStorage {
  load(): KeyPrefs;
  save(prefs: KeyPrefs): void;
}
export const validKey = (key: unknown): key is string =>
  typeof key === 'string' &&
  isBindableKey(key) &&
  typeof EInputKey[key as keyof typeof EInputKey] === 'number';
const empty = (): KeyPrefs => ({ version: 1, bindings: {}, emotes: [] });

export function createKeyStorage(store: {
  get(k: string): string;
  set(k: string, v: string): void;
  save(): void;
}): KeyStorage {
  return {
    load() {
      try {
        const raw = JSON.parse(store.get('cyberrp:keys'));
        if (raw?.version !== 1) return empty();
        const prefs = empty();
        if (
          raw.bindings &&
          typeof raw.bindings === 'object' &&
          !Array.isArray(raw.bindings)
        ) {
          for (const [id, key] of Object.entries(raw.bindings)) {
            if (key === null || validKey(key))
              Object.defineProperty(prefs.bindings, id, {
                value: key,
                writable: true,
                enumerable: true,
                configurable: true,
              });
          }
        }
        if (Array.isArray(raw.emotes)) {
          const ids = new Set<string>();
          prefs.emotes = raw.emotes
            .filter((e: QuickEmote) => {
              if (
                !e ||
                typeof e.id !== 'string' ||
                !e.id ||
                typeof e.emote !== 'string' ||
                !e.emote ||
                // an animation removed from the catalogue: its key line goes
                !isEmote(e.emote) ||
                typeof e.loop !== 'boolean' ||
                ids.has(e.id)
              )
                return false;
              ids.add(e.id);
              return true;
            })
            .slice(0, 10)
            .map((e: QuickEmote) => ({
              id: e.id,
              emote: e.emote,
              loop: e.loop,
            }));
        }
        return prefs;
      } catch {
        return empty();
      }
    },
    save(prefs) {
      store.set('cyberrp:keys', JSON.stringify(prefs));
      store.save();
    },
  };
}
