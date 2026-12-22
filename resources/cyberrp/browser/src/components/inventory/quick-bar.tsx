import clsx from 'clsx';
import type { InvView, UiAction } from '../../../../server/src/inventory/schemas';
import { ItemFace } from './item-face';

export interface QuickBarProps {
  view: InvView;
  busy: boolean;
  t(key: string, params?: Record<string, string | number>): string;
  name(item: string): string;
  act(action: UiAction): void;
}

const SLOTS = [
  { slot: 'heal', label: 'inventory.quickHeal' },
  { slot: 'throw', label: 'inventory.quickThrow' },
] as const;

/**
 * The two quick-access slots, square like the grid: one for healing, one for throwables, each
 * labelled. The cross empties a slot. An item with none left in the inventory shows as an empty
 * slot (it stays assigned and can be cleared).
 */
export function QuickBar({ view, busy, t, name, act }: QuickBarProps) {
  const owned = (item: string) => view.entries.reduce((n, e) => n + (e.item === item ? e.quantity : 0), 0);
  return (
    <section className="flex gap-2" aria-label={t('inventory.quick')}>
      {SLOTS.map(({ slot, label }) => {
        const assigned = view.quick[slot];
        const quantity = assigned ? owned(assigned) : 0;
        const shown = assigned && quantity > 0 ? assigned : null;
        return (
          <div key={slot} data-quick={slot} data-hover-id={shown ? view.entries.find(e => e.item === shown)?.id : undefined} data-stack={quantity}
            className={clsx('relative aspect-square w-20 border border-line bg-black/65 text-fg')}>
            <div className="flex h-full w-full flex-col items-center justify-between p-1 text-center normal-case"
              aria-label={shown ? name(shown) : t('inventory.emptySlot')}>
              {shown && <ItemFace view={view} item={shown} name={name} />}
            </div>
            <span className="pointer-events-none absolute left-1 top-0 text-xs text-dim" data-quick-label>{t(label)}</span>
            {shown && quantity > 1 && (
              <span className="pointer-events-none absolute bottom-0 right-1 text-xs text-neon" data-quick-quantity>{quantity}</span>
            )}
            {assigned && (
              <button type="button" className="absolute right-1 top-0 text-xs text-dim" disabled={busy} data-action="quickClear" aria-label={t('inventory.quickClear')}
                onClick={() => act({ action: 'quickSet', slot, item: null })}>✕</button>
            )}
          </div>
        );
      })}
    </section>
  );
}
