import type { Locale } from '@cyberrp/sdk/types';

type Dict = Record<Locale, Record<string, string>>;


/**
 * Translations. Keys are `${ns}.${key}` (just `key` when ns is empty).
 * Lookup order: requested locale, then the default locale, then `en`, then the key itself.
 */
export class I18n {
  private readonly entries = new Map<
    string,
    { owner: string; texts: Partial<Record<Locale, string>> }
  >();

  constructor(private readonly defaultLocale: Locale) {}

  register(ns: string, dict: Dict, owner = 'core'): void {
    for (const locale of Object.keys(dict) as Locale[]) {
      for (const [k, text] of Object.entries(dict[locale] ?? {})) {
        const full = ns ? `${ns}.${k}` : k;
        let e = this.entries.get(full);
        if (!e) {
          e = { owner, texts: {} };
          this.entries.set(full, e);
        }
        e.owner = owner;
        e.texts[locale] = text;
      }
    }
  }

  t(
    locale: Locale | undefined,
    key: string,
    vars?: Record<string, string | number>,
  ): string {
    const texts = this.entries.get(key)?.texts;
    const raw =
      texts?.[locale ?? this.defaultLocale] ?? texts?.[this.defaultLocale] ?? texts?.en ?? key;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (m, name: string) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m,
    );
  }

  unregisterOwner(owner: string): void {
    for (const [key, e] of this.entries) {
      if (e.owner === owner) this.entries.delete(key);
    }
  }
}
