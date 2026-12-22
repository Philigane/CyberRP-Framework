/** Catalog entries that are versions of the same item or vehicle, shown as one card with a variant choice. */
export type VariantEntry = { id: string; name: string; nameFr?: string | undefined; appearance?: string | undefined };

export type VariantGroup<E extends { id: string; name: string }> = {
  key: string; name: string; nameFr?: string; variants: E[];
};

export type VariantKind = 'items' | 'vehicles';

/** The item catalog writes "Baseball Bat \u00b7 Baseball Bat Aldecados": the base name, then the variant. */
export const variantSeparator = ' \u00b7 ';

const baseName = (name: string) => name.split(variantSeparator)[0] ?? name;

function vehicleKey(entry: VariantEntry): string {
  const appearance = entry.appearance;
  if (!appearance) return entry.id;
  const cut = appearance.includes('__') ? appearance.indexOf('__') : appearance.indexOf('_basic');
  return cut > 0 ? appearance.slice(0, cut) : appearance;
}

/** A vehicle name without its trailing parenthesis ("911 Turbo (930)" gives "911 Turbo"). */
export const modelName = (name: string) => name.replace(/\s*\([^()]*\)\s*$/, '').trim();

/** Vehicles that share a model name or an appearance are one group (union-find over both keys). */
function groupVehicles<E extends VariantEntry>(entries: readonly E[]): VariantGroup<E>[] {
  const parent = entries.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root]!;
    while (parent[index] !== root) { const next = parent[index]!; parent[index] = root; index = next; }
    return root;
  };
  const owner = new Map<string, number>();
  entries.forEach((entry, index) => {
    const keys = [`name:${modelName(entry.name).toLowerCase()}`];
    if (entry.appearance) keys.push(`app:${vehicleKey(entry)}`);
    for (const key of keys) {
      const seen = owner.get(key);
      if (seen === undefined) owner.set(key, index);
      else parent[Math.max(find(seen), find(index))] = Math.min(find(seen), find(index));
    }
  });
  const groups = new Map<number, E[]>();
  entries.forEach((entry, index) => {
    const root = find(index);
    const variants = groups.get(root);
    if (variants) variants.push(entry);
    else groups.set(root, [entry]);
  });
  const common = (names: string[]) => {
    const counts = new Map<string, number>();
    for (const name of names.map(modelName)) counts.set(name, (counts.get(name) ?? 0) + 1);
    let best = '';
    let bestCount = 0;
    for (const [name, count] of counts) {
      if (count > bestCount || (count === bestCount && name.length < best.length)) { best = name; bestCount = count; }
    }
    return best;
  };
  return Array.from(groups.values(), (variants) => {
    const first = variants[0]!;
    const name = common(variants.map((variant) => variant.name));
    const french = variants.flatMap((variant) => variant.nameFr === undefined ? [] : [variant.nameFr]);
    return french.length === 0 ? { key: first.id, name, variants } : { key: first.id, name, nameFr: common(french), variants };
  });
}

/** Groups in catalog order (first appearance), each with its variants in catalog order. */
export function groupVariants<E extends VariantEntry>(entries: readonly E[], kind: VariantKind): VariantGroup<E>[] {
  if (kind === 'vehicles') return groupVehicles(entries);
  const groups = new Map<string, E[]>();
  for (const entry of entries) {
    const key = baseName(entry.name);
    const variants = groups.get(key);
    if (variants) variants.push(entry);
    else groups.set(key, [entry]);
  }
  return Array.from(groups, ([key, variants]) => {
    const named = variants[0]!;
    const name = baseName(named.name);
    const nameFr = named.nameFr === undefined ? undefined : baseName(named.nameFr);
    return nameFr === undefined ? { key, name, variants } : { key, name, nameFr, variants };
  });
}

/** Items: the part after the separator (the whole name without one); vehicles: the full name. */
export function variantLabel(entry: VariantEntry, kind: VariantKind, locale: string): string {
  const name = locale === 'fr' ? entry.nameFr ?? entry.name : entry.name;
  if (kind === 'vehicles') return name;
  const cut = name.indexOf(variantSeparator);
  return cut < 0 ? name : name.slice(cut + variantSeparator.length);
}
