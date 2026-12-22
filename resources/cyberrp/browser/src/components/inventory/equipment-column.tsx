import clsx from 'clsx';
import type { InvView } from '../../../../server/src/inventory/schemas';
import { useState } from 'react';
import { OutfitName } from './outfit-name';
import { EyeIcon, HangerIcon } from './icons';
import { ItemPicture } from './item-picture';
import { itemIcon } from './item-icon';
import { ARMOR_SLOTS, weaponsBySlot, wornBySlot } from './layout';

export interface EquipmentColumnProps {
  view: InvView;
  selected: number | null;
  t(key: string, params?: Record<string, string | number>): string;
  name(item: string): string;
  busy?: boolean;
  onCreate?(name: string): void;
  onSelect?(entryId: number): void;
  onContext?(entryId: number, x: number, y: number): void;
}

/** Armor slots (eye buttons not active yet) and the three weapon slots. */
export function EquipmentColumn({ view, selected, t, name, onSelect, onContext, busy, onCreate }: EquipmentColumnProps) {
  const [creating, setCreating] = useState(false);
  const worn = wornBySlot(view);
  const weapons = weaponsBySlot(view);
  const cell = (id: number | undefined, item: string | undefined, label: string, attrs: Record<string, string | number>) => (
    <button type="button" data-hover-id={id} disabled={id === undefined} onClick={() => { if (id !== undefined) onSelect?.(id); }}
      onContextMenu={(ev) => { ev.preventDefault(); if (id === undefined) return; onSelect?.(id); onContext?.(id, ev.clientX, ev.clientY); }}
      className={clsx('flex flex-1 items-center justify-between gap-2 border px-2 py-2 text-left text-sm normal-case',
        id !== undefined && id === selected ? 'border-neon' : 'border-line')} {...attrs}>
      <span className="text-xs tracking-widest text-dim">{label}</span>
      <span className="flex min-w-0 items-center gap-2">
        {item && <ItemPicture icon={itemIcon(item)} className="h-8 w-8 shrink-0 object-contain" fallback={null} />}
        <span className="truncate">{item ? name(item) : t('inventory.slot.empty')}</span>
      </span>
    </button>
  );
  return (
    <section className="flex flex-col gap-5 bg-black/65 p-3">
      {creating ? (
        <OutfitName initial={t('outfit.default')} t={t} cancel={() => setCreating(false)}
          submit={name => { setCreating(false); onCreate?.(name); }} />
      ) : (
        <button type="button" disabled={busy || !view.entries.some(e => e.worn && !!e.area)}
          onClick={() => setCreating(true)}
          className="flex items-center justify-center gap-2 border border-neon py-2 text-neon enabled:hover:bg-neon/20 disabled:opacity-40">
          <HangerIcon />{t('outfit.create')}
        </button>
      )}
      <div data-equip-group="armor" className="flex flex-col gap-2">
        {ARMOR_SLOTS.map((slot) => (
          <div key={slot} className="flex items-stretch gap-1">
            {cell(worn[slot]?.id, worn[slot]?.item, t('inventory.slot.' + slot), { 'data-slot': slot })}
            <button type="button" disabled data-eye={slot} title={t('inventory.eye.soon')} aria-label={t('inventory.eye.soon')}
              className="border border-line px-2 text-dim disabled:cursor-not-allowed disabled:opacity-40">
              <EyeIcon />
            </button>
          </div>
        ))}
      </div>
      <div data-equip-group="weapons" className="flex flex-col gap-2">
        {weapons.map((weapon, index) => (
          <div key={index} className="flex">
            {cell(weapon?.id, weapon?.item, t('inventory.slot.weapon', { slot: index + 1 }), { 'data-weapon-slot': index + 1 })}
          </div>
        ))}
      </div>
    </section>
  );
}
