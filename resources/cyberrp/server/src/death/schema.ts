import { z } from 'zod';

export const deathReason = z.enum(['timeout', 'abandon', 'revived']);
export const deathState = z.discriminatedUnion('down', [
  z.object({ down: z.literal(true), endsAt: z.number(), abandonHoldMs: z.number().positive() }),
  z.object({ down: z.literal(false) }),
]);
export const wakeRequest = z.object({
  requestId: z.number().int().positive(),
  pose: z.object({ x: z.number(), y: z.number(), z: z.number(), yaw: z.number() }).nullable(),
  healthFraction: z.number().positive().max(1),
});
export const fallSettings = z.object({
  enabled: z.boolean(),
  minZ: z.number(),
  fallSeconds: z.number().positive(),
  minDropPerSecond: z.number().positive(),
});
export const deathSettings = z.object({
  abandonKey: z.string(),
  fallRescue: fallSettings,
  regeneration: z.boolean(),
});
export type DeathState = z.infer<typeof deathState>;
export type WakeRequest = z.infer<typeof wakeRequest>;
export type DeathSettings = z.infer<typeof deathSettings>;
export type Pose = NonNullable<WakeRequest['pose']>;

export const deathResume = z.object({ characterId: z.number().int().positive(), appearance: z.boolean() });
export type DeathResume = z.infer<typeof deathResume>;
