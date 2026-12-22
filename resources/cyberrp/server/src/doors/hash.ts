import { z } from 'zod';

export const doorHash = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,19})$/)
  .refine((h) => h.length < 20 || h <= '18446744073709551615');
