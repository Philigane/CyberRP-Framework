import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { I18n } from '../src/i18n/i18n';
import { en } from '../src/i18n/locales/en';
import { fr } from '../src/i18n/locales/fr';

describe('locales', () => {
  it('fr and en locales have the same keys', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it('contain the required auth keys', () => {
    for (const k of [
      'auth.invalid',
      'auth.locked',
      'auth.username_taken',
      'auth.bad_input',
      'auth.already_connected',
      'auth.submit',
    ]) {
      expect(en[k]).toBeTruthy();
      expect(fr[k]).toBeTruthy();
    }
  });
});

/** every i18n key literal used by the server code (outside the locale files) */
function usedKeys(dir: string): string[] {
  const out = new Set<string>();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'locales') for (const k of usedKeys(p)) out.add(k);
    } else if (entry.name.endsWith('.ts')) {
      const re = /'((?:auth|character|session|creation|select|errors|common)\.[a-z_.]+)'/g;
      for (const m of readFileSync(p, 'utf8').matchAll(re)) out.add(m[1]!);
    }
  }
  return [...out];
}

describe('locale coverage', () => {
  it('every key used by the server code exists in fr and en', () => {
    const keys = usedKeys(fileURLToPath(new URL('../src', import.meta.url)));
    expect(keys.length).toBeGreaterThan(10);
    expect(keys.filter((k) => !en[k])).toEqual([]);
    expect(keys.filter((k) => !fr[k])).toEqual([]);
  });
});

describe('I18n', () => {
  it('t falls back to en then to the key', () => {
    const i = new I18n('fr');
    i.register('ns', {
      fr: { a: 'bonjour' },
      en: { a: 'hello', b: 'only en' },
    });
    expect(i.t('fr', 'ns.a')).toBe('bonjour');
    expect(i.t('fr', 'ns.b')).toBe('only en');
    expect(i.t('fr', 'ns.missing')).toBe('ns.missing');
  });

  it('replaces {var} and leaves unknown placeholders', () => {
    const i = new I18n('en');
    i.register('', { fr: {}, en: { g: 'Hi {name}, {n} left {x}' } });
    expect(i.t('en', 'g', { name: 'Bo', n: 3 })).toBe('Hi Bo, 3 left {x}');
  });

  it('unregisterOwner removes that owner keys only', () => {
    const i = new I18n('en');
    i.register('a', { fr: {}, en: { k: 'core' } });
    i.register('b', { fr: {}, en: { k: 'ext' } }, 'ext');
    i.unregisterOwner('ext');
    expect(i.t('en', 'a.k')).toBe('core');
    expect(i.t('en', 'b.k')).toBe('b.k');
  });
});
