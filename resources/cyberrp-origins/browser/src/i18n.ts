import enFile from '../../locales/en.json';
import frFile from '../../locales/fr.json';
export type Locale = string;

/** Texts the server sent with the page, for its language. */
let server: { locale: string; texts: Record<string, string> } | undefined;
export function setServerTexts(locale: string, texts: Record<string, string> | undefined): void {
  server = texts && Object.keys(texts).length > 0 ? { locale, texts } : undefined;
}

/** Texts of the page. Same keys in both languages. Server `reason` keys lose their `origins.` prefix. */
/** Read from `locales/<code>.json` (the only source); the server may send other languages. */
export const dictionaries: Record<'fr' | 'en', Record<string, string>> = { fr: frFile.ui, en: enFile.ui };

/** Text of `key` (a `origins.` prefix is ignored); an unknown key is returned as is. */
export function translate(locale: Locale, key: string): string {
  const bare = key.startsWith('origins.') ? key.slice('origins.'.length) : key;
  const bundled = locale === 'fr' || locale === 'en' ? dictionaries[locale] : dictionaries.en;
  const fromServer = server?.locale === locale ? server.texts[bare] : undefined;
  return fromServer ?? bundled[bare] ?? dictionaries.en[bare] ?? key;
}
