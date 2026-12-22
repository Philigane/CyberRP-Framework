/*
 * Copy of resources/cyberrp-appearance/client/src/rpc/ui-contract.ts: the page
 * types its router from it, so a drift against the client fails to compile once
 * the copy is updated. Kept in sync by hand (the page never imports the client package).
 */
import { contract } from '@cybermp/rpc-router/server';
import { z } from 'zod';

const zCategory = z.enum(['head', 'body', 'arms']);

/** One option of the editor page: what the server sent (`OptionView`) plus the live index and count. */
export const zEditorOption = z.object({
  category: zCategory,
  slot: z.number(),
  name: z.string(),
  group: z.string(),
  label: z.record(z.string(), z.string()),
  blockedValues: z.array(z.number()),
  /** Native 0-based index (the page shows index + 1). */
  index: z.number(),
  count: z.number(),
});

export const zWardrobeGarment = z.object({
  record: z.string(),
  area: z.string(),
  image: z.string().optional(),
  /** Name in the game language (`GetLocalizedText`). */
  name: z.string(),
});

const zLocale = z.string().min(1).max(16);

export const zEditorState = z.object({
  /** Language of the page texts (the session locale the server sent). */
  locale: zLocale,
  /** the page's texts in that language, and the server default (absent: bundled fr/en) */
  texts: z.record(z.string(), z.string()).optional(),
  defaultLocale: zLocale.optional(),
  /** the sex of the body, as the server knows it (the player may change it). */
  sex: z.enum(['male', 'female']),
  options: z.array(zEditorOption),
});
export const zWardrobeState = z.object({
  locale: zLocale,
  /** the page's texts in that language, and the server default (absent: bundled fr/en) */
  texts: z.record(z.string(), z.string()).optional(),
  defaultLocale: zLocale.optional(),
  garments: z.array(zWardrobeGarment).max(4096),
  /** Records chosen so far (at most one per area). */
  selected: z.array(z.string()),
  /** Records V wears right now (a hovered garment is worn without being selected). */
  equipped: z.array(z.string()),
  pending: z.boolean().optional(),
});

export type EditorState = z.infer<typeof zEditorState>;
export type WardrobeState = z.infer<typeof zWardrobeState>;

/**
 * `appearance.ui.*`, client -> page: what the cyberrp-appearance page
 * (routes /appearance, /outfit, /cover) implements. The page types its router
 * from this contract, so a drift fails to compile.
 */
export const uiContract = {
  appearance: {
    ui: {
      editorState: contract.input(zEditorState).build(),
      wardrobeState: contract.input(zWardrobeState).build(),
      /** An i18n key of the `appearance` namespace; the editor stays open and the page offers Retry. */
      error: contract.input(z.object({ key: z.string() })).build(),
      /** Loading screen (restoration). */
      // `locale` is the session one when known: after a reconnect the cover is
      // the first thing drawn, before any editor or wardrobe state.
      cover: contract
        .input(z.object({ on: z.boolean(), locale: z.string().min(1).max(16).optional() }))
        .build(),
      /** Nothing to show any more (editor or wardrobe closed). */
      hide: contract.build(),
    },
  },
};

export type UiContract = typeof uiContract;
