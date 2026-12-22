import { en } from './en';
import { fr } from './fr';

/** A language code (`fr`, `en`, `de`, `pt-BR`…). */
export type Locale = string;

const dictionaries: Record<'fr' | 'en', Record<string, string>> = { fr, en };

/** Texts the server sent for one language, merged with their fallbacks. */
let server: { locale: string; texts: Record<string, string> } | undefined;

/** Keeps the texts the server sent; an empty set keeps the bundled files. */
export function setServerTexts(locale: string, texts: Record<string, string>): void {
  server = Object.keys(texts).length > 0 ? { locale, texts } : undefined;
}

/**
 * Looks `key` up in the server's texts for `locale`, then in the bundled
 * dictionary of `locale` (fr, en) or English, and fills `{name}` placeholders.
 * An unknown key is returned as is, so a missing translation is visible.
 */
export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const bundled = locale === 'fr' || locale === 'en' ? dictionaries[locale] : dictionaries.en;
  const fromServer = server?.locale === locale ? server.texts[key] : undefined;
  const text = fromServer ?? bundled[key] ?? dictionaries.en[key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}
