import enFile from '../../locales/en.json';
import frFile from '../../locales/fr.json';
// The SDK's fallback rule, by path: this page does not depend on the SDK package.
import { pickText } from '../../../../libs/cyberrp-sdk/src/i18n';

/** A language code (`fr`, `en`, `de`, `pt-BR`…). */
export type Locale = string;

/** Texts and default language the server sent with the last state. */
let server: { locale: string; texts: Record<string, string> } | undefined;
let fallbackLocale = 'fr';
export function setServerTexts(
  locale: string,
  texts: Record<string, string> | undefined,
  defaultLocale: string | undefined,
): void {
  server = texts && Object.keys(texts).length > 0 ? { locale, texts } : undefined;
  if (defaultLocale) fallbackLocale = defaultLocale;
}

/** Bundled dictionary of a language: its own for fr/en, English otherwise. */
const bundled = (locale: Locale) =>
  locale === 'fr' || locale === 'en' ? dictionaries[locale] : dictionaries.en;
const fromServer = (locale: Locale, key: string) =>
  server?.locale === locale ? server.texts[key] : undefined;

/** An option label of the config in `locale`, then the server default, then English. */
export function optionLabel(text: Record<string, string>, locale: Locale): string {
  return pickText(text, locale, fallbackLocale);
}

/**
 * Texts of the page. Same keys in both languages. Client `error` keys lose
 * their `appearance.` prefix. `group_*` name the editor tabs, `area_*` the wardrobe tabs.
 */
/** Read from `locales/<code>.json` (the only source); the server may send other languages. */
export const dictionaries: Record<'fr' | 'en', Record<string, string>> = { fr: frFile.ui, en: enFile.ui };

/**
 * Text of `key` (an `appearance.` prefix is ignored) and fills `{name}`
 * placeholders; an unknown key falls back to the generic error.
 */
export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const bare = key.startsWith('appearance.') ? key.slice('appearance.'.length) : key;
  const text =
    fromServer(locale, bare) ??
    bundled(locale)[bare] ??
    dictionaries.en[bare] ??
    fromServer(locale, 'error_generic') ??
    bundled(locale).error_generic ??
    key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

/** Text of an exact key, or the key's raw name when unknown (tab names of an unknown group or area). */
export function label(locale: Locale, key: string, fallback: string): string {
  return fromServer(locale, key) ?? bundled(locale)[key] ?? dictionaries.en[key] ?? fallback;
}
