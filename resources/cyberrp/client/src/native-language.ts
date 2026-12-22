import type { NativeLanguage } from '../../shared/locale';

/** Lot 11h-2: the game's on-screen language (`/language` → `OnScreen`) follows the player's language. */
export interface GameLanguagePort {
  /** the current game language and every one the game offers, undefined when the setting is missing */
  read(): { value: string; values: string[] } | undefined;
  /** sets and confirms it; false when the game did not take it */
  set(value: string): boolean;
}
export interface SavedLanguage {
  load(): string | undefined;
  save(value: string): void;
  clear(): void;
}

/** The game names some languages after their country. */
const PREFERRED: Record<string, string> = {
  en: 'en-us', es: 'es-es', zh: 'zh-cn', pt: 'pt-br', cs: 'cz-cz', ko: 'kr-kr', ja: 'jp-jp', uk: 'ua-ua',
};

/** The game language for `code`: the forced one, the same code, the preferred variant, `xx-xx`, then any `xx-…`. */
export function gameLanguage(code: string, values: string[], map: Record<string, string> = {}): string | undefined {
  const lower = values.map((v) => v.toLowerCase());
  const c = code.toLowerCase();
  const base = c.split('-')[0]!;
  for (const wanted of [map[code]?.toLowerCase(), c, PREFERRED[base], `${base}-${base}`]) {
    const i = wanted ? lower.indexOf(wanted) : -1;
    if (i >= 0) return values[i];
  }
  const i = lower.findIndex((v) => v.startsWith(`${base}-`));
  return i >= 0 ? values[i] : undefined;
}

export function createNativeLanguage(d: {
  game: GameLanguagePort;
  /** the player's own game language, kept from the first change until it is put back */
  saved: SavedLanguage;
  /** the game language this code set last: a different current one means the player picked it */
  lastSet: SavedLanguage;
  log: (message: string) => void;
}) {
  const forget = () => { d.saved.clear(); d.lastSet.clear(); };
  /** The player changed the game language since this code last set it: their choice wins. */
  function playerChoseSince(current: string): boolean {
    const set = d.lastSet.load();
    if (d.saved.load() === undefined || set === undefined || set === current) return false;
    d.log(`game language ${current} picked by the player is kept`);
    forget();
    return true;
  }
  function restore(): void {
    const original = d.saved.load();
    if (original === undefined) return;
    const now = d.game.read();
    if (!now) { d.log('game language unreadable: the original is kept for later'); return; }
    if (playerChoseSince(now.value)) return;
    if (now.value !== original && now.values.includes(original)) {
      if (!d.game.set(original)) { d.log(`the game refused language ${original}: kept for later`); return; }
      d.log(`game language back to ${original}`);
    }
    forget();
  }
  return {
    apply(code: string, options: NativeLanguage = { enabled: true, map: {} }): void {
      if (!options.enabled) { restore(); return; }
      const now = d.game.read();
      if (!now) { d.log('game language setting not found'); return; }
      playerChoseSince(now.value);
      const target = gameLanguage(code, now.values, options.map);
      if (!target) { d.log(`no game language for "${code}"`); return; }
      if (target === now.value) return;
      // Only the first change remembers: after a crash the stored one is still the player's own.
      if (d.saved.load() === undefined) d.saved.save(now.value);
      if (d.game.set(target)) {
        d.lastSet.save(target);
        d.log(`game language set to ${target}`);
      } else d.log(`the game refused language ${target}`);
    },
    restore,
  };
}
