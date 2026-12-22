import type { InvView } from '../../../../server/src/inventory/schemas';
import { OUTFIT } from '../../../../shared/outfit';
import { FilterIcon, HangerIcon } from './icons';
import { ItemPicture } from './item-picture';
import { itemIcon } from './item-icon';
import { filterOf } from './layout';

/** What a square item slot shows: the item picture, or its category icon with a readable name. */
export function ItemFace({ view, item, name }: { view: InvView; item: string; name(item: string): string }) {
  return (
    <ItemPicture icon={itemIcon(item)} className="min-h-0 w-full flex-1 object-contain" fallback={(
      <>
        {item === OUTFIT ? <HangerIcon /> : <FilterIcon filter={filterOf(view.catalog[item]?.category ?? 'misc')} className="h-6 w-6 text-dim" />}
        <span className="w-full truncate text-xs">{name(item)}</span>
      </>
    )} />
  );
}
