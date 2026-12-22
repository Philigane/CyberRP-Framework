import type { z } from 'zod';

/**
 * An optional field of an RPC payload. The native event transport turns an
 * `undefined` property into `null`, so an absent value arrives as either;
 * both parse to `undefined`.
 */
export const optional = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((v) => v ?? undefined);
