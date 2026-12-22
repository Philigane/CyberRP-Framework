import { pageTexts } from './page-texts';
import type { CreationStepDef, Db, Locale } from '@cyberrp/sdk/types';
import { z } from 'zod';
import { opaque } from './opaque-schema';
import { persistAppearance } from './appearance-extension';
import {
  CATEGORIES,
  type AppearanceConfig,
  type SavedOption,
  type Sex,
} from './config';
import {
  allowedOptions,
  defaultsFor,
  stripForbidden,
  type OptionView,
} from './rules';
import {
  appearanceDraftOf,
  appearanceSex,
  completedOrigin,
  completedSex,
  type CreationSessions,
} from './sessions';

export interface AppearanceStepData {
  options: SavedOption[];
  look: string[] | null;
  sex: Sex;
  originId: string;
}

export interface OpenEditorPayload {
  /** the session locale: the page draws its own texts in it */
  locale: Locale;
  /** the sex of the body, as the server knows it */
  sex: Sex;
  options: OptionView[];
  start: SavedOption[];
  completedAppearance?: boolean;
  draft?: SavedOption[];
}

/** What the steps need from the client side (implemented over RPC in index.ts). */
export interface AppearanceView {
  openEditor(mpPlayerId: number, payload: OpenEditorPayload): void;
  closeEditor(mpPlayerId: number, keepPuppet?: boolean): void;
  openWardrobe(
    mpPlayerId: number,
    payload: {
      locale: Locale;
      garments: { record: string; area: string; image?: string }[];
      selected: string[];
      appearance?: { sex: Sex; options: SavedOption[] };
      location?: import('./config').OutfitLocation;
    },
  ): void;
  closeWardrobe(mpPlayerId: number, payload: { keep: string[]; keepPuppet?: boolean; enteringWorld?: boolean }): void;
  restore(
    mpPlayerId: number,
    payload: {
      locale: Locale;
      sex: Sex;
      options: SavedOption[];
      look: string[] | null;
    },
  ): void;
}

export const savedOptionSchema = z.object({
  category: z.enum(CATEGORIES),
  slot: z.number().int().nonnegative(),
  name: z.string().min(1).max(64),
  index: z.number().int().nonnegative(),
});
export const optionsSchema = z.array(savedOptionSchema).max(512);
export const lookSchema = z.array(z.string().max(128)).max(128).nullable();

const sexSchema = z.enum(['male', 'female']);
export const appearanceDraftSchema = z
  .object({
    options: optionsSchema,
    bodies: z.object({
      male: optionsSchema.optional(),
      female: optionsSchema.optional(),
    }),
    bodySex: sexSchema,
    identitySex: sexSchema,
  })
  .partial();

export const appearanceDataSchema = z.strictObject({
  options: optionsSchema,
  look: lookSchema,
  sex: z.enum(['male', 'female']),
  originId: z.string().min(1).max(64),
});

// What the core receives (see opaque-schema.ts): same rules, no walkable zod internals.
const stepDataSchema = opaque(appearanceDataSchema);
const stepDraftSchema = opaque(appearanceDraftSchema);

export interface AppearanceStepDeps {
  config: AppearanceConfig;
  view: AppearanceView;
  sessions: CreationSessions;
  log: (message: string) => void;
}

export function createAppearanceStep({
  config,
  view,
  sessions,
  log,
}: AppearanceStepDeps): CreationStepDef<AppearanceStepData> {
  return {
    id: 'appearance',
    order: 30,
    title: 'appearance.step_title',
    schema: stepDataSchema,
    draftSchema: stepDraftSchema,
    start(session, draft) {
      const parsedDraft = appearanceDraftSchema.safeParse(draft);
      const identity = completedSex(session);
      const draftData = parsedDraft.success ? parsedDraft.data : undefined;
      const sameIdentity = draftData?.identitySex === identity;
      const rememberedSex = sameIdentity ? draftData?.bodySex : undefined;
      const sex = rememberedSex ?? appearanceSex(sessions, session);
      const originId = completedOrigin(session);
      if (!sex || !originId) {
        log(
          `CyberRP appearance: player ${session.playerId} reached the appearance step without ${
            sex ? 'an origin' : 'an identity'
          }, going back`,
        );
        session.back();
        return;
      }
      // Back from a later step, or the origin changed: what was saved is shown
      // again, minus what the (possibly new) origin may not have.
      const completed = appearanceDataSchema
        .partial()
        .safeParse(session.completed['appearance']);
      const previous = completed.success ? completed.data.options : undefined;
      const savedBodies = sameIdentity ? draftData?.bodies : undefined;
      const draftsBySex = savedBodies
        ? Object.fromEntries(
            Object.entries(savedBodies).map(([body, options]) => [
              body,
              stripForbidden(
                config,
                body as 'male' | 'female',
                originId,
                options,
              ),
            ]),
          )
        : undefined;
      const savedDraft =
        draftsBySex?.[sex] ??
        (!draftData?.identitySex || sameIdentity
          ? draftData?.options
          : undefined);
      const draftOptions = savedDraft && !appearanceDataSchema.safeParse(draft).success
        ? stripForbidden(config, sex, originId, savedDraft)
        : undefined;
      const start =
        previous !== undefined
          ? stripForbidden(config, sex, originId, previous)
          : defaultsFor(config, sex, originId, log);

      sessions.appearance.set(session.playerId, {
        session,
        sex,
        originId,
        ...(draftOptions || previous ? { draft: draftOptions ?? start } : {}),
        ...(draftsBySex ? { draftsBySex } : {}),
      });
      view.openEditor(session.playerId, {
        locale: session.locale,
        ...pageTexts(session.locale),
        sex,
        options: allowedOptions(config, sex, originId),
        start,
        ...(previous ? { completedAppearance: true } : {}),
        ...(draftOptions ? { draft: draftOptions } : {}),
      });
    },
    snapshot(session) {
      const state = sessions.appearance.get(session.playerId);
      return state?.draft || state?.draftsBySex
        ? appearanceDraftOf(state)
        : undefined;
    },
    stop(session) {
      const keep = sessions.appearance.get(session.playerId)?.keepPuppet;
      sessions.appearance.delete(session.playerId);
      if (keep) view.closeEditor(session.playerId, true);
      else view.closeEditor(session.playerId);
    },
    persist: (characterId: number, data: AppearanceStepData, tx: Db) =>
      persistAppearance(config, characterId, data, tx),
  };
}
