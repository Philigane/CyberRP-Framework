import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAppearanceConfig } from '../src/config';
import { pageTexts, setPageTexts } from '../src/page-texts';

const shipped = JSON.parse(readFileSync(new URL('../../cyberrp-appearance.config.json', import.meta.url), 'utf8'));

describe('appearance labels in any language', () => {
  afterEach(() => setPageTexts(undefined));

  it('accepts an extra language on a label and refuses an empty one', () => {
    const withDe = structuredClone(shipped);
    withDe.options[0].label.de = 'Hautfarbe';
    expect(loadAppearanceConfig(withDe).options[0]!.label.de).toBe('Hautfarbe');
    const empty = structuredClone(shipped);
    empty.options[0].label = {};
    expect(() => loadAppearanceConfig(empty)).toThrow();
  });

  it('adds the texts and the default language to payloads once the core gives them', () => {
    expect(pageTexts('de')).toEqual({});
    setPageTexts((locale) => ({ texts: { kicker: `k-${locale}` }, defaultLocale: 'fr' }));
    expect(pageTexts('de')).toEqual({ texts: { kicker: 'k-de' }, defaultLocale: 'fr' });
  });
});
