import type { CreationStepDef } from '@cyberrp/sdk/types';
import { z } from 'zod';

export interface CoreStepsView {
  showCreation(
    mpPlayerId: number,
    stepId: string,
    payload: Record<string, unknown>,
  ): void;
  /** tabs of the whole creation flow, in order */
  tabs(): { id: string; title: string }[];
  /** sex of the player's game body, once their client reported it */
  bodySexOf?(mpPlayerId: number): 'male' | 'female' | undefined;
}

const NAME = /^[\p{L}][\p{L} '\-]{1,23}$/u;
const MIN_BIRTH = '1990-01-01';
const MAX_BIRTH = '2059-12-31';

const name = z.string().trim().regex(NAME);

const isoDate = z.string().refine((v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    return false;
  }
  return v >= MIN_BIRTH && v <= MAX_BIRTH;
});

export const identitySchema = z.object({
  firstname: name,
  lastname: name,
  birthdate: isoDate,
  sex: z.enum(['male', 'female']),
});
export type IdentityData = z.infer<typeof identitySchema>;

/**
 * A draft is the form as typed so far: empty or not-yet-valid fields must not
 * throw the whole draft away, so only its shape and lengths are checked.
 */
const draftField = (max: number) => z.string().max(max);
const identityDraftSchema = z
  .object({
    firstname: draftField(24),
    lastname: draftField(24),
    birthdate: draftField(10),
    sex: draftField(6),
  })
  .partial();

export const descriptionSchema = z.object({
  description: z.string().max(1000),
});
export type DescriptionData = z.infer<typeof descriptionSchema>;

/** Both steps are written by `insertCharacter`, hence no `persist`. */
export function createCoreSteps(view: CoreStepsView): {
  identityStep: CreationStepDef<IdentityData>;
  descriptionStep: CreationStepDef<DescriptionData>;
} {
  const show = (id: string, session: { playerId: number }, draft: unknown) =>
    view.showCreation(session.playerId, id, {
      step: id,
      tabs: view.tabs(),
      draft,
      ...(id === 'identity' && view.bodySexOf?.(session.playerId)
        ? { bodySex: view.bodySexOf(session.playerId) }
        : {}),
    });
  return {
    identityStep: {
      id: 'identity',
      order: 10,
      title: 'creation.identity',
      schema: identitySchema,
      draftSchema: identityDraftSchema,
      start: (session, draft) => show('identity', session, draft),
    },
    descriptionStep: {
      id: 'description',
      order: 90,
      title: 'creation.description',
      schema: descriptionSchema,
      draftSchema: descriptionSchema.partial(),
      start: (session, draft) => show('description', session, draft),
    },
  };
}
