export type CatalogSearchEntry = { id: string; name: string; nameFr?: string | undefined; category?: string };

export const catalogPageSize = 60;

export const itemCategoryGroups = [
  { id: 'armor', categories: ['headwear', 'eyewear', 'jackets', 'shirts', 'legwear', 'footwear', 'outfits'] },
  { id: 'firearms', categories: ['handguns', 'smgs', 'rifles', 'shotguns', 'snipers', 'heavy'] },
  { id: 'melee', categories: ['blades', 'melee'] },
  { id: 'ammo', categories: ['ammo'] },
  { id: 'grenades', categories: ['grenades'] },
  { id: 'consumables', categories: ['consumables'] },
  { id: 'implants', categories: ['implants'] },
  { id: 'mods', categories: ['mods'] },
  { id: 'crafting', categories: ['crafting'] },
  { id: 'junk', categories: ['junk'] },
  { id: 'misc', categories: ['misc'] },
] as const;

export function itemCategoryGroup(category: string | undefined): string {
  return itemCategoryGroups.find((group) => group.categories.some((value) => value === category))?.id ?? 'misc';
}

export type ItemCategoryFilter = { group: string; subcategory: string };

function matchesCategory(category: string | undefined, filter: string | ItemCategoryFilter): boolean {
  if (typeof filter === 'string') return !filter || category === filter;
  return !filter.group || (itemCategoryGroup(category) === filter.group &&
    (!filter.subcategory || category === filter.subcategory));
}

export function normalizeCatalogSearch(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

type IndexedEntry<T> = { entry: T; name: string; nameFr: string; id: string };

/** Build once per catalog, rather than normalizing thousands of names on each keystroke. */
export function indexCatalog<T extends CatalogSearchEntry>(entries: readonly T[]): IndexedEntry<T>[] {
  return entries.map((entry) => ({
    entry,
    name: normalizeCatalogSearch(entry.name),
    nameFr: normalizeCatalogSearch(entry.nameFr ?? ''),
    id: normalizeCatalogSearch(entry.id),
  }));
}

/** Groups of variants (see admin-catalog-variants.ts), indexed variant by variant. */
export function indexCatalogGroups<T extends CatalogSearchEntry, G extends { variants: readonly T[] }>(groups: readonly G[]) {
  return groups.map((group) => ({ group, variants: indexCatalog(group.variants) }));
}

function matches<T extends CatalogSearchEntry>(
  { entry, name, nameFr, id }: IndexedEntry<T>, category: string | ItemCategoryFilter, search: string,
): boolean {
  return matchesCategory(entry.category, category) && (name.includes(search) || nameFr.includes(search) || id.includes(search));
}

/** Preserve catalog order and return a bounded, one-based page (including for no matches). */
function paginate<M>(matched: readonly M[], requestedPage: number) {
  const total = matched.length;
  const pageCount = Math.max(1, Math.ceil(total / catalogPageSize));
  const page = Math.min(pageCount, Math.max(1, Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1));
  return { entries: matched.slice((page - 1) * catalogPageSize, page * catalogPageSize), page, pageCount, total };
}

export function filterCatalog<T extends CatalogSearchEntry>(
  index: readonly IndexedEntry<T>[],
  category: string | ItemCategoryFilter,
  query: string,
  requestedPage: number,
) {
  const search = normalizeCatalogSearch(query.trim());
  return paginate(index.filter((indexed) => matches(indexed, category, search)).map(({ entry }) => entry), requestedPage);
}

/** A group matches when one of its variants does; `match` is its first matching variant. */
export function filterCatalogGroups<T extends CatalogSearchEntry, G extends { variants: readonly T[] }>(
  index: readonly { group: G; variants: readonly IndexedEntry<T>[] }[],
  category: string | ItemCategoryFilter,
  query: string,
  requestedPage: number,
) {
  const search = normalizeCatalogSearch(query.trim());
  return paginate(index.flatMap(({ group, variants }) => {
    const hit = variants.find((indexed) => matches(indexed, category, search));
    return hit ? [{ group, match: hit.entry }] : [];
  }), requestedPage);
}
