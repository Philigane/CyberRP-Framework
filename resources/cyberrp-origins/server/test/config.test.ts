import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadOriginConfig } from '../src/config';

const example = JSON.parse(
  readFileSync(new URL('../../cyberrp-origins.config.json', import.meta.url), 'utf8'),
);
const origin = (id: string) => ({
  id,
  name: { fr: id, en: id },
  description: { fr: 'd', en: 'd' },
});

describe('loadOriginConfig', () => {
  it('loads the three default origins with distinct spawns and starter grants', () => {
    const config = loadOriginConfig(example);
    expect(config.origins.map(({ id }) => id)).toEqual(['corpo', 'streetkid', 'nomad']);
    expect(config.origins.map(({ starter }) => starter?.money)).toEqual([5000, 1000, 500]);
    expect(new Set(config.origins.map(({ spawn }) => spawn?.x)).size).toBe(3);
    expect(config.origins.every(({ starter }) => starter?.vehicles?.length === 1)).toBe(true);
  });

  it('accepts an origin with neither a spawn override nor a starter grant', () => {
    const config = loadOriginConfig({ origins: [origin('a')] });
    expect(config.origins[0]?.spawn).toBeUndefined();
    expect(config.origins[0]?.starter).toBeUndefined();
  });

  it('accepts an optional logo', () => {
    const config = loadOriginConfig({ origins: [{ ...origin('a'), logo: 'a.png' }] });
    expect(config.origins[0]?.logo).toBe('a.png');
  });

  it('rejects duplicate ids', () => {
    expect(() => loadOriginConfig({ origins: [origin('a'), origin('a')] })).toThrow(
      /duplicate/i,
    );
  });

  it.each(['Arasaka', 'with-dash', 'with space', '', 'x'.repeat(65)])(
    'rejects the id %j',
    (id) => {
      expect(() => loadOriginConfig({ origins: [origin(id)] })).toThrow(
        /Invalid origin configuration/,
      );
    },
  );

  it('rejects an empty list', () => {
    expect(() => loadOriginConfig({ origins: [] })).toThrow(/Invalid origin configuration/);
  });

  it('rejects a text with no language (one language is enough since lot 11h)', () => {
    const bad = { ...origin('a'), name: {} };
    expect(() => loadOriginConfig({ origins: [bad] })).toThrow(/origins\.0\.name/);
    expect(() => loadOriginConfig({ origins: [{ ...origin('a'), name: { fr: 'a' } }] })).not.toThrow();
  });
});
