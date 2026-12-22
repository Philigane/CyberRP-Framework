import { viewSchema } from '../inventory/schemas';
import { contract } from '@cybermp/rpc-router/server';
import { createRouterClient } from '@cybermp/rpc-router/client';
import { MpEnv } from '@cybermp/rpc-server';
import type { MpPlayer } from '@cybermp/server-types';
import { z } from 'zod';
import { rpc } from './rpc';

/**
 * What the server may trigger on the cyberrp browser page. The session UI goes
 * through the client script (see client.ts); this tree is the browser side of
 * the contract, implemented by the browser router (Task 13).
 */
export const browserContract = {
  inventory: { changed: contract.input(viewSchema).build() },
  cyberrp: {
    navigate: contract.input(z.enum(['login', 'characters', 'creation', 'none'])).build(),
    setView: contract.input(z.record(z.string(), z.unknown())).build(),
    setLocale: contract
      .input(
        z.object({
          locale: z.string(),
          defaultLocale: z.string(),
          locales: z.array(z.object({ code: z.string(), name: z.string() })),
          texts: z.record(z.string(), z.string()),
        }),
      )
      .build(),
  },
};

export type BrowserRouter = typeof browserContract;

export const browser = createRouterClient<
  BrowserRouter,
  MpEnv.SERVER,
  MpEnv.BROWSER,
  MpPlayer | number
>({ rpc, targetEnv: MpEnv.BROWSER });
