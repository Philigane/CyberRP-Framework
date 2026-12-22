import { describe, expect, it } from 'vitest';
import { isLocaleCode, mergeTexts, parseLocaleFile, pickText } from '../src/i18n';

describe('pickText', () => {
  it('falls back from the locale to the default locale, en, then the first value', () => {
    expect(pickText({ fr: 'a', en: 'b' }, 'de', 'fr')).toBe('a');
    expect(pickText({ en: 'b' }, 'de', 'fr')).toBe('b');
    expect(pickText({ es: 'c' }, 'de', 'fr')).toBe('c');
    expect(pickText({ de: 'd', fr: 'a' }, 'de', 'fr')).toBe('d');
  });

  it('returns a plain string as is', () => {
    expect(pickText('x', 'de', 'fr')).toBe('x');
  });
});

describe('isLocaleCode', () => {
  it('accepts language codes and rejects anything else', () => {
    expect(isLocaleCode('fr')).toBe(true);
    expect(isLocaleCode('pt-BR')).toBe(true);
    expect(isLocaleCode('PT')).toBe(false);
    expect(isLocaleCode('french')).toBe(false);
    expect(isLocaleCode('')).toBe(false);
    expect(isLocaleCode(3)).toBe(false);
  });
});

describe('parseLocaleFile', () => {
  it('reads a valid file', () => {
    const r = parseLocaleFile('{"name":"Deutsch","server":{"a":"A"},"ui":{"b":"B"}}');
    expect(r).toEqual({ ok: true, file: { name: 'Deutsch', server: { a: 'A' }, ui: { b: 'B' } } });
  });

  it('rejects broken JSON, a missing name and non-string texts', () => {
    expect(parseLocaleFile('{').ok).toBe(false);
    expect(parseLocaleFile('{"server":{},"ui":{}}').ok).toBe(false);
    expect(parseLocaleFile('{"name":"X","server":{},"ui":{"a":3}}').ok).toBe(false);
  });

  it('treats a missing section as empty', () => {
    expect(parseLocaleFile('{"name":"X"}')).toEqual({ ok: true, file: { name: 'X', server: {}, ui: {} } });
  });
});

describe('mergeTexts', () => {
  it('layers en, then the default locale, then the locale', () => {
    expect(
      mergeTexts({ en: { a: 'A', b: 'B', c: 'C' }, fr: { b: 'Bf', c: 'Cf' }, de: { c: 'Cd' } }, 'de', 'fr'),
    ).toEqual({ a: 'A', b: 'Bf', c: 'Cd' });
  });

  it('works when a layer is missing', () => {
    expect(mergeTexts({ en: { a: 'A' } }, 'de', 'fr')).toEqual({ a: 'A' });
  });
});
