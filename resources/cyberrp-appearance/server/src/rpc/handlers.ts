import { pageTexts } from '../page-texts';
import { z } from 'zod';
import {
  lookSchema,
  optionsSchema,
  type AppearanceView,
} from '../appearance-step';
import { checkAppearance } from '../checks';
import type { AppearanceConfig } from '../config';
import { closeWardrobeOnce, garmentListSchema } from '../outfit-step';
import {
  allowedOptions,
  defaultsFor,
  stripForbidden,
  validateOutfit,
} from '../rules';
import {
  appearanceDraftOf,
  completedSex,
  type CreationSessions,
} from '../sessions';

export type SubmitResult = { ok: true } | { ok: false; key: string };

export interface AppearanceHandlerDeps {
  config: AppearanceConfig;
  sessions: CreationSessions;
  view: AppearanceView;
}

const submitAppearanceSchema = z.object({
  options: optionsSchema,
  look: lookSchema,
});
const submitOutfitSchema = z.object({ garments: garmentListSchema });
const draftInputSchema = z.union([
  z.object({ options: optionsSchema }),
  z.object({ garments: garmentListSchema }),
]);

const invalid: SubmitResult = { ok: false, key: 'appearance.error_invalid' };
const noSession: SubmitResult = { ok: false, key: 'appearance.no_session' };

/** What each client RPC does, independent of the transport. Refusals are i18n keys. */
export function createAppearanceHandlers({
  config,
  sessions,
  view,
}: AppearanceHandlerDeps) {
  return {
    submitAppearance(playerId: number, input: unknown): SubmitResult {
      const state = sessions.appearance.get(playerId);
      if (!state) return noSession;
      const data = submitAppearanceSchema.safeParse(input);
      if (!data.success) return invalid;
      const verdict = checkAppearance(
        config,
        state.sex,
        state.originId,
        data.data.options,
      );
      if (!verdict.ok) return verdict;
      state.keepPuppet = true;
      state.session.complete({
        options: data.data.options,
        look: data.data.look,
        sex: state.sex,
        originId: state.originId,
      });
      return { ok: true };
    },

    submitOutfit(playerId: number, input: unknown): SubmitResult {
      const state = sessions.outfit.get(playerId);
      if (!state) return noSession;
      const data = submitOutfitSchema.safeParse(input);
      if (!data.success) return invalid;
      const verdict = validateOutfit(
        config,
        state.originId,
        data.data.garments,
      );
      if (!verdict.ok) return verdict;
      state.keep = data.data.garments;
      state.enteringWorld = true;
      state.session.complete({
        garments: data.data.garments,
        originId: state.originId,
      });
      closeWardrobeOnce(view, playerId, state);
      return { ok: true };
    },

    /**
     * Workstream D — the client switched the body of V in the open mirror
     * editor and the game confirmed the new sex. The session validates the
     * options against that sex from now on, and the character is written with
     * it.
     */
    setBodySex(playerId: number, input: unknown): SubmitResult {
      const parsed = z
        .object({
          sex: z.enum(['male', 'female']),
          options: optionsSchema.optional(),
        })
        .safeParse(input);
      if (!parsed.success) return invalid;
      const state = sessions.appearance.get(playerId);
      if (!state) return noSession;
      // Idempotent: the same sex twice changes nothing.
      if (state.sex === parsed.data.sex) return { ok: true };
      const outgoing = parsed.data.options ?? state.draft;
      if (outgoing) {
        state.draftsBySex ??= {};
        state.draftsBySex[state.sex] = stripForbidden(
          config,
          state.sex,
          state.originId,
          outgoing,
        );
      }
      state.sex = parsed.data.sex;
      const identity = completedSex(state.session);
      if (identity && identity !== state.sex) {
        sessions.mirrorSex.set(playerId, { sex: state.sex, over: identity });
      } else {
        sessions.mirrorSex.delete(playerId);
      }
      const remembered = state.draftsBySex?.[state.sex];
      if (remembered) state.draft = remembered;
      else delete state.draft;
      state.draftsBySex ??= {};
      state.session.updateDraft(appearanceDraftOf(state));
      view.openEditor(playerId, {
        locale: state.session.locale,
        ...pageTexts(state.session.locale),
        sex: state.sex,
        options: allowedOptions(config, state.sex, state.originId),
        start: defaultsFor(config, state.sex, state.originId, () => undefined),
        ...(state.draft ? { draft: state.draft } : {}),
      });
      return { ok: true };
    },

    back(playerId: number): void {
      const outfit = sessions.outfit.get(playerId);
      if (outfit) {
        outfit.keepPuppet = true;
        outfit.session.back();
      } else sessions.appearance.get(playerId)?.session.back();
    },

    updateDraft(playerId: number, input: unknown): void {
      const draft = draftInputSchema.safeParse(input);
      if (!draft.success) return;
      if ('options' in draft.data) {
        const state = sessions.appearance.get(playerId);
        if (!state) return;
        state.draft = stripForbidden(
          config,
          state.sex,
          state.originId,
          draft.data.options,
        );
        if (state.draftsBySex) state.draftsBySex[state.sex] = state.draft;
        state.session.updateDraft(appearanceDraftOf(state));
      } else {
        const state = sessions.outfit.get(playerId);
        if (!state) return;
        state.draft = draft.data.garments;
        state.session.updateDraft({ garments: draft.data.garments });
      }
    },

  };
}
export type AppearanceHandlers = ReturnType<typeof createAppearanceHandlers>;
