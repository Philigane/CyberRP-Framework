/**
 * Wardrobe areas in display order (mirrors `GARMENT_AREAS` of the server config).
 */
export const AREA_ORDER = [
  'head',
  'face',
  'outer_chest',
  'inner_chest',
  'legs',
  'feet',
  'outfit',
] as const;

/** One garment of `appearance.ui.wardrobeState`; `name` is already in the game language. */
export interface Garment {
  record: string;
  area: string;
  image?: string | undefined;
  name: string;
}

export interface AreaView {
  area: string;
  items: {
    record: string;
    name: string;
    image?: string | undefined;
    selected: boolean;
    /** V wears this garment right now (hovered or chosen) */
    equipped: boolean;
  }[];
  /** the selected record of the area, null when the "None" entry is the active one */
  selected: string | null;
  noneActive: boolean;
  /**
   * The server explicitly allows this slot to be emptied ("Rien dans ce
   * slot"). The permission comes from the contract only: a slot the server
   * filled with garments is not enough to offer the removal, because the
   * wardrobe contract exposes no permission at all today.
   */
  canClear: boolean;
  /** the record V wears right now in the area, null when none */
  worn: string | null;
}

/**
 * The wardrobe by area tab: every area of the wardrobe order (an area without
 * garment keeps its tab), unknown areas last. At most one garment is selected
 * per area; "None" is active when the area has none. `equipped` is what V
 * wears right now (the hovered garment), `selected` what the player kept.
 */
export function outfitView(
  garments: readonly Garment[],
  selected: readonly string[],
  equipped: readonly string[] = [],
  /**
   * The slots the server explicitly allows to empty. The wardrobe contract
   * (`appearance.ui.wardrobeState`) carries no such permission, so the list is
   * empty: the "Rien dans ce slot" entry is not offered anywhere. It appears
   * only when the contract grows an explicit permission.
   */
  clearableAreas: readonly string[] = [],
): AreaView[] {
  const byArea = new Map<string, Garment[]>();
  for (const garment of garments) {
    const list = byArea.get(garment.area);
    if (list) list.push(garment);
    else byArea.set(garment.area, [garment]);
  }
  const known: readonly string[] = AREA_ORDER;
  const order = [...known, ...[...byArea.keys()].filter((a) => !known.includes(a))];
  return order.map((area) => {
    const list = byArea.get(area) ?? [];
    const chosen = list.find((g) => selected.includes(g.record))?.record ?? null;
    const worn = list.find((g) => equipped.includes(g.record))?.record ?? null;
    return {
      area,
      items: list.map((g) => ({
        record: g.record,
        name: g.name,
        image: g.image,
        selected: g.record === chosen,
        equipped: g.record === worn,
      })),
      selected: chosen,
      noneActive: chosen === null,
      // only an explicit permission of the server allows the slot to be emptied
      canClear: clearableAreas.includes(area),
      worn,
    };
  });
}

/** Search game-localized names and raw records without case or accent differences. */
export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** Every word of the query must appear in the name or the record, in any order. */
export function filterGarments<T extends { name: string; record: string }>(items: readonly T[], query: string): T[] {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...items];
  return items.filter((g) => {
    const text = `${normalizeSearch(g.name)} ${normalizeSearch(g.record)}`;
    return words.every((word) => text.includes(word));
  });
}

export function sortGarments<T extends { name: string; record: string }>(items: readonly T[], locale: string): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, locale) || a.record.localeCompare(b.record, locale));
}

/** End is exclusive; clamp stale scroll positions after filtering or resizing. */
export function visibleRows({ scrollTop, viewport, rowHeight, rows, overscan = 2 }: {
  scrollTop: number; viewport: number; rowHeight: number; rows: number; overscan?: number;
}): { start: number; end: number } {
  if (rows <= 0 || rowHeight <= 0) return { start: 0, end: 0 };
  const top = Math.min(Math.max(0, scrollTop), Math.max(0, rows * rowHeight - viewport));
  return {
    start: Math.max(0, Math.floor(top / rowHeight) - overscan),
    end: Math.min(rows, Math.ceil((top + Math.max(0, viewport)) / rowHeight) + overscan),
  };
}
