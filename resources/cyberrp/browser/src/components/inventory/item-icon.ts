import manifest from '../../generated/item-icons.json';

const iconRoot = '../../../../../freeroam/browser/src/assets/images/';
const iconFolders = ['clothes', 'consumables', 'implants', 'weapons'] as const;
const icons = import.meta.glob<string>(
  '../../../../../freeroam/browser/src/assets/images/{clothes,consumables,implants,locations,vehicles,weapons}/*.webp',
  { eager: true, query: '?w=320&format=webp&imagetools', import: 'default' },
);

const manifestIcons = manifest.icons as unknown as Record<string, [number, number]>;

/** An icon that is one cell of a sheet, or a whole image. */
export type ItemIcon =
  | { kind: 'sheet'; src: string; cell: number; col: number; row: number; columns: number }
  | { kind: 'url'; src: string };

/** A manifest path is relative to the page (`item-atlas/<file>`, Vite `base: './'`). */
function pageUrl(relative: string): string {
  return typeof document !== 'undefined' && document.baseURI ? new URL(relative, document.baseURI).href : relative;
}

/**
 * The picture of an inventory item (`Items.X`): its cell in a sheet of the manifest first, then
 * the freeroam catalog image, else nothing.
 */
export function itemIcon(item: string): ItemIcon | undefined {
  const slot = manifestIcons[item];
  if (slot) {
    const [sheet, index] = slot;
    const { columns, cell } = manifest;
    return { kind: 'sheet', src: pageUrl(manifest.base + manifest.sheets[sheet]), cell, col: index % columns, row: Math.floor(index / columns), columns };
  }
  const record = item.replace(/^Items\./, '');
  for (const folder of iconFolders) {
    const found = icons[`${iconRoot}${folder}/${record}.webp`];
    if (found) return { kind: 'url', src: found };
  }
  return undefined;
}

/** A quest prefix at the head of a record name: `Q005_`, `sq017_`, `mq001a_`. */
const questPrefix = /^(?:q|sq|mq|bd|sts)\d+[a-z]?_/i;

/**
 * A readable form of a raw record id: `Items.BonesMcCoy70VLLegendaryPlus` gives
 * `Bones Mc Coy70 VL Legendary Plus`, and `rp:burger` gives `burger`. A quest prefix is dropped:
 * `Items.Q005_Johnny_Glasses` gives `Johnny Glasses`.
 */
export function readableItemId(item: string): string {
  const record = item.replace(/^(Items\.|rp:)/, '');
  const stripped = record.replace(questPrefix, '');
  return (stripped.replace(/_/g, '') ? stripped : record)
    .replace(/_+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}
