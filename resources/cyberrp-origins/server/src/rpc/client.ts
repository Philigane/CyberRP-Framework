import { createRouterClient } from '@cybermp/rpc-router/client';
import { contract } from '@cybermp/rpc-router/server';
import { MpEnv } from '@cybermp/rpc-server';
import type { MpPlayer } from '@cybermp/server-types';
import { z } from 'zod';
import { rpc } from './rpc';
import { optional, originOptionSchema } from './schema';

/** What the server triggers on the cyberrp-origins client script (Task 4 implements it). */
export const clientContract = {
  origins: {
    show: contract
      .input(
        z.object({
          locale: z.string().min(1).max(16),
          texts: optional(z.record(z.string(), z.string())),
          origins: z.array(originOptionSchema),
          draft: optional(z.object({ originId: optional(z.string()) })),
        }),
      )
      .build(),
    hide: contract.build(),
  },
};

export type ClientRouter = typeof clientContract;

export const client = createRouterClient<
  ClientRouter,
  MpEnv.SERVER,
  MpEnv.CLIENT,
  MpPlayer | number
>({ rpc, targetEnv: MpEnv.CLIENT });
