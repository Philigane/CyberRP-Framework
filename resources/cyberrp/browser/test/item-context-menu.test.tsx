import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { clampMenuPosition, clampQuantity, itemActionList, menuActions, resolveAction } from '../src/components/inventory/item-action-list';
import { HolsterStep, ItemContextMenu, PlayerStep, QuantityStep } from '../src/components/inventory/item-context-menu';
import { translate } from '../src/i18n';
import type { InvView } from '../../server/src/inventory/schemas';

const t = (key: string, params?: Record<string, string | number>) => translate('fr', key, params);
const jacket = { id: 4, item: 'Items.Jacket_01', quantity: 1, quality: null, parts: [], worn: false, equipSlot: null, metadata: null };
const view: InvView = {
  entries: [jacket, { ...jacket, id: 5, worn: true }],
  weight: 1, max: 60, quick: { heal: null, throw: null }, ground: [],
  nearby: [{ id: 7, name: 'Judy' }],
  catalog: { 'Items.Jacket_01': { category: 'clothing' }, 'Items.FirstAidWhiffV0': { category: 'consumable' }, 'Items.GrenadeFragRegular': { category: 'consumable' }, 'Items.FoodBurger': { category: 'consumable' }, 'rp:snack': { category: 'consumable' } },
} as InvView;
const ctx = (entry: typeof jacket) => ({ view, entry, busy: false, t });
const kinds = (specs: { kind: string }[]) => specs.map((s) => s.kind);

const stack = (item: string) => ({ ...jacket, id: 20, item, quantity: 3 });
describe('quick slots in the menu', () => {
  it('offers the heal slot for a healing item, not Use, and no numbered quick slot', () => {
    const specs = menuActions(ctx(stack('Items.FirstAidWhiffV0')));
    expect(kinds(specs)).toEqual(['quickSet', 'give', 'drop']);
    expect(specs[0]).toMatchObject({ label: 'Mettre en case soin', action: { action: 'quickSet', slot: 'heal', item: 'Items.FirstAidWhiffV0' }, disabled: false });
  });
  it('offers the throwable slot for a grenade, greyed once it is there', () => {
    const specs = menuActions(ctx(stack('Items.GrenadeFragRegular')));
    expect(kinds(specs)).toEqual(['quickSet', 'give', 'drop']);
    expect(specs[0]).toMatchObject({ label: 'Mettre en case lançable', action: { action: 'quickSet', slot: 'throw', item: 'Items.GrenadeFragRegular' }, disabled: false });
    const there = menuActions({ ...ctx(stack('Items.GrenadeFragRegular')), view: { ...view, quick: { heal: null, throw: 'Items.GrenadeFragRegular' } } });
    expect(there[0]!.disabled).toBe(true);
  });
  it('offers Use for food and other consumables, with no quick slot', () => {
    expect(kinds(menuActions(ctx(stack('Items.FoodBurger'))))).toEqual(['use', 'give', 'drop']);
    expect(kinds(menuActions(ctx(stack('rp:snack'))))).toEqual(['use', 'give', 'drop']);
  });
});

describe('item actions list', () => {
  it('offers Porter for a jacket and Ôter for a worn one', () => {
    expect(kinds(menuActions(ctx(view.entries[0])))).toEqual(['wear', 'give', 'drop']);
    expect(kinds(menuActions(ctx(view.entries[1])))).toEqual(['unwear', 'give', 'drop']);
  });
  it('sends the same action the shared list builds', () => {
    const list = itemActionList({ ...ctx(view.entries[0]), n: 1, giveTo: 7 });
    expect(menuActions(ctx(view.entries[0])).map((s) => s.action)).toEqual(list.map((s) => s.action));
  });
  it('asks the quantity of a give and a drop only for a pile of several units', () => {
    const pile = { ...jacket, id: 8, quantity: 5 };
    const specs = menuActions(ctx(pile));
    expect(specs.find((s) => s.kind === 'drop')?.askQuantity).toBe(5);
    expect(specs.find((s) => s.kind === 'give')?.askQuantity).toBe(5);
    expect(menuActions(ctx(jacket)).some((s) => s.askQuantity)).toBe(false);
  });
  it('names the only player nearby, lists several and greys the give with nobody', () => {
    const give = (nearby: InvView['nearby']) => menuActions({ ...ctx(jacket), view: { ...view, nearby } }).find((s) => s.kind === 'give')!;
    expect(give([{ id: 7, name: 'Judy' }]).label).toBe('Donner (Judy)');
    expect(give([{ id: 7, name: 'Judy' }]).choosePlayer).toBeUndefined();
    const two = give([{ id: 7, name: 'Judy' }, { id: 9, name: 'Panam' }]);
    expect(two.label).toBe('Donner');
    expect(two.choosePlayer?.map((p) => p.name)).toEqual(['Judy', 'Panam']);
    expect(give([]).disabled).toBe(true);
  });
  it('builds the final action with the clamped quantity and the chosen player', () => {
    const pile = { ...jacket, id: 8, quantity: 5 };
    const specs = menuActions({ ...ctx(pile), view: { ...view, nearby: [{ id: 7, name: 'Judy' }, { id: 9, name: 'Panam' }] } });
    const give = specs.find((s) => s.kind === 'give')!;
    const drop = specs.find((s) => s.kind === 'drop')!;
    expect(resolveAction(give, { n: 3, targetId: 9 })).toMatchObject({ action: 'give', targetId: 9, n: 3, entryId: 8 });
    expect(resolveAction(drop, { n: 99 })).toMatchObject({ action: 'drop', n: 5 });
    expect(resolveAction(drop, { n: 0 })).toMatchObject({ n: 1 });
    expect(clampQuantity(Number.NaN, 5)).toBe(1);
    expect(clampQuantity(2.7, 5)).toBe(2);
  });
  it('disables every action while busy and the give without a player near', () => {
    expect(menuActions({ ...ctx(view.entries[0]), busy: true }).every((s) => s.disabled)).toBe(true);
    const alone = menuActions({ ...ctx(view.entries[0]), view: { ...view, nearby: [] } });
    expect(alone.find((s) => s.kind === 'give')?.disabled).toBe(true);
  });
});

describe('context menu', () => {
  it('renders one menu item per action with the player the give goes to', () => {
    const html = renderToStaticMarkup(
      <ItemContextMenu x={10} y={20} title="Veste" actions={menuActions(ctx(view.entries[0]))} onAction={() => {}} onClose={() => {}} />,
    );
    expect(html).toContain('data-context-menu');
    expect(html).toContain('data-menu-action="wear"');
    expect(html).toContain('Donner (Judy)');
    expect(html).toContain('data-menu-action="drop"');
    expect(html).toContain('left:10px');
  });
  it('renders the quantity field with its OK button and the player names', () => {
    const drop = menuActions(ctx({ ...jacket, quantity: 5 })).find((s) => s.kind === 'drop')!;
    const html = renderToStaticMarkup(<QuantityStep spec={drop} label="Quantité" onConfirm={() => {}} />);
    expect(html).toContain('max="5"');
    expect(html).toContain('min="1"');
    expect(html).toContain('data-menu-ok');
    const players = renderToStaticMarkup(<PlayerStep players={[{ id: 7, name: 'Judy' }, { id: 9, name: 'Panam' }]} onPick={() => {}} />);
    expect(players).toContain('Judy');
    expect(players).toContain('Panam');
  });
  it('keeps the menu inside the screen', () => {
    expect(clampMenuPosition(1900, 1000, 160, 200, 1920, 1080)).toEqual({ x: 1752, y: 872 });
    expect(clampMenuPosition(-5, 4, 160, 200, 1920, 1080)).toEqual({ x: 8, y: 8 });
    expect(clampMenuPosition(100, 100, 160, 200, 1920, 1080)).toEqual({ x: 100, y: 100 });
  });
});

describe('body placement menu', () => {
  const weapon = { ...jacket, item: 'Items.Preset_Unity_Default', equipSlot: '1' };
  const weaponView: InvView = { ...view, catalog: { [weapon.item]: { category: 'weapon' } } };
  const context = { view: weaponView, entry: weapon, busy: false, t, family: 'pistol' as const };
  it('only offers the step for equipped weapons with a known family', () => {
    expect(menuActions(context).find(s => s.kind === 'holster')?.label).toBe('Emplacement visible');
    expect(menuActions({ ...context, family: undefined }).some(s => s.kind === 'holster')).toBe(false);
    expect(menuActions({ ...context, entry: { ...weapon, equipSlot: null } }).some(s => s.kind === 'holster')).toBe(false);
    expect(menuActions({ ...context, view }).some(s => s.kind === 'holster')).toBe(false);
  });
  it('lists only family choices, disabling the current choice', () => {
    const spec = menuActions({ ...context, entry: { ...weapon, metadata: { holster: 'hipLeft' } } }).find(s => s.kind === 'holster')!;
    const choices = spec.chooseHolster!;
    expect(choices.map(c => c.label)).toEqual(['Hanche droite', 'Hanche gauche', 'Bas du dos']);
    expect(choices.map(c => c.disabled)).toEqual([false, true, false]);
    expect(resolveAction(choices[0])).toEqual({ action: 'holster', entryId: weapon.id, slot: 'hipRight' });
    const html = renderToStaticMarkup(<HolsterStep choices={choices} onPick={() => {}} />);
    expect(html).toContain('role="menuitemradio" aria-checked="true" disabled="" data-menu-holster="hipLeft"');
    expect(html).not.toContain('Automatique');
    expect(menuActions(context).find(s => s.kind === 'holster')!.chooseHolster![0].disabled).toBe(true);
    expect(menuActions({ ...context, busy: true }).find(s => s.kind === 'holster')!.chooseHolster!.every(c => c.disabled)).toBe(true);
  });
  it('uses the blade labels and every rifle variant in both languages', () => {
    const choices = (family: 'blade' | 'rifle', locale: 'fr' | 'en') => menuActions({ ...context, family,
      t: key => translate(locale, key) }).find(s => s.kind === 'holster')!.chooseHolster!.map(c => c.label);
    expect(choices('blade', 'fr')).toEqual(['Holster droite', 'Holster gauche', 'Dos']);
    expect(choices('blade', 'en')).toEqual(['Right holster', 'Left holster', 'Back']);
    expect(choices('rifle', 'en')).toEqual(['Back left, tilted', 'Back right, tilted', 'Back left, straight', 'Back right, straight']);
    expect(choices('rifle', 'fr')).toEqual(['Dos gauche incliné', 'Dos droite incliné', 'Dos gauche droit', 'Dos droite droit']);
  });
});

describe('explicit holster swaps', () => {
  const blade = { ...jacket, id: 1, item: 'blade', equipSlot: '1' };
  const pistol = { ...jacket, id: 2, item: 'pistol', equipSlot: '2' };
  const rifle = { ...jacket, id: 3, item: 'rifle', equipSlot: '3' };
  const families = { blade: 'blade', pistol: 'pistol', rifle: 'rifle' } as const;
  const pick = (entries: InvView['entries'], slot: string) => {
    const spec = menuActions({ view: { ...view, entries, catalog: { blade: { category: 'weapon' } } },
      entry: blade, family: 'blade', families, busy: false, t }).find(s => s.kind === 'holster')!;
    return resolveAction(spec.chooseHolster!.find(s => s.key === slot)!);
  };
  it('swaps a pistol from the right hip to the blade previous left hip', () => {
    expect(pick([blade, pistol], 'hipRight')).toEqual({ action: 'holster', entryId: 1, slot: 'hipRight', swap: { entryId: 2, slot: 'hipLeft' } });
  });
  it('offers Dos for a katana without swapping a rifle on backLeftTilted', () => {
    const katana = { ...blade, item: 'Items.Preset_Katana_Default' };
    const equippedRifle = { ...rifle, metadata: { holster: 'backLeftTilted' } };
    const spec = menuActions({ view: { ...view, entries: [equippedRifle, katana],
      catalog: { [katana.item]: { category: 'weapon' } } }, entry: katana,
      family: 'blade', families: { ...families, [katana.item]: 'blade' }, busy: false, t })
      .find(s => s.kind === 'holster')!;
    const choice = spec.chooseHolster!.find(s => s.label === 'Dos')!;
    expect(choice.disabled).toBe(false);
    expect(resolveAction(choice)).toEqual({ action: 'holster', entryId: katana.id, slot: 'back' });
  });
  it('still swaps rifles between their two back sides', () => {
    const other = { ...rifle, id: 4, metadata: { holster: 'backRightStraight' } };
    const spec = menuActions({ view: { ...view, entries: [rifle, other], catalog: { rifle: { category: 'weapon' } } },
      entry: rifle, family: 'rifle', families, busy: false, t }).find(s => s.kind === 'holster')!;
    expect(resolveAction(spec.chooseHolster!.find(s => s.key === 'backRightTilted')!))
      .toEqual({ action: 'holster', entryId: rifle.id, slot: 'backRightTilted', swap: { entryId: other.id, slot: 'backLeftTilted' } });
  });
  it('omits a blade back swap even when both rifle sides are occupied', () => {
    expect(pick([blade, rifle, { ...rifle, id: 4, metadata: { holster: 'backRightStraight' } }], 'back'))
      .toEqual({ action: 'holster', entryId: 1, slot: 'back' });
  });
  it('ignores unequipped weapons and unknown families', () => {
    expect(pick([blade, { ...pistol, equipSlot: null }, { ...pistol, id: 4, item: 'unknown' }], 'hipRight'))
      .toEqual({ action: 'holster', entryId: 1, slot: 'hipRight' });
  });
  it('uses the default for an incompatible stored choice on the conflicting weapon', () => {
    expect(pick([blade, { ...pistol, metadata: { holster: 'back' } }], 'hipRight'))
      .toMatchObject({ swap: { entryId: 2, slot: 'hipLeft' } });
  });
});
