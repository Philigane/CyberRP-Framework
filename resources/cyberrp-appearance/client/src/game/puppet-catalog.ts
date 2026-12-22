import visualData from './puppet-visuals.json';
import type { BodySex } from './body-sex';
type Entry = { parts?: (number[] | null)[]; links?: string[][] };
const tables: Record<BodySex, Record<string, Entry>> = visualData.tables;
export const visualParts = visualData.parts;
const familyRoots = [
  'cyberware', 'body_scars', 'body_tattoo', 'beard', 'piercings', 'makeupLips_type',
] as const;
const cache = new Map<BodySex, ReturnType<typeof buildVisualCatalog>>();
export function createVisualCatalog(sex: BodySex) {
  const cached = cache.get(sex);
  if (cached) return cached;
  const catalog = buildVisualCatalog(sex);
  cache.set(sex, catalog);
  return catalog;
}

function buildVisualCatalog(sex: BodySex) {
  const table = tables[sex];
  const parents = new Map<string, (typeof familyRoots)[number]>();
  for (const root of familyRoots) {
    const prefix = root === 'makeupLips_type' ? 'makeupLips' : root;
    const pending = [...(table[root]?.links?.flat() ?? [])];
    while (pending.length) {
      const child = pending.pop()!;
      if (child === root || parents.has(child) || !child.startsWith(prefix)) continue;
      parents.set(child, root);
      pending.push(...(table[child]?.links?.flat() ?? []));
    }
  }
  function count(name: string) {
    if (name === 'skin_color') name = 'skin_type_01';
    const e = table[name];
    return e?.parts?.length ?? e?.links?.length ?? 0;
  }
  function resolve(
    name: string,
    index: number,
    selected: ReadonlyMap<string, number>,
    depth = 0,
  ): number[] | undefined {
    if (depth > 5) return undefined;
    if (name === 'skin_color')
      return [
        'skin_type_01',
        'body_color_censored',
        sex === 'male' ? 'h_default_arms_colors' : 'h_default_arms_colors_tpp',
      ].flatMap((n) => resolve(n, index, selected, depth + 1) ?? []);
    const e = table[name];
    if (e?.parts) return e.parts[index] ?? undefined;
    const links = e?.links?.[index];
    if (!links) return undefined;
    return links.flatMap((n) => {
      const nextDepth = depth + 1;
      if (isSkinToneVariant(n)) {
        const tone = selected.get('skin_color') ?? 0;
        return (
          resolve(n, tone, selected, nextDepth) ??
          resolve(n, 0, selected, nextDepth) ??
          []
        );
      }
      return resolve(n, selected.get(n) ?? 0, selected, nextDepth) ?? [];
    });
  }
  const families = new Map<string, Set<string>>();
  function family(name: string, depth = 0): Set<string> {
    const cached = families.get(name);
    if (cached) return cached;
    const paths = new Set<string>();
    if (depth > 5) return paths;
    const e = table[name];
    for (const ids of e?.parts ?? [])
      for (const id of ids ?? []) paths.add(visualParts[id]![1]!);
    const linked =
      name === 'skin_color'
        ? [
            'skin_type_01',
            'body_color_censored',
            'h_default_arms_colors',
            'h_default_arms_colors_tpp',
          ]
        : new Set(e?.links?.flat());
    for (const n of linked) for (const p of family(n, depth + 1)) paths.add(p);
    families.set(name, paths);
    return paths;
  }
  function match(
    name: string,
    materials: ReadonlyMap<string, Set<string>>,
    selected: ReadonlyMap<string, number>,
  ) {
    let best: number | undefined;
    let score = 0;
    for (let index = 0; index < count(name); index++) {
      const ids = resolve(name, index, selected);
      if (!ids?.length) continue;
      const matches = ids.filter((id) => {
        const part = visualParts[id]!;
        return materials.get(part[1]!)?.has(part[2]!);
      }).length;
      if (matches === ids.length && matches > score) {
        best = index;
        score = matches;
      }
    }
    return best;
  }
  function variantParent(name: string) {
    return parents.get(name);
  }
  function isSkinToneVariant(name: string) {
    // The CCO links the material slots for these two style families to skin color.
    const root = variantParent(name);
    return root === 'cyberware' || root === 'body_tattoo';
  }
  function variantActive(name: string, choices: ReadonlyMap<string, number>) {
    const root = variantParent(name);
    if (!root) return true;
    const pending = [...(table[root]?.links?.[choices.get(root) ?? 0] ?? [])];
    const visited = new Set<string>();
    while (pending.length) {
      const child = pending.pop()!;
      if (child === name) return true;
      if (variantParent(child) !== root || visited.has(child)) continue;
      visited.add(child);
      pending.push(...(table[child]?.links?.[choices.get(child) ?? 0] ?? []));
    }
    return false;
  }
  function distinctVariants(name: string, choices: ReadonlyMap<string, number>) {
    const values = new Set<string>();
    for (let index = 0; index < count(name); index++) {
      const parts = resolve(name, index, choices);
      if (parts) values.add(parts.join(','));
    }
    return values.size;
  }
  return {
    isVariantRoot: (name: string) => familyRoots.some((root) => root === name),
    count,
    resolve,
    family,
    match,
    variantParent,
    isSkinToneVariant,
    variantActive,
    distinctVariants,
  };
}
