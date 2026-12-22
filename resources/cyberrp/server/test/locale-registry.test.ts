import { describe, expect, it, vi } from 'vitest';
import { I18n } from '../src/i18n/i18n';
import { LocaleRegistry } from '../src/i18n/locale-registry';

const file = (name: string, server: Record<string, string>, ui: Record<string, string> = {}) =>
  JSON.stringify({ name, server, ui });

function setup(declared: string[], files: Record<string, string>, defaultLocale = 'fr') {
  const log = vi.fn();
  const read = vi.fn((resource: string, path: string) => {
    const f = files[`${resource}/${path}`];
    if (f === undefined) throw new Error(`no file ${path}`);
    return f;
  });
  const reg = new LocaleRegistry({ declared, defaultLocale, read, log });
  const i18n = new I18n(defaultLocale);
  return { reg, i18n, log, read };
}

const core = {
  'cyberrp/locales/fr.json': file('Français', { hi: 'Salut' }, { a: 'A-fr', b: 'B-fr' }),
  'cyberrp/locales/en.json': file('English', { hi: 'Hi', bye: 'Bye' }, { a: 'A', b: 'B', c: 'C' }),
};

describe('LocaleRegistry', () => {
  it('lists declared languages whose core file loaded, with their names', () => {
    const t = setup(['fr', 'en', 'de'], core);
    t.reg.load('cyberrp', '', t.i18n);
    expect(t.reg.locales()).toEqual([
      { code: 'fr', name: 'Français' },
      { code: 'en', name: 'English' },
    ]);
    expect(t.log).toHaveBeenCalledWith(expect.stringContaining('locales/de.json'));
  });

  it('logs broken JSON without throwing', () => {
    const t = setup(['fr', 'en', 'de'], { ...core, 'cyberrp/locales/de.json': '{' });
    expect(() => t.reg.load('cyberrp', '', t.i18n)).not.toThrow();
    expect(t.reg.has('de')).toBe(false);
    expect(t.log).toHaveBeenCalledWith(expect.stringContaining('locales/de.json'));
  });

  it('always loads en for the fallback but accepts it only when declared', () => {
    const t = setup(['fr', 'de'], { ...core, 'cyberrp/locales/de.json': file('Deutsch', {}, { c: 'C-de' }) });
    t.reg.load('cyberrp', '', t.i18n);
    expect(t.reg.has('en')).toBe(false);
    expect(t.reg.has('de')).toBe(true);
    expect(t.reg.locales().map((l) => l.code)).toEqual(['fr', 'de']);
    expect(t.i18n.t('de', 'bye')).toBe('Bye');
    expect(t.i18n.t('de', 'hi')).toBe('Salut');
  });

  it('resolves an undeclared or invalid code to the default locale', () => {
    const t = setup(['fr', 'en'], core);
    t.reg.load('cyberrp', '', t.i18n);
    expect(t.reg.resolve('xx')).toBe('fr');
    expect(t.reg.resolve(undefined)).toBe('fr');
    expect(t.reg.resolve('en')).toBe('en');
  });

  it('merges the ui section over the default locale and en', () => {
    const t = setup(['fr', 'en', 'de'], { ...core, 'cyberrp/locales/de.json': file('Deutsch', {}, { c: 'C-de' }) });
    t.reg.load('cyberrp', '', t.i18n);
    expect(t.reg.uiTexts('cyberrp', 'de')).toEqual({ a: 'A-fr', b: 'B-fr', c: 'C-de' });
  });

  it('registers a resource server section under its namespace', () => {
    const t = setup(['fr', 'en'], {
      ...core,
      'origins-res/locales/fr.json': file('Français', { title: 'Origine' }, { x: 'X' }),
    });
    t.reg.load('cyberrp', '', t.i18n);
    t.reg.load('origins-res', 'origins', t.i18n, 'origins-res');
    expect(t.i18n.t('fr', 'origins.title')).toBe('Origine');
    expect(t.reg.uiTexts('origins-res', 'en')).toEqual({ x: 'X' });
    expect(t.log).toHaveBeenCalledWith(expect.stringContaining('origins-res'));
  });
});
