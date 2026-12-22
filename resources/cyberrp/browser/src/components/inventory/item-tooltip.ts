import { OUTFIT } from '../../../../shared/outfit';
import type { InvView } from '../../../../server/src/inventory/schemas';

type T = (key: string, params?: Record<string, string | number>) => string;

/** Tooltip of an item tile: its name, then its quality and installed parts when it has any. */
export function itemTooltip(entry: InvView['entries'][number], name: (item: string) => string, t: T): string {
  const lines = [name(entry.item)];
  if (entry.item === OUTFIT && Array.isArray(entry.metadata?.garments)) {
    for (const piece of entry.metadata.garments) {
      if (piece && typeof piece === 'object' && 'item' in piece && typeof piece.item === 'string') lines.push(name(piece.item));
    }
  }
  if (entry.quality) lines.push(`${t('inventory.quality')} : ${entry.quality}`);
  if (entry.parts.length) lines.push(`${t('inventory.parts')} : ${entry.parts.map((p) => name(p.item)).join(', ')}`);
  return lines.join('\n');
}
