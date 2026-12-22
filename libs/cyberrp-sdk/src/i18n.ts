/**
 * Pure language helpers shared by the servers, the client scripts and the pages.
 * A language is a free code (`fr`, `de`, `pt-BR`) declared in the core config.
 */

/** Accepted shape of a language code. */
export const LOCALE_CODE = /^[a-z]{2,3}(-[A-Z]{2})?$/;

export function isLocaleCode(v: unknown): v is string {
  return typeof v === 'string' && LOCALE_CODE.test(v);
}

/** A declared language: its code and its name in that language. */
export interface LocaleInfo {
  code: string;
  name: string;
}

/** Content of `locales/<code>.json` in a resource. */
export interface LocaleFile {
  name: string;
  server: Record<string, string>;
  ui: Record<string, string>;
}

/**
 * Text of a multi-language value: the locale, then the default locale, then
 * `en`, then the first value. A plain string is returned as is.
 */
export function pickText(
  text: string | Readonly<Record<string, string>>,
  locale: string,
  defaultLocale: string,
): string {
  if (typeof text === 'string') return text;
  return text[locale] ?? text[defaultLocale] ?? text.en ?? Object.values(text)[0] ?? '';
}

function isTextRecord(v: unknown): v is Record<string, string> {
  return (
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    Object.values(v).every((t) => typeof t === 'string')
  );
}

/** Reads a language file. A missing `server` or `ui` section is empty. */
export function parseLocaleFile(
  raw: string,
): { ok: true; file: LocaleFile } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: `invalid JSON: ${(e as Error).message}` };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json))
    return { ok: false, error: 'not an object' };
  const o = json as Record<string, unknown>;
  if (typeof o.name !== 'string' || o.name.trim() === '')
    return { ok: false, error: '"name" is missing' };
  const server = o.server ?? {};
  const ui = o.ui ?? {};
  if (!isTextRecord(server)) return { ok: false, error: '"server" must map keys to strings' };
  if (!isTextRecord(ui)) return { ok: false, error: '"ui" must map keys to strings' };
  return { ok: true, file: { name: o.name, server, ui } };
}

/** One dictionary for `locale`: `en`, overlaid by the default locale, overlaid by the locale. */
export function mergeTexts(
  byLocale: Readonly<Record<string, Readonly<Record<string, string>>>>,
  locale: string,
  defaultLocale: string,
): Record<string, string> {
  return { ...byLocale.en, ...byLocale[defaultLocale], ...byLocale[locale] };
}
