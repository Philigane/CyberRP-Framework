import { z } from 'zod';
import { EYE_GLOW_COLORS } from '../../../shared/eye-glow';
export const eyeGlowState = z.object({
  playerId: z.number().int().positive(), self: z.boolean(),
  color: z.enum(EYE_GLOW_COLORS).nullable(), intensity: z.number().min(0).max(1),
});
export type EyeGlowState = z.infer<typeof eyeGlowState>;
export const eyeGlowRequest = z.object({
  owner: z.string().min(1).max(64).regex(/^[a-z0-9_-]+(:[a-z0-9_-]+)?$/i), on: z.boolean(),
});
