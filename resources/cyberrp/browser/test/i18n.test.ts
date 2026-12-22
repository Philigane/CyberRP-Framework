import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

describe('browser i18n', () => {
  it('browser fr and en have the same keys', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it('every translation is a non-empty string', () => {
    for (const dict of [fr, en]) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value, key).toMatch(/\S/);
      }
    }
  });
});

describe('admin world i18n', () => {
  it('i18n fr and en have the same admin.world keys', () => {
    const keys = (dict: Record<string, string>) =>
      Object.keys(dict).filter((key) => key.startsWith('admin.world.') || key === 'admin.sub.entities').sort();
    expect(keys(fr)).toEqual(keys(en));
    expect(keys(fr).length).toBeGreaterThanOrEqual(12);
  });
});
