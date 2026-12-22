import { LOCALE_CODE } from '@cyberrp/sdk/i18n';
import { wardrobeGarments } from '../../../cyberrp/shared/wardrobe-garments';
import { z } from 'zod';

export const CATEGORIES = ['head', 'body', 'arms'] as const;
export type Category = (typeof CATEGORIES)[number];

/** Display order of the editor sections. */
export const APPEARANCE_GROUPS = [
  'face',
  'skin',
  'eyes',
  'eyebrows',
  'hair',
  'facial_hair',
  'makeup',
  'nails',
  'scars',
  'tattoos',
  'implants',
  'body',
] as const;
export type AppearanceGroup = (typeof APPEARANCE_GROUPS)[number];

export const GARMENT_AREAS = [
  'head',
  'face',
  'outer_chest',
  'inner_chest',
  'legs',
  'feet',
  'outfit',
] as const;
export type GarmentArea = (typeof GARMENT_AREAS)[number];

export type Sex = 'male' | 'female';

export interface OptionKey {
  category: Category;
  slot: number;
}

/** `slot` is filled by the client; `name` must match the option table. */
export type SavedOption = OptionKey & { name: string; index: number };

/** A label in one or more languages: `{ fr, en }`, `{ fr, en, de }`… */
const text = z
  .record(z.string().regex(LOCALE_CODE), z.string().min(1))
  .refine((r) => Object.keys(r).length > 0, 'expected at least one language');
const key = {
  category: z.enum(CATEGORIES),
  slot: z.number().int().nonnegative(),
};
const originIds = z.array(z.string().min(1)).min(1);

const optionSchema = z.object({
  ...key,
  name: z.string().min(1),
  group: z.enum(APPEARANCE_GROUPS),
  label: text,
  sex: z.enum(['male', 'female']).optional(),
});

const ruleSchema = z
  .object({
    ...key,
    values: z.array(z.number().int().nonnegative()).min(1).optional(),
    reserved: originIds.optional(),
    forbidden: originIds.optional(),
  })
  .refine((r) => (r.reserved === undefined) !== (r.forbidden === undefined), {
    message: 'a rule needs exactly one of reserved / forbidden',
  });

/** `unverified`: the value was not read from a native dump (e.g. female). */
const defaultSchema = z.object({
  ...key,
  index: z.number().int().nonnegative(),
  unverified: z.boolean().optional(),
});

const garmentSchema = z.object({
  record: z.string().min(1),
  area: z.enum(GARMENT_AREAS),
  image: z.string().min(1).optional(),
});

export const outfitLocationSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  z: z.number(),
  yaw: z.number(),
});
export type OutfitLocation = z.infer<typeof outfitLocationSchema>;

export const appearanceConfigSchema = z
  .object({
    allGarments: z.boolean().default(false),
    options: z.array(optionSchema).min(1),
    rules: z.array(ruleSchema),
    outfitLocation: z.union([outfitLocationSchema, z.strictObject({}), z.null()])
      .optional()
      .transform((value): OutfitLocation | undefined => (
        value && 'x' in value ? outfitLocationSchema.parse(value) : undefined
      ))
      .optional(),
    defaults: z.object({ male: z.array(defaultSchema), female: z.array(defaultSchema) }),
    outfits: z.record(z.string(), z.array(garmentSchema)),
    defaultOutfit: z.record(z.string(), z.array(z.string())),
  })
  .superRefine((config, ctx) => {
    const issue = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', message, path });
    const id = (k: OptionKey) => `${k.category}:${k.slot}`;

    // Two entries may share a key only when they target different sexes.
    const seen = new Map<string, (Sex | undefined)[]>();
    config.options.forEach((o, i) => {
      const prior = seen.get(id(o)) ?? [];
      if (prior.some((s) => s === undefined || o.sex === undefined || s === o.sex)) {
        issue(`duplicate option ${id(o)}`, ['options', i]);
      }
      seen.set(id(o), [...prior, o.sex]);
    });

    config.rules.forEach((r, i) => {
      if (!seen.has(id(r))) issue(`rule on unknown option ${id(r)}`, ['rules', i]);
    });
    for (const sex of ['male', 'female'] as const) {
      config.defaults[sex].forEach((d, i) => {
        const sexes = seen.get(id(d));
        if (!sexes || !sexes.some((s) => s === undefined || s === sex)) {
          issue(`default on unknown option ${id(d)}`, ['defaults', sex, i]);
        }
      });
    }

    for (const [origin, garments] of Object.entries(config.outfits)) {
      const records = new Set<string>();
      garments.forEach((g, i) => {
        if (records.has(g.record)) issue(`duplicate garment ${g.record}`, ['outfits', origin, i]);
        records.add(g.record);
      });
    }
    for (const [origin, records] of Object.entries(config.defaultOutfit)) {
      const wardrobe = new Set((config.outfits[origin] ?? config.outfits.default ?? []).map((g) => g.record));
      if (config.allGarments) for (const { id } of wardrobeGarments) wardrobe.add(id);
      records.forEach((r, i) => {
        if (!wardrobe.has(r)) {
          issue(`default garment ${r} is not in the wardrobe`, ['defaultOutfit', origin, i]);
        }
      });
    }
  });

export type AppearanceConfig = z.infer<typeof appearanceConfigSchema>;
export type OptionDef = AppearanceConfig['options'][number];
export type RuleDef = AppearanceConfig['rules'][number];
export type GarmentDef = z.infer<typeof garmentSchema>;

/** Validates the parsed content of cyberrp-appearance.config.json. */
export function loadAppearanceConfig(raw: unknown): AppearanceConfig {
  const result = appearanceConfigSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid appearance configuration:\n- ${problems.join('\n- ')}`);
  }
  return result.data;
}
