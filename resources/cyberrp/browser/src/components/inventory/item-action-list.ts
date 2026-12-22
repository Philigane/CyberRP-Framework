import { OUTFIT } from '../../../../shared/outfit';
import { HOLSTER_CHOICES, effectiveHolster, holsterChoice, holsterSpot, type HolsterFamily } from '../../../../server/src/inventory/holster';
import type { InvView, UiAction } from '../../../../server/src/inventory/schemas';

import { isHealItem, isThrowItem } from '../../../../server/src/inventory/quick';

type Entry = InvView['entries'][number];
type T = (key: string, params?: Record<string, string | number>) => string;

export interface ActionSpec {
  key: string;
  /** the data-action attribute of the button */
  kind: UiAction['action'];
  label: string;
  action: UiAction;
  disabled: boolean;
  tone: 'primary' | 'ghost' | 'danger';
  /** size of the pile when a give or a drop must ask how many units (more than one) */
  askQuantity?: number;
  /** the placement choices shown in the second step */
  chooseHolster?: ActionSpec[];
  /** the players a give must choose among (more than one nearby) */
  choosePlayer?: { id: number; name: string }[];
}

export interface ActionContext {
  view: InvView;
  family?: HolsterFamily;
  families?: Readonly<Record<string, HolsterFamily>>;
  entry: Entry;
  busy: boolean;
  t: T;
  /** quantity of a give or a drop */
  n: number;
  /** the player a give goes to, null when nobody is near */
  giveTo: number | null;
}

/** What can be done with an item: the one list behind the right-click menu. */
export function itemActionList({ view, entry, busy, t, n, giveTo, family, families = {} }: ActionContext): ActionSpec[] {
  const category = view.catalog[entry.item]?.category ?? 'misc';
  const list: ActionSpec[] = [];
  const add = (spec: Omit<ActionSpec, 'disabled' | 'tone'> & Partial<Pick<ActionSpec, 'disabled' | 'tone'>>) =>
    list.push({ tone: 'primary', ...spec, disabled: busy || !!spec.disabled });

  if (entry.item === OUTFIT) {
    add({ key: 'use', kind: 'use', label: t('inventory.use'), action: { action: 'use', entryId: entry.id } });
    add({ key: 'outfitRename', kind: 'outfitRename', label: t('outfit.rename'), tone: 'ghost',
      action: { action: 'outfitRename', entryId: entry.id, name: String(entry.metadata?.name ?? t('outfit.default')) } });
  }
  if (category === 'clothing') {
    if (entry.worn) add({ key: 'unwear', kind: 'unwear', label: t('inventory.unwear'), action: { action: 'unwear', entryId: entry.id }, tone: 'ghost' });
    else add({ key: 'wear', kind: 'wear', label: t('inventory.wear'), action: { action: 'wear', entryId: entry.id } });
  }
  if (category === 'weapon') {
    for (const slot of [1, 2, 3] as const) {
      const here = entry.equipSlot === String(slot);
      add({ key: 'equip' + slot, kind: 'equip', label: t('inventory.equip', { slot }), action: { action: 'equip', entryId: entry.id, slot },
        tone: here ? 'primary' : 'ghost', disabled: here });
    }
    if (entry.equipSlot) add({ key: 'unequip', kind: 'unequip', label: t('inventory.unequip'), action: { action: 'unequip', entryId: entry.id }, tone: 'ghost' });
  }
  if (category === 'weapon' && entry.equipSlot && family) {
    const current = effectiveHolster(family, holsterChoice(entry.metadata));
    const equipped = view.entries.flatMap(other => {
      const otherFamily = families[other.item];
      return other.id !== entry.id && other.equipSlot && otherFamily
        ? [{ entry: other, family: otherFamily, slot: effectiveHolster(otherFamily, holsterChoice(other.metadata)) }] : [];
    });
    add({ key: 'holster', kind: 'holster', label: t('inventory.holster'),
      action: { action: 'holster', entryId: entry.id, slot: current }, tone: 'ghost',
      chooseHolster: HOLSTER_CHOICES[family].map<ActionSpec>(slot => {
        const other = equipped.find(other => holsterSpot(other.slot) === holsterSpot(slot));
        let swap: Extract<UiAction, { action: 'holster' }>['swap'];
        if (other) {
          const choices = HOLSTER_CHOICES[other.family];
          const used = new Set([holsterSpot(slot), ...equipped.filter(w => w !== other).map(w => holsterSpot(w.slot))]);
          const replacement = choices.includes(current) ? current : choices.find(choice => !used.has(holsterSpot(choice)));
          if (replacement) swap = { entryId: other.entry.id, slot: replacement };
        }
        return {
          key: slot, kind: 'holster',
          label: t('inventory.holsterSlot.' + slot + '.' + family),
          action: { action: 'holster', entryId: entry.id, slot, ...(swap ? { swap } : {}) },
          disabled: busy || current === slot, tone: current === slot ? 'primary' : 'ghost',
        };
      }),
    });
  }
  if (category === 'consumable') {
    // Healing items and grenades go through their quick slot and the game's keys, never through "Use".
    const slot = isHealItem(entry.item) ? 'heal' : isThrowItem(entry.item) ? 'throw' : null;
    if (slot) add({
      key: 'quickSet', kind: 'quickSet', label: t(slot === 'heal' ? 'inventory.quickSetHeal' : 'inventory.quickSetThrow'),
      action: { action: 'quickSet', slot, item: entry.item }, tone: 'ghost', disabled: view.quick[slot] === entry.item,
    });
    else add({ key: 'use', kind: 'use', label: t('inventory.use'), action: { action: 'use', entryId: entry.id } });
  }
  add({
    key: 'give', kind: 'give', label: t('inventory.give'), tone: 'ghost', disabled: giveTo === null,
    action: { action: 'give', targetId: giveTo ?? 0, entryId: entry.id, item: undefined, n },
  });
  add({ key: 'drop', kind: 'drop', label: t('inventory.drop'), tone: 'danger', action: { action: 'drop', entryId: entry.id, item: undefined, n } });
  return list;
}

/**
 * The right-click menu's list. A give goes straight to the only player nearby (named in its
 * label); with several, the menu asks which one. A give or a drop of a pile of more than one
 * unit asks how many.
 */
export function menuActions(ctx: Omit<ActionContext, 'n' | 'giveTo'>): ActionSpec[] {
  const { nearby } = ctx.view;
  const first = nearby[0];
  const pile = ctx.entry.quantity > 1 ? ctx.entry.quantity : undefined;
  return itemActionList({ ...ctx, n: 1, giveTo: first?.id ?? null }).map((spec) => {
    if (spec.kind === 'give') {
      return {
        ...spec,
        label: nearby.length === 1 ? `${spec.label} (${first.name})` : spec.label,
        ...(nearby.length > 1 ? { choosePlayer: nearby } : {}),
        ...(pile ? { askQuantity: pile } : {}),
      };
    }
    return spec.kind === 'drop' && pile ? { ...spec, askQuantity: pile } : spec;
  });
}

/** A quantity typed in the menu, kept between 1 and the pile (1 when it is not a number). */
export function clampQuantity(value: number, max: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(Math.floor(value), Math.max(1, max)));
}

/** The action a menu entry sends once the quantity and the player are known. */
export function resolveAction(spec: ActionSpec, choice: { n?: number; targetId?: number } = {}): UiAction {
  const { action } = spec;
  if (action.action !== 'give' && action.action !== 'drop') return action;
  const n = clampQuantity(choice.n ?? 1, spec.askQuantity ?? 1);
  return action.action === 'give'
    ? { ...action, n, targetId: choice.targetId ?? action.targetId }
    : { ...action, n };
}

/** Keeps a menu of `width` x `height` opened at (x, y) inside the viewport. */
export function clampMenuPosition(x: number, y: number, width: number, height: number, viewportWidth: number, viewportHeight: number, margin = 8) {
  return {
    x: Math.max(margin, Math.min(x, viewportWidth - width - margin)),
    y: Math.max(margin, Math.min(y, viewportHeight - height - margin)),
  };
}
