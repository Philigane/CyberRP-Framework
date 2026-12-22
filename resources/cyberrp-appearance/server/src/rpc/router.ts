import type { RpcRouter } from '@cybermp/rpc-router/server';
import { RpcApplyType, type RpcServerContext } from '@cybermp/rpc-server';
import { z } from 'zod';
import { lookSchema, optionsSchema } from '../appearance-step';
import { garmentListSchema } from '../outfit-step';
import type { AppearanceHandlers } from './handlers';

const zResult = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), key: z.string() }),
]);
const zSubmitAppearance = z.object({ options: optionsSchema, look: lookSchema });
const zSubmitOutfit = z.object({ garments: garmentListSchema });
const zDraft = z.union([
  z.object({ options: optionsSchema }),
  z.object({ garments: garmentListSchema }),
]);

/** The procedures the appearance client calls; every handler lives in handlers.ts. */
export function buildRouter(r: RpcRouter<RpcServerContext>, h: AppearanceHandlers) {
  const p = () => r.procedure.method(RpcApplyType.REGISTER).validate({ input: true });
  return {
    appearance: {
      submitAppearance: p()
        .input(zSubmitAppearance)
        .output(zResult)
        .handler((c) => h.submitAppearance(c.player.id, c.data)),
      submitOutfit: p()
        .input(zSubmitOutfit)
        .output(zResult)
        .handler((c) => h.submitOutfit(c.player.id, c.data)),
      back: p().handler((c) => h.back(c.player.id)),
      updateDraft: p()
        .input(zDraft)
        .handler((c) => h.updateDraft(c.player.id, c.data)),
      /** Workstream D — the sex of the body, once the game confirmed it. */
      setBodySex: p()
        .input(z.object({ sex: z.enum(['male', 'female']), options: optionsSchema.optional() }))
        .output(zResult)
        .handler((c) => h.setBodySex(c.player.id, c.data)),
    },
  };
}

export type ServerRouter = ReturnType<typeof buildRouter>;
