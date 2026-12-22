import clsx from 'clsx';
import { useState } from 'react';
import type { InvView } from '../../../../server/src/inventory/schemas';
import { FilterIcon } from './icons';
import { ItemFace } from './item-face';
import { itemTooltip } from './item-tooltip';
import { FILTERS, filterEntries, type Filter } from './layout';

export interface ItemGridProps {
  view: InvView;
  selected: number | null;
  t(key: string, params?: Record<string, string | number>): string;
  name(item: string, metadata?: InvView['entries'][number]['metadata']): string;
  onSelect?(entryId: number): void;
  onContext?(entryId: number, x: number, y: number): void;
}

/** Filter tabs, the item grid and the carried weight. */
export function ItemGrid({ view, selected, t, name, onSelect, onContext }: ItemGridProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const entries = filterEntries(view, filter);
  return (
    <section className="flex min-h-0 flex-col gap-3 bg-black/65 p-3" aria-label={t('inventory.title')}>
      <nav className="flex gap-1">
        {FILTERS.map((f) => (
          <button key={f} type="button" data-filter={f} title={t('inventory.filter.' + f)} aria-label={t('inventory.filter.' + f)}
            aria-pressed={f === filter} onClick={() => setFilter(f)}
            className={clsx('flex flex-1 items-center justify-center border py-2', f === filter ? 'border-neon text-neon' : 'border-line text-dim')}>
            <FilterIcon filter={f} />
          </button>
        ))}
      </nav>
      <p className="text-xs tracking-widest text-dim">{t('inventory.filter.' + filter)}</p>
      <ul className="grid min-h-0 flex-1 grid-cols-4 content-start gap-1 overflow-y-auto">
        {entries.map((e) => (
          <li key={e.id}>
            <button type="button" data-item={e.id} onClick={() => onSelect?.(e.id)}
              onContextMenu={(ev) => { ev.preventDefault(); onSelect?.(e.id); onContext?.(e.id, ev.clientX, ev.clientY); }} data-hover-id={e.id} aria-label={itemTooltip(e, item => name(item, item === e.item ? e.metadata : undefined), t)}
              className={clsx('relative flex aspect-square w-full flex-col items-center justify-between border p-1 text-center normal-case',
                e.id === selected ? 'border-neon' : 'border-line')}>
              <ItemFace view={view} item={e.item} name={item => name(item, e.metadata)} />
              {e.quantity > 1 && <span className="absolute right-1 top-0 text-xs text-neon">×{e.quantity}</span>}
              {(e.worn || e.equipSlot) && (
                <span className="text-[10px] text-neon">{e.worn ? t('inventory.worn') : t('inventory.equipped')}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {entries.length === 0 && <p className="text-sm text-dim">{t('inventory.empty')}</p>}
      <p className="text-sm text-dim">{t('inventory.weight', { weight: view.weight, max: view.max })}</p>
    </section>
  );
}
