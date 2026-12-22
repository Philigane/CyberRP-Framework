import { z } from 'zod';

/**
 * An optional field of an RPC payload. The native event transport turns an
 * `undefined` property into `null`, so an absent value arrives as either;
 * both parse to `undefined`.
 */
export const optional = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((v) => v ?? undefined);

export const vehiclePlateSchema = z.string().regex(/^NC-\d{4}-[A-Z]{2}$/);
const trunkQuantity = z.number().int().positive().max(0xffffffff);
export const trunkTakeSchema = z.object({ plate: vehiclePlateSchema, itemRowId: z.number().int().positive(), n: trunkQuantity });
export const trunkPutSchema = z.object({ plate: vehiclePlateSchema, entryId: z.number().int().refine(n => n !== 0), n: trunkQuantity });
export const vehicleResultSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.enum(['notFound', 'duplicate', 'full', 'notOwner', 'denied', 'funds', 'busy', 'invalid']) }),
]);
export const vehicleStateItemsSchema = z.array(z.object({
  netId: z.number().int().nonnegative(), plate: vehiclePlateSchema, locked: z.boolean(), access: z.boolean(),
}));
export const vehiclesStateSchema = z.object({
  keys: z.object({ lock: z.string().min(1).max(32), trunk: z.string().min(1).max(32) }),
  items: vehicleStateItemsSchema.max(512),
});
export const lockReplySchema = z.union([
  z.object({ ok: z.literal(true), plate: vehiclePlateSchema, locked: z.boolean() }),
  z.object({ ok: z.literal(false), reason: z.enum(['notFound', 'busy']) }),
]);
