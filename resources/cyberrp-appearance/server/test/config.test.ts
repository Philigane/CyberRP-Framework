import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allowedOptions, garmentsFor } from '../src/rules';
import { loadAppearanceConfig } from '../src/config';

const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const shipped = read('../../cyberrp-appearance.config.json');
const origins: string[] = read(
  '../../../cyberrp-origins/cyberrp-origins.config.json',
).origins.map((f: { id: string }) => f.id);

describe('loadAppearanceConfig', () => {
  it('accepts the shipped configuration', () => {
    expect(loadAppearanceConfig(shipped).options.length).toBeGreaterThan(0);
  });

  it('uses the clinic for an empty fitting location and rejects partial coordinates', () => {
    const location = { x: 1, y: 2, z: 3, yaw: 0 };
    for (const outfitLocation of [undefined, null, {}]) {
      expect(loadAppearanceConfig({ ...shipped, outfitLocation }).outfitLocation).toBeUndefined();
    }
    expect(loadAppearanceConfig({ ...shipped, outfitLocation: location }).outfitLocation).toEqual(location);
    expect(() => loadAppearanceConfig({ ...shipped, outfitLocation: { x: 1 } })).toThrow(/outfitLocation/);
  });

  it('shows body tattoos and facial implants to every origin on both bodies', () => {
    const config = loadAppearanceConfig(shipped);
    for (const sex of ['male', 'female'] as const) {
      for (const origin of origins) {
        expect(allowedOptions(config, sex, origin).map((o) => o.name)).toEqual(
          expect.arrayContaining(['body_tattoo', 'cyberware']),
        );
      }
    }
  });

  it('gives every shipped origin the shared wardrobe and a default outfit', () => {
    const config = loadAppearanceConfig(shipped);
    expect(config.outfits.default?.length).toBeGreaterThan(3);
    for (const id of origins) {
      const wardrobe = garmentsFor(config, id);
      expect(wardrobe.slice(0, config.outfits.default!.length)).toEqual(config.outfits.default);
      expect(wardrobe.length).toBeGreaterThan(1000);
      expect(config.defaultOutfit[id]?.length, id).toBeGreaterThan(0);
    }
  });

  it('honors an explicit empty wardrobe for one origin when allGarments is disabled', () => {
    const config = loadAppearanceConfig({
      ...shipped,
      allGarments: false,
      outfits: { ...shipped.outfits, corpo: [] },
      defaultOutfit: { ...shipped.defaultOutfit, corpo: [] },
    });
    expect(garmentsFor(config, 'corpo')).toEqual([]);
    expect(garmentsFor(config, 'streetkid')).toEqual(config.outfits.default);
  });

  it('flags the shipped female defaults as unverified', () => {
    const config = loadAppearanceConfig(shipped);
    expect(config.defaults.female.every((d) => d.unverified === true)).toBe(
      true,
    );
    expect(config.defaults.male.some((d) => d.unverified)).toBe(false);
  });

  it('rejects a rule that has both reserved and forbidden', () => {
    const bad = structuredClone(shipped);
    bad.rules = [
      { category: 'head', slot: 1, reserved: ['a'], forbidden: ['b'] },
    ];
    expect(() => loadAppearanceConfig(bad)).toThrow(/reserved/);
  });

  it('rejects a rule that has neither', () => {
    const bad = structuredClone(shipped);
    bad.rules = [{ category: 'head', slot: 1 }];
    expect(() => loadAppearanceConfig(bad)).toThrow(/reserved/);
  });

  it('rejects a rule or a default on an unknown option', () => {
    const bad = structuredClone(shipped);
    bad.rules = [{ category: 'head', slot: 9999, reserved: ['a'] }];
    expect(() => loadAppearanceConfig(bad)).toThrow(/unknown option/);
    const bad2 = structuredClone(shipped);
    bad2.defaults.male[0].slot = 9999;
    expect(() => loadAppearanceConfig(bad2)).toThrow(/unknown option/);
  });

  it('rejects a default garment missing from the wardrobe', () => {
    const bad = structuredClone(shipped);
    bad.defaultOutfit.ncpd = ['Items.DoesNotExist'];
    expect(() => loadAppearanceConfig(bad)).toThrow(/wardrobe/);
  });
});
