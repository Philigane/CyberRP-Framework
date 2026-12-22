// The SDK's helpers, by path: the package is not resolvable from this folder.
import type { LocaleInfo } from '../../../libs/cyberrp-sdk/src/i18n';

export { pickText, type LocaleInfo } from '../../../libs/cyberrp-sdk/src/i18n';

/**
 * What the server sends the client when it applies a language: the code, the
 * server default (for the fallback of multi-language contents), the languages
 * offered at login, and the `ui` texts of the core already merged with their fallbacks.
 */
export interface LocaleState {
  locale: string;
  defaultLocale: string;
  locales: LocaleInfo[];
  texts: Record<string, string>;
  /** lot 11h-2: how the game's own language follows `locale` */
  native?: NativeLanguage | undefined;
}

export interface NativeLanguage {
  enabled: boolean;
  /** a game language (`es-mx`) forced per language code */
  map: Record<string, string>;
}

/**
 * `1250` → `1 250` (fr) or `1,250` (en), exactly as before lot 11h; other
 * languages use `Intl.NumberFormat`, or the `en` grouping when it is missing.
 * The sign is kept.
 */
export function groupDigits(n: number, locale: string): string {
  if (locale !== 'fr' && locale !== 'en' && Number.isInteger(n)) {
    try {
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n);
    } catch {
      // unknown code or no Intl in the runtime
    }
  }
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'fr' ? ' ' : ',');
}
