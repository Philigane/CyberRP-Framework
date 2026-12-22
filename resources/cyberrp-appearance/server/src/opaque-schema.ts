import { z } from 'zod';

/**
 * A schema whose zod internals stay out of reach of the CyberMP runtime. The
 * runtime walks every value sent to another resource and takes an object
 * reached twice for a cycle; zod shares objects with itself (a z.array has
 * `element` and `def.element`, a z.enum `enum` and `def.entries`, a pipe `in`
 * and `def.in`). The real schema lives in the closure: the walked value is a
 * custom check. It validates only: the data is not rewritten (the RPC handlers
 * already parse what the player sent with the same rules).
 */
export function opaque<S extends z.ZodType>(inner: S): z.ZodType<z.output<S>, unknown> {
  return z.custom<z.output<S>>((value) => inner.safeParse(value).success);
}
