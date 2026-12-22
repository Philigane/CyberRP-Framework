import { useSnapshot } from 'valtio';
import { FilterIcon } from './inventory/icons';
import { readableItemId } from './inventory/item-icon';
import { ItemPicture } from './inventory/item-picture';
import { itemIcon } from './inventory/item-icon';
import { ui, type QuickItems } from '../store/ui';

type Slot = QuickItems['heal'];

/**
 * A small square: one quick slot. An empty slot (nothing assigned, or none left) is an empty square,
 * a full one shows the item and the quantity above one. The fallback icon is the consumables one.
 */
function QuickItemSquare({ slot, which }: { slot: Slot; which: 'heal' | 'throw' }) {
  const label = slot.item ? readableItemId(slot.item) : undefined;
  return (
    <div role="status" data-quick-item={which} data-quick-empty={slot.item ? undefined : ''} title={label} aria-label={label ?? which}
      className="quick-item-hud pointer-events-none relative flex h-9 w-9 items-center justify-center bg-panel/70 p-0.5">
      {slot.item && (
        <ItemPicture icon={itemIcon(slot.item)} className="h-full w-full object-contain"
          fallback={<FilterIcon filter="consumables" className="h-5 w-5 text-dim" />} />
      )}
      {slot.item && slot.quantity > 1 && <span data-quick-quantity className="absolute bottom-0 right-0.5 text-[10px] leading-none text-neon">{slot.quantity}</span>}
    </div>
  );
}

/** The heal and throwable squares side by side next to the voice range; nothing while no character is in the world. */
export function QuickItemSquares({ quick }: { quick: QuickItems | null }) {
  if (!quick) return null;
  return (
    <div className="flex gap-1">
      <QuickItemSquare slot={quick.heal} which="heal" />
      <QuickItemSquare slot={quick.throw} which="throw" />
    </div>
  );
}

export function QuickItemHud() {
  const { quickItems } = useSnapshot(ui);
  return <QuickItemSquares quick={quickItems} />;
}
