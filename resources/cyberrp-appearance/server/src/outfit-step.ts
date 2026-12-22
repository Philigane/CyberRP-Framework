import { pageTexts } from './page-texts';
import type { CreationStepDef, CyberRPServerApi, Db } from '@cyberrp/sdk/types';
import { z } from 'zod';
import { appearanceDataSchema, type AppearanceView } from './appearance-step';
import type { AppearanceConfig } from './config';
import { defaultOutfitFor, garmentsFor, validateOutfit } from './rules';
import { opaque } from './opaque-schema';
import { completedOrigin, type CreationSessions, type OutfitState } from './sessions';

export interface OutfitStepData {
  garments: string[];
  originId: string;
}

export const garmentListSchema = z.array(z.string().min(1).max(128)).max(64);
export const outfitDraftSchema = z.object({ garments: garmentListSchema }).partial();

const outfitDataSchema = z.strictObject({
  garments: garmentListSchema,
  originId: z.string().min(1).max(64),
});

// What the core receives (see opaque-schema.ts): same rules, no walkable zod internals.
const stepDataSchema = opaque(outfitDataSchema);
const stepDraftSchema = opaque(outfitDraftSchema);

/** Keeps, in order, the garments the origin may wear without two sharing an area. */
export function filterGarments(
  config: AppearanceConfig,
  originId: string,
  records: string[],
): string[] {
  const kept: string[] = [];
  for (const record of records) {
    if (validateOutfit(config, originId, [...kept, record]).ok) kept.push(record);
  }
  return kept;
}

/** Tells the client to close the wardrobe, once, whichever of stop or submit comes first. */
export function closeWardrobeOnce(view: AppearanceView, playerId: number, state: OutfitState) {
  if (state.closed) return;
  state.closed = true;
  view.closeWardrobe(playerId, {
    keep: state.keep,
    ...(state.keepPuppet ? { keepPuppet: true } : {}),
    ...(state.enteringWorld ? { enteringWorld: true } : {}),
  });
}

export interface OutfitStepDeps {
  config: AppearanceConfig;
  inventory: Pick<CyberRPServerApi['inventory'], 'seed'>;
  view: AppearanceView;
  sessions: CreationSessions;
  log: (message: string) => void;
}

export function createOutfitStep({
  config,
  inventory,
  view,
  sessions,
  log,
}: OutfitStepDeps): CreationStepDef<OutfitStepData> {
  return {
    id: 'outfit',
    order: 40,
    title: 'appearance.outfit_title',
    schema: stepDataSchema,
    draftSchema: stepDraftSchema,
    start(session, draft) {
      const originId = completedOrigin(session);
      if (!originId) {
        log(
          `CyberRP appearance: player ${session.playerId} reached the outfit step without an origin, going back`,
        );
        session.back();
        return;
      }
      const completed = outfitDataSchema.partial().safeParse(session.completed['outfit']);
      const appearance = appearanceDataSchema.safeParse(session.completed['appearance']);
      const parsedDraft = outfitDraftSchema.safeParse(draft);
      const selected =
        parsedDraft.success && parsedDraft.data.garments
          ? filterGarments(config, originId, parsedDraft.data.garments)
          : completed.success && completed.data.garments
            ? filterGarments(config, originId, completed.data.garments)
            : defaultOutfitFor(config, originId, log);
      sessions.outfit.set(session.playerId, {
        session,
        originId,
        draft: selected,
        keep: [],
        closed: false,
      });
      view.openWardrobe(session.playerId, {
        locale: session.locale,
        ...pageTexts(session.locale),
        garments: garmentsFor(config, originId).map((g) => ({
          record: g.record,
          area: g.area,
          ...(g.image ? { image: g.image } : {}),
        })),
        selected,
        ...(appearance.success ? { appearance: { sex: appearance.data.sex, options: appearance.data.options } } : {}),
        ...(config.outfitLocation ? { location: config.outfitLocation } : {}),
      });
    },
    snapshot(session) {
      const draft = sessions.outfit.get(session.playerId)?.draft;
      return draft ? { garments: draft } : undefined;
    },
    stop(session) {
      const state = sessions.outfit.get(session.playerId);
      sessions.outfit.delete(session.playerId);
      if (state) closeWardrobeOnce(view, session.playerId, state);
    },
    async persist(characterId: number, data: OutfitStepData, tx: Db) {
      // Trust the origin persisted earlier in this transaction, not the submitted id.
      const rows = await tx.query<{ origin_id: string }>(
        'SELECT origin_id FROM character_origins WHERE character_id = ?', [characterId],
      );
      const originId = rows[0]?.origin_id;
      if (!originId) throw new Error('character ' + characterId + ' has no origin, outfit not saved');
      const verdict = validateOutfit(config, originId, data.garments);
      if (!verdict.ok) throw new Error('outfit refused for origin "' + originId + '": ' + verdict.key);
      for (const record of data.garments) {
        const result = await inventory.seed(characterId, record, 1, { worn: true }, tx);
        if (!result.ok) throw new Error('outfit seed refused for ' + record + ': ' + result.reason);
      }
    },
  };
}
