import { describe, expect, it } from 'vitest';
import { dictionaries } from '../src/i18n';

describe('appearance i18n', () => {
  it('fr and en have the same keys', () => {
    expect(Object.keys(dictionaries.fr).sort()).toEqual(Object.keys(dictionaries.en).sort());
  });

  it('every translation is a non-empty string', () => {
    for (const dict of [dictionaries.fr, dictionaries.en]) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value, key).toMatch(/\S/);
      }
    }
  });

  it('fills the placeholders of the step indicator', () => {
    expect(
      dictionaries.fr.step_position?.replace('{index}', '3').replace('{total}', '4'),
    ).toBe('Étape 3/4');
  });
});
