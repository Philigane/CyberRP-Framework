import { z } from 'zod';

export { OUTFIT } from '../../../shared/outfit';
export const outfitName = z.string().trim().min(1).max(32);
const garment = z.object({ area: z.string().min(1), item: z.string().min(1), quality: z.string().nullable() });
const uniqueAreas = (list: OutfitGarment[]) => new Set(list.map(g => g.area)).size === list.length;
// `previous` and `on` came from an earlier take-off rule; old outfits keep them, they are ignored.
const schema = z.object({
  name: outfitName, garments: garment.array().min(1).refine(uniqueAreas),
  previous: garment.array().optional(), on: z.boolean().optional(),
});
export type OutfitGarment = z.infer<typeof garment>;
export type OutfitData = z.infer<typeof schema>;
type Entry = Pick<OutfitGarment, 'item' | 'quality'> & { id: number; worn: boolean };

export function outfitData(metadata: unknown): OutfitData | null {
  return schema.safeParse(metadata).data ?? null;
}
export function createOutfit(name: string, worn: OutfitGarment[]) {
  return outfitData({ name, garments: worn });
}
export function matchEntry<T extends Entry>(entries: T[], g: OutfitGarment, taken: Set<number>) {
  let best: T | undefined;
  for (const e of entries) {
    if (taken.has(e.id) || e.item !== g.item || e.quality !== g.quality) continue;
    if (!best || (e.worn !== best.worn ? e.worn : e.id < best.id)) best = e;
  }
  return best;
}
function matches<T extends Entry>(entries: T[], list: OutfitGarment[]) {
  const taken = new Set<number>();
  const result: T[] = [];
  for (const g of list) {
    const e = matchEntry(entries, g, taken);
    if (e) { taken.add(e.id); result.push(e); }
  }
  return result;
}
export function carried(entries: Entry[], data: OutfitData) {
  return matches(entries, data.garments).map(e => e.id);
}
/**
 * Using an outfit always applies it in full: its present pieces are worn, every other worn garment
 * is taken off, except in an area whose outfit piece is missing from the inventory (kept as is).
 */
export function planUse<T extends Entry>(entries: T[], data: OutfitData, area: (e: T) => string | undefined) {
  const pieces = matches(entries, data.garments);
  const ops: { id: number; worn: boolean }[] = [];
  if (!pieces.length) return { mode: 'none' as const, ops };
  const missing = new Set(data.garments.filter(g => !pieces.some(e => e.item === g.item && e.quality === g.quality)).map(g => g.area));
  for (const e of entries) {
    const zone = area(e);
    if (e.worn && zone && !missing.has(zone) && !pieces.includes(e)) ops.push({ id: e.id, worn: false });
  }
  for (const e of pieces) if (!e.worn) ops.push({ id: e.id, worn: true });
  return { mode: 'wear' as const, ops };
}
