/** The part of `mp.localStorage` this needs. */
export interface StorageLike {
  set(key: string, value: string): void;
  get(key: string): string;
  delete(key: string): void;
  save(): void;
}

export const TOKEN_KEY = 'cyberrp.token';
export const LOCALE_KEY = 'cyberrp.locale';

/**
 * Persists a string in mp.localStorage (it survives game restarts, which is
 * what lets a remembered player reconnect on their own). The runtime hands
 * values back JSON-encoded, so reads are JSON-parsed; a value that is not
 * valid JSON is returned as is. Never logs a value.
 */
export function createStore(storage: StorageLike, key: string) {
  return {
    load(): string | undefined {
      let raw: unknown;
      try {
        raw = storage.get(key);
      } catch {
        return undefined;
      }
      if (typeof raw !== 'string' || raw === '') return undefined;
      let value: unknown = raw;
      try {
        value = JSON.parse(raw);
      } catch {
        // stored as plain text
      }
      if (typeof value !== 'string') value = raw; // e.g. digits that parsed as a number
      return value === '' ? undefined : (value as string);
    },
    save(value: string): void {
      try {
        storage.set(key, value);
        storage.save();
      } catch {
        // storage unavailable: the player simply logs in again next time
      }
    },
    clear(): void {
      try {
        storage.delete(key);
        storage.save();
      } catch {
        // see save()
      }
    },
  };
}

export const createTokenStore = (storage: StorageLike) => createStore(storage, TOKEN_KEY);
/** Last locale the server applied, sent back in `session.hello`. */
export const createLocaleStore = (storage: StorageLike) => createStore(storage, LOCALE_KEY);
