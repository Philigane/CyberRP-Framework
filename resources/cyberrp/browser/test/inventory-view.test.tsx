import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InventoryScreen } from '../src/components/inventory/inventory-screen';
import type { InvView } from '../../server/src/inventory/schemas';

const view: InvView = {
  entries: [
    { id: 1, item: 'Items.Preset_Lexington_Default', quantity: 1, quality: 'Rare', parts: [{ slot: 'AttachmentSlots.Scope', item: 'Items.Scope_01' }], worn: false, equipSlot: '1', metadata: null },
    { id: 2, item: 'Items.TShirt_01', quantity: 1, quality: null, parts: [], worn: true, equipSlot: null, metadata: null },
    { id: 3, item: 'rp:burger', quantity: 3, quality: null, parts: [], worn: false, equipSlot: null, metadata: null },
  ],
  weight: 4.5, max: 60,
  quick: { heal: null, throw: null },
  ground: [], nearby: [],
  catalog: {
    'Items.Preset_Lexington_Default': { category: 'weapon' },
    'Items.TShirt_01': { category: 'clothing' },
    'rp:burger': { category: 'consumable', labels: { fr: 'Burger', en: 'Burger' } },
  },
};

const names = { 'Items.Preset_Lexington_Default': 'Lexington', 'Items.TShirt_01': 'T-shirt' };
const gear = { vview: { allowed: true, on: true } };
const render = (v: InvView = view, extra: Partial<Parameters<typeof InventoryScreen>[0]> = {}) =>
  renderToStaticMarkup(<InventoryScreen view={v} names={names} selected={1} locale="fr" {...extra} />);

describe('inventory screen', () => {
  it('renders the filters, weight and items, with no action panel', () => {
    const html = render();
    for (const label of ['Tout', 'Armes', 'Vêtements', 'Consommables', 'Munitions', 'Argent', 'Divers']) expect(html).toContain(label);
    expect(html).toContain('4.5 / 60 kg');
    expect(html).toContain('Lexington');
    expect(html).toContain('Burger');
    expect(html).not.toContain('data-action="give"');
    expect(html).not.toContain('data-action="drop"');
  });

  it('shows the picture of an item that has one and the category icon with a name otherwise', () => {
    const v: InvView = {
      ...view,
      entries: [
        { id: 5, item: 'Items.Boots_03_old_01', quantity: 1, quality: null, parts: [], worn: false, equipSlot: null, metadata: null },
        { id: 6, item: 'Items.NoSuchRecord', quantity: 1, quality: null, parts: [], worn: false, equipSlot: null, metadata: null },
      ],
      catalog: { 'Items.Boots_03_old_01': { category: 'clothing' }, 'Items.NoSuchRecord': { category: 'misc' } },
    };
    const html = render(v, { names: {}, selected: null });
    expect(html.match(/data-item-image/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Boots 03 old 01"');
    expect(html).toContain('No Such Record');
  });

  it('renders the armor and weapon slots with six disabled eye buttons', () => {
    const html = render(view, gear);
    for (const label of ['Tête', 'Visage', 'Torse extérieur', 'Torse intérieur', 'Jambes', 'Pieds']) expect(html).toContain(label);
    expect(html.match(/<button[^>]*data-eye=/g)).toHaveLength(6);
    expect(html.match(/<button[^>]*disabled=""[^>]*data-eye=/g)).toHaveLength(6);
    expect(html.match(/data-weapon-slot=/g)).toHaveLength(3);
  });

  it('puts a worn jacket in its armor slot', () => {
    const jacket: InvView = {
      ...view,
      entries: [{ id: 4, item: 'Items.Jacket_01', quantity: 1, quality: null, parts: [], worn: true, equipSlot: null, metadata: null, area: 'outer_chest' }],
      catalog: { 'Items.Jacket_01': { category: 'clothing' } },
    };
    const html = render(jacket, { names: { 'Items.Jacket_01': 'Veste' }, selected: null, ...gear });
    const slot = html.slice(html.indexOf('data-slot="outer_chest"'));
    expect(slot.slice(0, slot.indexOf('data-slot="inner_chest"'))).toContain('Veste');
  });

  it('keeps the profile button clickable when the virtual view is not allowed, with the unavailable tooltip', () => {
    const html = render();
    expect(html.match(/<button[^>]*data-profile/g)).toHaveLength(1);
    expect(html).not.toMatch(/<button[^>]*data-profile[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*data-profile[^>]*title="Profil indisponible"/);
    expect(html).toMatch(/<button[^>]*data-profile[^>]*aria-pressed="false"/);
    const allowed = render(view, { vview: { allowed: true, on: false } });
    expect(allowed).not.toMatch(/<button[^>]*data-profile[^>]*disabled=""/);
    expect(allowed).toMatch(/<button[^>]*data-profile[^>]*title="Profil"/);
  });

  it('shows the equipment column only while the profile is open', () => {
    const closed = render();
    expect(closed).not.toContain('data-weapon-slot');
    expect(closed).not.toContain('data-eye=');
    const open = render(view, gear);
    expect(open.match(/data-weapon-slot=/g)).toHaveLength(3);
    expect(open).toMatch(/<button[^>]*data-profile[^>]*aria-pressed="true"/);
    expect(render(view, { vview: { allowed: false, on: true } })).toContain('data-weapon-slot');
  });

  it('draws the profile button opaque and above the tabs', () => {
    const cls = render().match(/<button[^>]*data-profile[^>]*class="([^"]*)"/)![1];
    expect(cls).toMatch(/(^| )bg-black( |$)/);
    expect(cls).toMatch(/(^| )z-10( |$)/);
  });

  it('pins the item grid panel to the top of its column, so filtering does not move the tabs', () => {
    const cls = render().match(/<div class="([^"]*)" data-column="items"/)![1];
    expect(cls).toContain('justify-start');
    expect(cls).not.toContain('justify-center');
  });

  it('separates the armor block from the weapon block', () => {
    const html = render(view, gear);
    const armor = html.indexOf('data-equip-group="armor"');
    const weapons = html.indexOf('data-equip-group="weapons"');
    expect(armor).toBeGreaterThan(-1);
    expect(weapons).toBeGreaterThan(armor);
    expect(html.indexOf('data-slot="head"')).toBeGreaterThan(armor);
    expect(html.indexOf('data-slot="feet"')).toBeLessThan(weapons);
    expect(html.indexOf('data-weapon-slot="1"')).toBeGreaterThan(weapons);
    expect(html).toMatch(/<section[^>]*gap-5/);
  });

  it('attaches a round profile button to the item grid panel, outside the footer', () => {
    const html = render();
    const footer = html.slice(html.indexOf('<footer'));
    expect(footer).not.toContain('data-profile');
    const before = html.slice(0, html.indexOf('data-profile'));
    expect(before.lastIndexOf('aria-label="Inventaire"')).toBeGreaterThan(-1);
    expect(html.match(/<button[^>]*data-profile[^>]*rounded-full/)).not.toBeNull();
    expect(html).toContain('4.5 / 60 kg</p></section><button type="button" data-profile');
  });

  it('draws exactly two labelled quick slots, heal then throwable, empty by default', () => {
    const html = render();
    const bar = html.slice(html.indexOf('<footer'));
    expect(bar.match(/data-quick="/g)).toHaveLength(2);
    expect(bar.indexOf('data-quick="heal"')).toBeLessThan(bar.indexOf('data-quick="throw"'));
    expect(bar).toContain('Soin');
    expect(bar).toContain('Lançable');
    expect(bar).not.toContain('data-item-image');
    expect(bar).not.toContain('data-action="quickClear"');
    expect(bar).not.toContain('data-action="quickActive"');
  });

  it('draws a filled slot with its icon and quantity, and a cross to empty it', () => {
    const v: InvView = {
      ...view,
      entries: [...view.entries,
        { id: 9, item: 'Items.FirstAidWhiffV0', quantity: 4, quality: null, parts: [], worn: false, equipSlot: null, metadata: null }],
      quick: { heal: 'Items.FirstAidWhiffV0', throw: null },
      catalog: { ...view.catalog, 'Items.FirstAidWhiffV0': { category: 'consumable' } },
    };
    const html = render(v);
    const bar = html.slice(html.indexOf('<footer'));
    const heal = bar.slice(bar.indexOf('data-quick="heal"'), bar.indexOf('data-quick="throw"'));
    expect(heal).toContain('data-quick-quantity');
    expect(heal).toContain('>4<');
    expect(heal).toContain('data-action="quickClear"');
    expect(bar.slice(bar.indexOf('data-quick="throw"'))).not.toContain('data-action="quickClear"');
  });

  it('draws a slot whose item has none left as an empty one, still clearable', () => {
    const v: InvView = { ...view, quick: { heal: null, throw: 'Items.GrenadeFragRegular' } };
    const html = render(v);
    const slot = html.slice(html.indexOf('data-quick="throw"'));
    expect(slot).not.toContain('data-item-image');
    expect(slot).not.toContain('data-quick-quantity');
    expect(slot).toContain('data-action="quickClear"');
  });
});

it.each(['fr', 'en'] as const)('shows each chip plate in its localized name and tooltip (%s)', locale => {
  const chips: InvView = { ...view, entries: ['NC-0001-AA', 'NC-0002-AA'].map((plate, i) => ({
    id: i + 1, item: 'vehicle_chip', quantity: 1, quality: null, parts: [], worn: false, equipSlot: null, metadata: { plate },
  })), catalog: { vehicle_chip: { category: 'misc', labels: { fr: 'Puce · {plate}', en: 'Chip · {plate}' } } } };
  const html = render(chips, { locale });
  for (const plate of ['NC-0001-AA', 'NC-0002-AA']) {
    const label = `${locale === 'fr' ? 'Puce' : 'Chip'} · ${plate}`;
    expect(html).toContain(`aria-label="${label}"`);
    expect(html).toContain(`>${label}</span>`);
  }
  expect(html).not.toContain('{plate}');
});
