import { z } from 'zod';
const gauge = z.number().min(0).max(100);
export const needsState = z.object({ hunger: gauge, thirst: gauge, cyberpsychosis: gauge });
export const needsSettings = z.object({ hud: z.boolean(), showBelow: gauge, psychosisShowFrom: gauge });
export type NeedsSettings = z.infer<typeof needsSettings>;
export const needsStarve = z.object({ fraction: z.number().positive().max(1) });
