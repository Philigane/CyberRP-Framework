import { createRouterClient } from '@cybermp/rpc-router/client';
import { contract } from '@cybermp/rpc-router/server';
import { MpEnv } from '@cybermp/rpc-server';
import type { MpPlayer } from '@cybermp/server-types';
import { z } from 'zod';
import { CATEGORIES, GARMENT_AREAS, outfitLocationSchema } from '../config';
import { rpc } from './rpc';
import { optional } from './schema';

const zSavedOption = z.object({
  category: z.enum(CATEGORIES),
  slot: z.number(),
  name: z.string(),
  index: z.number(),
});
const zOptionView = z.object({
  category: z.enum(CATEGORIES),
  slot: z.number(),
  name: z.string(),
  group: z.string(),
  label: z.record(z.string(), z.string()),
  blockedValues: z.array(z.number()),
});

/** What the server triggers on the cyberrp-appearance client script (Task 7 implements it). */
export const clientContract = {
  appearance: {
    openEditor: contract
      .input(
        z.object({
          locale: z.string().min(1).max(16),
          texts: optional(z.record(z.string(), z.string())),
          defaultLocale: optional(z.string().min(1).max(16)),
          sex: z.enum(['male', 'female']),
          options: z.array(zOptionView),
          start: z.array(zSavedOption),
          completedAppearance: optional(z.boolean()),
            draft: optional(z.array(zSavedOption)),
        }),
      )
      .build(),
    closeEditor: contract.input(z.object({ keepPuppet: optional(z.boolean()) })).build(),
    openWardrobe: contract
      .input(
        z.object({
          locale: z.string().min(1).max(16),
          texts: optional(z.record(z.string(), z.string())),
          defaultLocale: optional(z.string().min(1).max(16)),
          garments: z.array(
            z.object({
              record: z.string(),
              area: z.enum(GARMENT_AREAS),
              image: optional(z.string()),
            }),
          ),
          selected: z.array(z.string()),
          appearance: optional(z.object({ sex: z.enum(['male', 'female']), options: z.array(zSavedOption) })),
          location: optional(outfitLocationSchema),
        }),
      )
      .build(),
    closeWardrobe: contract.input(z.object({
      keep: z.array(z.string()),
      keepPuppet: optional(z.boolean()),
      enteringWorld: optional(z.boolean()),
    })).build(),
    restore: contract
      .input(
        z.object({
          locale: z.string().min(1).max(16),
          texts: optional(z.record(z.string(), z.string())),
          defaultLocale: optional(z.string().min(1).max(16)),
          sex: z.enum(['male', 'female']),
          options: z.array(zSavedOption),
          look: z.array(z.string()).nullable(),
        }),
      )
      .build(),
  },
};

export type ClientRouter = typeof clientContract;

export const client = createRouterClient<
  ClientRouter,
  MpEnv.SERVER,
  MpEnv.CLIENT,
  MpPlayer | number
>({ rpc, targetEnv: MpEnv.CLIENT });
