import { z } from 'zod';
import type { OriginConfig } from '../config';
import { type OriginSessions, originDraftSchema } from '../origin-step';

export type OriginResult = { ok: true } | { ok: false; reason: string };

export interface OriginHandlerDeps {
  config: OriginConfig;
  sessions: OriginSessions;
}

const completeSchema = z.object({ originId: z.string().max(64) });

/** What each client RPC does, independent of the transport. Reasons are i18n keys. */
export function createOriginHandlers({ config, sessions }: OriginHandlerDeps) {
  const ids = new Set(config.origins.map((f) => f.id));
  return {
    complete(playerId: number, input: unknown): OriginResult {
      const session = sessions.get(playerId);
      if (!session) return { ok: false, reason: 'origins.no_session' };
      const data = completeSchema.safeParse(input);
      if (!data.success || !ids.has(data.data.originId)) {
        return { ok: false, reason: 'origins.unknown_origin' };
      }
      session.complete({ originId: data.data.originId });
      return { ok: true };
    },
    back(playerId: number): void {
      sessions.get(playerId)?.back();
    },
    updateDraft(playerId: number, input: unknown): void {
      const draft = originDraftSchema.safeParse(input);
      if (draft.success) sessions.get(playerId)?.updateDraft(draft.data);
    },
  };
}
export type OriginHandlers = ReturnType<typeof createOriginHandlers>;
