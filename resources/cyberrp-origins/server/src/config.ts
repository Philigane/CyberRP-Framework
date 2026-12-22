import { LOCALE_CODE } from '@cyberrp/sdk/i18n';
import { z } from 'zod';

/** Origin ids end up in the database and in file names: keep them boring. */
export const ORIGIN_ID = /^[a-z0-9_]{1,64}$/;

/** A text in one or more languages: `{ fr, en }`, `{ fr, en, de }`… */
const text = z
  .record(z.string().regex(LOCALE_CODE), z.string().min(1))
  .refine((r) => Object.keys(r).length > 0, 'expected at least one language');
const item = z.object({
  record: z.string().min(1).max(128),
  name: text,
  quantity: z.number().int().positive().max(1000000).default(1),
});
const vehicle = item.omit({ quantity: true }).extend({
  appearance: z.string().min(1).max(128),
});
const starterSchema = z.strictObject({
  money: z.number().int().nonnegative().max(1000000000).optional(),
  items: z.array(item).max(32).optional(),
  vehicles: z.array(vehicle).max(16).optional(),
});

const originSchema = z.object({
  id: z.string().regex(ORIGIN_ID),
  name: text,
  description: text,
  logo: z.string().min(1).optional(),
  spawn: z.strictObject({
    name: text,
    x: z.number(),
    y: z.number(),
    z: z.number(),
    yaw: z.number(),
  }).optional(),
  starter: starterSchema.optional(),
});

export const originConfigSchema = z.object({
  origins: z
    .array(originSchema)
    .min(1)
    .superRefine((list, ctx) => {
      const seen = new Set<string>();
      list.forEach((f, i) => {
        if (seen.has(f.id)) {
          ctx.addIssue({
            code: 'custom',
            message: `duplicate origin id "${f.id}"`,
            path: [i, 'id'],
          });
        }
        seen.add(f.id);
      });
    }),
});

export type OriginConfig = z.infer<typeof originConfigSchema>;
export type OriginDef = OriginConfig['origins'][number];
export type Starter = NonNullable<OriginDef['starter']>;

/** Validates the parsed content of cyberrp-origins.config.json. */
export function loadOriginConfig(raw: unknown): OriginConfig {
  const result = originConfigSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map(
      (i) => `${['origins', ...i.path].join('.')}: ${i.message}`,
    );
    throw new Error(`Invalid origin configuration:\n- ${problems.join('\n- ')}`);
  }
  return result.data;
}
