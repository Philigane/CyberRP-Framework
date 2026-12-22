import type { RpcRouter } from '@cybermp/rpc-router/server';
import { RpcApplyType, type RpcServerContext } from '@cybermp/rpc-server';
import type { MpPlayer } from '@cybermp/server-types';
import { z } from 'zod';
import type { OriginHandlers } from './handlers';

const zResult = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.string() }),
]);
const zOriginInput = z.object({ originId: z.string().max(64) });

/** The procedures the origin client calls; every handler lives in handlers.ts. */
export function buildRouter(
  r: RpcRouter<RpcServerContext>,
  h: OriginHandlers,
  starter: (player: MpPlayer, characterId: number) => Promise<{
    money: number;
    items: { record: string; quantity: number }[];
  } | null>,
) {
  const p = () => r.procedure.method(RpcApplyType.REGISTER).validate({ input: true });
  return {
    origins: {
      complete: p()
        .input(zOriginInput)
        .output(zResult)
        .handler((c) => h.complete(c.player.id, c.data)),
      back: p().handler((c) => h.back(c.player.id)),
      updateDraft: p()
        .input(zOriginInput)
        .handler((c) => h.updateDraft(c.player.id, c.data)),
      claimStarter: p()
        .input(z.object({ characterId: z.number().int().positive() }))
        .output(z.object({
          money: z.number(),
          items: z.array(z.object({ record: z.string(), quantity: z.number() })),
        }).nullable())
        .handler((c) => starter(c.player, c.data.characterId)),
    },
  };
}

export type ServerRouter = ReturnType<typeof buildRouter>;
