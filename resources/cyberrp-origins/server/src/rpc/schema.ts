import { z } from 'zod';

/**
 * An optional field of an RPC payload. The native event transport turns an
 * `undefined` property into `null`, so an absent value arrives as either;
 * both parse to `undefined`.
 */
export const optional = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((v) => v ?? undefined);

const restriction = z.object({
  name: z.string(),
  values: z.array(z.number()),
});
export const originOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  logo: optional(z.string()).optional(),
  spawn: optional(z.string()).optional(),
  money: optional(z.number()).optional(),
  items: optional(z.array(z.object({ name: z.string(), quantity: z.number() }))).optional(),
  vehicles: optional(z.array(z.string())).optional(),
  restrictions: optional(z.array(restriction)).optional(),
  wardrobe: optional(z.array(z.string())).optional(),
});

export type OriginOption = z.output<typeof originOptionSchema>;
