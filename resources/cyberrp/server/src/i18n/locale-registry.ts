import { isLocaleCode, type LocaleInfo, mergeTexts, parseLocaleFile } from '@cyberrp/sdk/i18n';
import type { I18n } from './i18n';

export interface LocaleRegistryOptions {
  /** `locales` of the config, in order */
  declared: readonly string[];
  defaultLocale: string;
  /** reads a file of a resource (`mp.resources.loadFile`); throws when it is missing */
  read: (resource: string, path: string) => string;
  log: (message: string) => void;
}

/**
 * The languages the server offers and the language files of every resource.
 * `en` is always read, as the last fallback, but offered only when declared.
 * A missing or broken file is logged and skipped, never thrown.
 */
export class LocaleRegistry {
  /** resource -> code -> `ui` section */
  private readonly ui = new Map<string, Map<string, Record<string, string>>>();
  /** names from the core files, by code */
  private readonly names = new Map<string, string>();
  private coreResource: string | undefined;

  constructor(private readonly opts: LocaleRegistryOptions) {}

  get defaultLocale(): string {
    return this.opts.defaultLocale;
  }

  /** Codes read for every resource: the declared ones, plus `en`. */
  private codes(): string[] {
    const codes = [...this.opts.declared];
    if (!codes.includes('en')) codes.push('en');
    return codes;
  }

  /**
   * Reads `locales/<code>.json` of `resource` for every code, registers its
   * `server` section under `ns` (owned by `owner`) and keeps its `ui` section.
   * The first resource loaded is the core: its files name the languages.
   */
  load(resource: string, ns: string, i18n: I18n, owner = 'core'): void {
    this.coreResource ??= resource;
    const byCode = new Map<string, Record<string, string>>();
    const server: Record<string, Record<string, string>> = {};
    for (const code of this.codes()) {
      const path = `locales/${code}.json`;
      let raw: string;
      try {
        raw = this.opts.read(resource, path);
      } catch (e) {
        this.opts.log(`CyberRP i18n: ${resource}/${path} could not be read (${(e as Error)?.message ?? e})`);
        continue;
      }
      const parsed = parseLocaleFile(raw);
      if (!parsed.ok) {
        this.opts.log(`CyberRP i18n: ${resource}/${path} is invalid: ${parsed.error}`);
        continue;
      }
      server[code] = parsed.file.server;
      byCode.set(code, parsed.file.ui);
      if (resource === this.coreResource) this.names.set(code, parsed.file.name);
    }
    this.ui.set(resource, byCode);
    i18n.register(ns, server, owner);
  }

  /** Declared languages whose core file loaded, in config order. */
  locales(): LocaleInfo[] {
    return this.opts.declared.flatMap((code) => {
      const name = this.names.get(code);
      return name === undefined ? [] : [{ code, name }];
    });
  }

  /** `code` is a language the server offers. */
  has(code: unknown): code is string {
    return isLocaleCode(code) && this.names.has(code) && this.opts.declared.includes(code);
  }

  /** `code` when offered, the default locale otherwise. */
  resolve(code: unknown): string {
    return this.has(code) ? code : this.opts.defaultLocale;
  }

  /** `ui` section of `resource` for `code`, over the default locale and `en`. */
  uiTexts(resource: string, code: string): Record<string, string> {
    const byCode = this.ui.get(resource);
    if (!byCode) return {};
    return mergeTexts(Object.fromEntries(byCode), code, this.opts.defaultLocale);
  }
}
