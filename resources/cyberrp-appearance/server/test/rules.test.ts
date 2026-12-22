import { describe, expect, it, vi } from 'vitest';
import { loadAppearanceConfig, type AppearanceConfig } from '../src/config';
import {
  allowedOptions,
  defaultOutfitFor,
  defaultsFor,
  garmentsFor,
  isValueAllowed,
  stripForbidden,
  validateAppearance,
  validateOutfit,
} from '../src/rules';

const text = (s: string) => ({ fr: s, en: s });

const miniRaw = {
  options: [
    { category: 'head', slot: 1, name: 'skin_color', group: 'skin', label: text('Skin') },
    { category: 'body', slot: 5, name: 'body_tattoo', group: 'tattoos', label: text('Tattoo') },
    { category: 'head', slot: 253, name: 'cyberware', group: 'implants', label: text('Implant') },
    { category: 'head', slot: 39, name: 'hairstyle', group: 'hair', label: text('Hair') },
    { category: 'head', slot: 290, name: 'piercings', group: 'face', label: text('Piercings') },
    { category: 'body', slot: 20, name: 'genitals', group: 'body', label: text('G'), sex: 'male' },
  ],
  rules: [
    { category: 'body', slot: 5, reserved: ['tyger_claws'] },
    { category: 'head', slot: 253, reserved: ['maelstrom'], values: [3, 4] },
    { category: 'head', slot: 290, forbidden: ['arasaka'] },
  ],
  defaults: {
    male: [
      { category: 'head', slot: 1, index: 2 },
      { category: 'head', slot: 253, index: 3 },
      { category: 'body', slot: 20, index: 0 },
    ],
    female: [{ category: 'head', slot: 1, index: 1, unverified: true }],
  },
  outfits: {
    ncpd: [
      { record: 'Items.Cap', area: 'head' },
      { record: 'Items.Vest', area: 'outer_chest' },
      { record: 'Items.Coat', area: 'outer_chest' },
      { record: 'Items.Boots', area: 'feet' },
    ],
    arasaka: [{ record: 'Items.Suit', area: 'outer_chest' }],
  },
  defaultOutfit: { ncpd: ['Items.Vest', 'Items.Boots'], arasaka: ['Items.Suit'] },
};

const mini = (): AppearanceConfig => loadAppearanceConfig(structuredClone(miniRaw));

const keys = (views: { category: string; slot: number }[]) =>
  views.map((v) => `${v.category}:${v.slot}`);

describe('allowedOptions', () => {
  const config = mini();

  it('shows a reserved option to its origin only', () => {
    expect(keys(allowedOptions(config, 'male', 'tyger_claws'))).toContain('body:5');
    expect(keys(allowedOptions(config, 'male', 'ncpd'))).not.toContain('body:5');
  });

  it('keeps an option with blocked values visible and exposes the values', () => {
    const view = allowedOptions(config, 'male', 'ncpd').find((v) => v.slot === 253)!;
    expect(view.blockedValues).toEqual([3, 4]);
    expect(isValueAllowed(view, 3)).toBe(false);
    expect(isValueAllowed(view, 5)).toBe(true);
    const own = allowedOptions(config, 'male', 'maelstrom').find((v) => v.slot === 253)!;
    expect(own.blockedValues).toEqual([]);
  });

  it('removes a forbidden option for the listed origin only', () => {
    expect(keys(allowedOptions(config, 'male', 'arasaka'))).not.toContain('head:290');
    expect(keys(allowedOptions(config, 'male', 'ncpd'))).toContain('head:290');
  });

  it('hides an option restricted to the other sex', () => {
    expect(keys(allowedOptions(config, 'female', 'ncpd'))).not.toContain('body:20');
    expect(keys(allowedOptions(config, 'male', 'ncpd'))).toContain('body:20');
  });

  it('orders the options by display group', () => {
    const groups = allowedOptions(config, 'male', 'tyger_claws').map((v) => v.group);
    expect(groups).toEqual(['face', 'skin', 'hair', 'tattoos', 'implants', 'body']);
  });
});

describe('validateAppearance', () => {
  const config = mini();
  const opt = (slot: number, index: number, name = 'skin_color', category = 'head') => ({
    category: category as 'head',
    slot,
    name,
    index,
  });

  it('accepts a legal appearance', () => {
    expect(validateAppearance(config, 'male', 'ncpd', [opt(1, 2)])).toEqual({ ok: true });
  });

  it('refuses an option outside the table', () => {
    expect(validateAppearance(config, 'male', 'ncpd', [opt(99, 0, 'nope')])).toEqual({
      ok: false,
      key: 'appearance.error_unknown_option',
    });
  });

  it('refuses a name that differs from the table', () => {
    expect(validateAppearance(config, 'male', 'ncpd', [opt(1, 0, 'other')])).toEqual({
      ok: false,
      key: 'appearance.error_unknown_option',
    });
  });

  it('refuses a forbidden value and a reserved option', () => {
    const forbidden = { ok: false, key: 'appearance.error_forbidden' };
    expect(validateAppearance(config, 'male', 'ncpd', [opt(253, 3, 'cyberware')])).toEqual(
      forbidden,
    );
    expect(validateAppearance(config, 'male', 'ncpd', [opt(5, 1, 'body_tattoo', 'body')])).toEqual(
      forbidden,
    );
  });

  it('refuses a negative or non-integer index', () => {
    expect(validateAppearance(config, 'male', 'ncpd', [opt(1, -1)]).ok).toBe(false);
    expect(validateAppearance(config, 'male', 'ncpd', [opt(1, 1.5)]).ok).toBe(false);
  });
});

describe('stripForbidden', () => {
  it('removes exactly the refused entries', () => {
    const config = mini();
    const kept = { category: 'head' as const, slot: 1, name: 'skin_color', index: 2 };
    const blockedValue = { category: 'head' as const, slot: 253, name: 'cyberware', index: 4 };
    const okValue = { category: 'head' as const, slot: 253, name: 'cyberware', index: 6 };
    const reserved = { category: 'body' as const, slot: 5, name: 'body_tattoo', index: 1 };
    expect(stripForbidden(config, 'male', 'ncpd', [kept, blockedValue, okValue, reserved])).toEqual(
      [kept, okValue],
    );
  });
});

describe('defaultsFor', () => {
  it('ignores and logs a forbidden default', () => {
    const log = vi.fn();
    const result = defaultsFor(mini(), 'male', 'ncpd', log);
    expect(result).toEqual([
      { category: 'head', slot: 1, name: 'skin_color', index: 2 },
      { category: 'body', slot: 20, name: 'genitals', index: 0 },
    ]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain('head:253');
  });

  it('keeps the default when the origin may use it', () => {
    const log = vi.fn();
    expect(defaultsFor(mini(), 'male', 'maelstrom', log).map((o) => o.slot)).toEqual([1, 253, 20]);
    expect(log).not.toHaveBeenCalled();
  });
});

describe('unverified defaults', () => {
  it('keeps the flag through loading and warns once when returning them', () => {
    const config = mini();
    expect(config.defaults.female[0].unverified).toBe(true);
    expect(config.defaults.male[0].unverified).toBeUndefined();
    const log = vi.fn();
    defaultsFor(config, 'female', 'ncpd', log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/unverified/);
  });

  it('does not warn when no returned default is unverified', () => {
    const log = vi.fn();
    defaultsFor(mini(), 'male', 'maelstrom', log);
    expect(log).not.toHaveBeenCalled();
  });
});

describe('outfits', () => {
  const config = mini();

  it('lists the garments of a origin, and none for an absent origin', () => {
    expect(garmentsFor(config, 'ncpd')).toHaveLength(4);
    expect(garmentsFor(config, 'mox')).toEqual([]);
    expect(validateOutfit(config, 'mox', [])).toEqual({ ok: true });
    expect(defaultOutfitFor(config, 'mox', vi.fn())).toEqual([]);
  });

  it('accepts an empty outfit and a legal one', () => {
    expect(validateOutfit(config, 'ncpd', [])).toEqual({ ok: true });
    expect(validateOutfit(config, 'ncpd', ['Items.Cap', 'Items.Vest'])).toEqual({ ok: true });
  });

  it('refuses two garments on the same slot', () => {
    expect(validateOutfit(config, 'ncpd', ['Items.Vest', 'Items.Coat']).ok).toBe(false);
  });

  it('refuses a garment of another origin or an unknown one', () => {
    expect(validateOutfit(config, 'ncpd', ['Items.Suit']).ok).toBe(false);
    expect(validateOutfit(config, 'ncpd', ['Items.Nope']).ok).toBe(false);
  });

  it('ignores and logs a default garment that is not permitted', () => {
    // Bypasses the loader's cross-check to model a stale default at runtime.
    const bad: AppearanceConfig = {
      ...config,
      defaultOutfit: { ncpd: ['Items.Vest', 'Items.Coat', 'Items.Ghost'] },
    };
    const log = vi.fn();
    expect(defaultOutfitFor(bad, 'ncpd', log)).toEqual(['Items.Vest']);
    expect(log).toHaveBeenCalledTimes(2);
  });
});
