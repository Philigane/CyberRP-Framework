import { RpcApplyType, type RpcClientContext } from '@cybermp/rpc-client';
import { type InferRouterInputs, RpcRouter } from '@cybermp/rpc-router/server';
import { z } from 'zod';
import type { ClientRouter as ServerSideClientRouter } from '../../../server/src/rpc/client';
import type { OriginShowPayload } from '../screens';
import { rpc } from './rpc';
import { optional, originOptionSchema } from '../../../server/src/rpc/schema';

export const r = new RpcRouter<RpcClientContext>(rpc);

/** What each order of the server does, independent of the transport. */
export interface ClientHandlers {
  show(input: OriginShowPayload): void;
  hide(): void;
}

/**
 * The procedures the cyberrp-origins server triggers. Mirrors `clientContract`
 * of the server; the assertion at the bottom fails to compile on drift.
 */
export function buildClientRouter(h: ClientHandlers) {
  // ON, not REGISTER: the server triggers these orders (see the core client).
  const p = () => r.procedure.method(RpcApplyType.ON).validate({ input: true });
  return {
    origins: {
      show: p()
        .input(
          z.object({
            locale: z.string().min(1).max(16),
            texts: optional(z.record(z.string(), z.string())),
            origins: z.array(originOptionSchema),
            draft: optional(z.object({ originId: optional(z.string()) })),
          }),
        )
        .handler((c) => h.show(c.data)),
      hide: p().handler(() => h.hide()),
    },
  };
}

export type ClientRouter = ReturnType<typeof buildClientRouter>;

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
  ? true
  : false;
type ClientInputs = InferRouterInputs<ClientRouter>['origins'];
type ServerInputs = InferRouterInputs<ServerSideClientRouter>['origins'];
/** Compile-time check: the inputs this client accepts are exactly what the server sends. */
export const clientRouterMatchesServer: Same<ClientInputs, ServerInputs> = true;
