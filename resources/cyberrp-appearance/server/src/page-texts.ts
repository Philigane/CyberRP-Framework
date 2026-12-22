/**
 * The page's texts for a language, set once the core is reached (index.ts):
 * every payload that carries a `locale` spreads `pageTexts(locale)` in.
 * Before that (tests, core not started) nothing is added and the page uses its bundled fr/en.
 */
type Provider = (locale: string) => { texts: Record<string, string>; defaultLocale: string };
let provider: Provider | undefined;

export function setPageTexts(next: Provider | undefined): void {
  provider = next;
}

export function pageTexts(locale: string): { texts?: Record<string, string>; defaultLocale?: string } {
  return provider ? provider(locale) : {};
}
