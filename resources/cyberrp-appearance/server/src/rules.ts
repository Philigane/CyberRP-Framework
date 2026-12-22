import { wardrobeGarments } from '../../../cyberrp/shared/wardrobe-garments';
import {
  APPEARANCE_GROUPS,
  GARMENT_AREAS,
  type AppearanceConfig,
  type AppearanceGroup,
  type Category,
  type GarmentDef,
  type OptionDef,
  type SavedOption,
  type Sex,
} from './config';

export interface OptionView {
  category: Category;
  slot: number;
  name: string;
  group: AppearanceGroup;
  label: Record<string, string>;
  blockedValues: number[];
}

export type Verdict = { ok: true } | { ok: false; key: string };

const id = (k: { category: string; slot: number }) => `${k.category}:${k.slot}`;

/**
 * What the rules say about one option for one origin: `removed` when the
 * whole option is off limits, otherwise the values that are blocked.
 */
export function restriction(
  config: AppearanceConfig,
  option: OptionDef,
  originId: string,
): { removed: boolean; blocked: number[] } {
  const blocked = new Set<number>();
  for (const rule of config.rules) {
    if (rule.category !== option.category || rule.slot !== option.slot) continue;
    const applies = rule.reserved
      ? !rule.reserved.includes(originId)
      : (rule.forbidden?.includes(originId) ?? false);
    if (!applies) continue;
    if (!rule.values) return { removed: true, blocked: [] };
    rule.values.forEach((v) => { blocked.add(v); });
  }
  return { removed: false, blocked: [...blocked].sort((a, b) => a - b) };
}

function optionsFor(config: AppearanceConfig, sex: Sex): Map<string, OptionDef> {
  const table = new Map<string, OptionDef>();
  for (const o of config.options) {
    if (o.sex === undefined || o.sex === sex) table.set(id(o), o);
  }
  return table;
}

/** The options a origin may edit, in display order, with their blocked values. */
export function allowedOptions(
  config: AppearanceConfig,
  sex: Sex,
  originId: string,
): OptionView[] {
  const views: OptionView[] = [];
  for (const option of optionsFor(config, sex).values()) {
    const { removed, blocked } = restriction(config, option, originId);
    if (removed) continue;
    views.push({
      category: option.category,
      slot: option.slot,
      name: option.name,
      group: option.group,
      label: option.label,
      blockedValues: blocked,
    });
  }
  const rank = (g: AppearanceGroup) => APPEARANCE_GROUPS.indexOf(g);
  return views.sort((a, b) => rank(a.group) - rank(b.group));
}

export function isValueAllowed(view: OptionView, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && !view.blockedValues.includes(index);
}

export function validateAppearance(
  config: AppearanceConfig,
  sex: Sex,
  originId: string,
  options: SavedOption[],
): Verdict {
  const table = optionsFor(config, sex);
  const views = new Map(allowedOptions(config, sex, originId).map((v) => [id(v), v]));
  for (const saved of options) {
    const known = table.get(id(saved));
    if (!known || known.name !== saved.name) {
      return { ok: false, key: 'appearance.error_unknown_option' };
    }
    const view = views.get(id(saved));
    if (!view || !isValueAllowed(view, saved.index)) {
      return { ok: false, key: 'appearance.error_forbidden' };
    }
  }
  return { ok: true };
}

/** Keeps the entries the origin may use; unknown entries are dropped too. */
export function stripForbidden(
  config: AppearanceConfig,
  sex: Sex,
  originId: string,
  options: SavedOption[],
): SavedOption[] {
  const views = new Map(allowedOptions(config, sex, originId).map((v) => [id(v), v]));
  return options.filter((o) => {
    const view = views.get(id(o));
    return view !== undefined && isValueAllowed(view, o.index);
  });
}

export function defaultsFor(
  config: AppearanceConfig,
  sex: Sex,
  originId: string,
  log: (message: string) => void,
): SavedOption[] {
  const table = optionsFor(config, sex);
  const candidates: SavedOption[] = [];
  const unverified = new Set<SavedOption>();
  for (const d of config.defaults[sex]) {
    const option = table.get(id(d));
    if (!option) continue;
    const saved = { category: d.category, slot: d.slot, name: option.name, index: d.index };
    candidates.push(saved);
    if (d.unverified) unverified.add(saved);
  }
  const kept = new Set(stripForbidden(config, sex, originId, candidates));
  const result = candidates.filter((c) => {
    if (kept.has(c)) return true;
    log(`default ${id(c)}=${c.index} is not allowed for origin "${originId}", ignored`);
    return false;
  });
  if (result.some((c) => unverified.has(c))) {
    log(`${sex} defaults are unverified (not read from a native dump)`);
  }
  return result;
}

/** Every obtainable garment (admin catalog), offered after the curated ones when `allGarments` is on. */
const sharedWardrobe: GarmentDef[] = wardrobeGarments.map(({ id, area }) => {
  const validArea = GARMENT_AREAS.find((value) => value === area);
  if (!validArea) throw new Error(`Unknown garment area: ${area}`);
  return { record: id, area: validArea };
});
const wardrobeCache = new WeakMap<AppearanceConfig, Map<string, GarmentDef[]>>();

export function garmentsFor(config: AppearanceConfig, originId: string): GarmentDef[] {
  const curated = (Object.hasOwn(config.outfits, originId) ? config.outfits[originId] : config.outfits.default) ?? [];
  if (!config.allGarments) return curated;
  let cache = wardrobeCache.get(config);
  if (!cache) {
    cache = new Map();
    wardrobeCache.set(config, cache);
  }
  const cached = cache.get(originId);
  if (cached) return cached;
  const seen = new Set(curated.map((g) => g.record));
  const merged = [...curated, ...sharedWardrobe.filter((g) => !seen.has(g.record))];
  cache.set(originId, merged);
  return merged;
}

export function validateOutfit(
  config: AppearanceConfig,
  originId: string,
  records: string[],
): Verdict {
  const wardrobe = new Map(garmentsFor(config, originId).map((g) => [g.record, g]));
  const areas = new Set<string>();
  for (const record of records) {
    const garment = wardrobe.get(record);
    if (!garment) return { ok: false, key: 'appearance.error_unknown_garment' };
    if (areas.has(garment.area)) return { ok: false, key: 'appearance.error_garment_slot' };
    areas.add(garment.area);
  }
  return { ok: true };
}

export function defaultOutfitFor(
  config: AppearanceConfig,
  originId: string,
  log: (message: string) => void,
): string[] {
  const kept: string[] = [];
  const defaults = Object.hasOwn(config.defaultOutfit, originId) ? config.defaultOutfit[originId] : [];
  for (const record of defaults ?? []) {
    if (validateOutfit(config, originId, [...kept, record]).ok) kept.push(record);
    else log(`default garment "${record}" is not allowed for origin "${originId}", ignored`);
  }
  return kept;
}
