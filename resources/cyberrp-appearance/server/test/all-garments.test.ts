import { describe, expect, it } from 'vitest';
import { wardrobeGarments } from '../../../cyberrp/shared/wardrobe-garments';

const shared = { garments: wardrobeGarments };
import shipped from '../../cyberrp-appearance.config.json';
import recipes from '../../client/src/game/puppet-outfits.json';
import { GARMENT_AREAS, loadAppearanceConfig } from '../src/config';
import { defaultOutfitFor, garmentsFor, validateOutfit } from '../src/rules';

describe('all garments', () => {
  it('keeps curated entries first, appends shared entries in file order and caches by origin and config', () => {
    const config = loadAppearanceConfig(shipped);
    config.outfits.special = [config.outfits.default![0]!];
    for (const origin of ['unknown', 'special']) {
      const curated = config.outfits[origin] ?? config.outfits.default!;
      const result = garmentsFor(config, origin);
      expect(result).toEqual([...curated, ...shared.garments.filter((g) => !curated.some((c) => c.record === g.id)).map((g) => ({ record: g.id, area: g.area }))]);
      expect(new Set(result.map((g) => g.record)).size).toBe(result.length);
      for (const garment of result) expect(GARMENT_AREAS).toContain(garment.area);
      expect(garmentsFor(config, origin)).toBe(result);
    }
    expect(garmentsFor(loadAppearanceConfig(shipped), 'special')).not.toBe(garmentsFor(config, 'special'));
  });
  it('preserves curated-only behavior when false or omitted', () => {
    for (const allGarments of [false, undefined]) {
      const config = loadAppearanceConfig({ ...shipped, allGarments });
      expect(config.allGarments).toBe(false);
      expect(garmentsFor(config, 'unknown')).toBe(config.outfits.default);
    }
  });
  it('accepts shared-only garments and rejects unknown records and duplicate slots', () => {
    const config = loadAppearanceConfig(shipped);
    const garment = shared.garments.find((g) => !config.outfits.default!.some((c) => c.record === g.id))!;
    expect(validateOutfit(config, 'unknown', [garment.id])).toEqual({ ok: true });
    const other = shared.garments.find((g) => g.area === garment.area && g.id !== garment.id)!;
    expect(validateOutfit(config, 'unknown', [garment.id, other.id])).toEqual({ ok: false, key: 'appearance.error_garment_slot' });
    expect(validateOutfit(config, 'unknown', ['Items.UnknownGarment'])).toEqual({ ok: false, key: 'appearance.error_unknown_garment' });
    const defaults = loadAppearanceConfig({ ...shipped, defaultOutfit: { shared: [garment.id] } });
    expect(defaultOutfitFor(defaults, 'shared', () => {})).toEqual([garment.id]);
  });
});

describe('fitting recipes', () => {
  it('exist only for garments of the shared list, with both bodies', () => {
    const config = loadAppearanceConfig(shipped);
    const offered = new Set(garmentsFor(config, 'unknown').map((g) => g.record));
    const records = Object.keys(recipes);
    expect(records.length).toBeGreaterThan(1000);
    for (const record of records) {
      expect(offered.has(record), record).toBe(true);
      expect(Object.keys(recipes[record as keyof typeof recipes]).sort(), record).toEqual(['female', 'male']);
    }
  });
});
