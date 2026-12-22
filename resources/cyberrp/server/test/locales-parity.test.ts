import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseLocaleFile } from '@cyberrp/sdk/i18n';
import { describe, expect, it } from 'vitest';

const read = (resource: string, code: string) => {
  const path = fileURLToPath(new URL(`../../../${resource}/locales/${code}.json`, import.meta.url));
  const parsed = parseLocaleFile(readFileSync(path, 'utf8'));
  if (!parsed.ok) throw new Error(`${resource}/${code}: ${parsed.error}`);
  return parsed.file;
};

describe.each(['cyberrp', 'cyberrp-appearance', 'cyberrp-origins'])('%s language files', (resource) => {
  const fr = read(resource, 'fr');
  const en = read(resource, 'en');

  it('fr and en have the same keys in each section', () => {
    expect(Object.keys(fr.server).sort()).toEqual(Object.keys(en.server).sort());
    expect(Object.keys(fr.ui).sort()).toEqual(Object.keys(en.ui).sort());
  });

  it('every text is non-empty and the files are named', () => {
    expect(fr.name).toBe('Français');
    expect(en.name).toBe('English');
    for (const file of [fr, en])
      for (const [key, text] of [...Object.entries(file.server), ...Object.entries(file.ui)])
        expect(text, key).toMatch(/\S/);
  });
});
