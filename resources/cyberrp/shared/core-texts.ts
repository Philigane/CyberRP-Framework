import enFile from '../locales/en.json';
import frFile from '../locales/fr.json';

/**
 * The `ui` texts of the core in every language this runtime knows: the
 * bundled fr/en, plus what the server sent (the client gets its player's
 * language, the server reads every declared language).
 */
const layers = new Map<string, Record<string, string>>([
  ['fr', frFile.ui],
  ['en', enFile.ui],
]);
let fallback = 'fr';

/** Adds (or replaces) the texts of a language; `defaultLocale` is the server default. */
export function setCoreTexts(locale: string, texts: Record<string, string>, defaultLocale?: string): void {
  layers.set(locale, { ...layers.get(locale), ...texts });
  if (defaultLocale) fallback = defaultLocale;
}

/** Text of `key` in `locale`, then the server default, then `en`, then the key. `{name}` placeholders are filled. */
export function coreText(key: string, locale: string, vars?: Record<string, string | number>): string {
  const raw = layers.get(locale)?.[key] ?? layers.get(fallback)?.[key] ?? layers.get('en')?.[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole,
  );
}

/** `key` in every known language, as a multi-language text (`{ fr, en, … }`). */
export function coreUiText(key: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [locale, texts] of layers) {
    const text = texts[key];
    if (text !== undefined) out[locale] = text;
  }
  return out;
}
