import { type Locale, translate } from '../i18n';
import type { OriginOption } from '../../../server/src/rpc/schema';

/** Payload of `origins.show`. */
export interface OriginShowPayload {
  locale: Locale;
  /** the page's texts in that locale, sent by the server */
  texts?: Record<string, string> | undefined;
  origins: readonly (Omit<OriginOption, 'logo' | 'restrictions' | 'items' | 'vehicles' | 'wardrobe'> & {
    logo?: string | null | undefined;
    restrictions?: ReadonlyArray<{ name: string; values: readonly number[] }> | undefined;
    items?: ReadonlyArray<{ name: string; quantity: number }> | undefined;
    vehicles?: readonly string[] | undefined;
    wardrobe?: readonly string[] | undefined;
  })[];
  draft?: { originId?: string | undefined } | null | undefined;
}

export interface OriginListView {
  items: { id: string; name: string; description: string; logo?: string }[];
  /** the origin picked so far; undefined when nothing (or an unknown id) is picked */
  selectedId: string | undefined;
  canContinue: boolean;
  texts: { heading: string; confirm: string; back: string; selectPrompt: string };
}

/**
 * What the origin page draws: the list in the server's order and the current
 * pick. `picked` is the player's choice on the page; it defaults to the draft's.
 */
export function originListView(
  payload: OriginShowPayload,
  locale: Locale,
  picked: string | undefined = payload.draft?.originId,
): OriginListView {
  const items = payload.origins.map((f) => ({
    id: f.id,
    name: f.name,
    description: f.description,
    ...(f.logo ? { logo: f.logo } : {}),
  }));
  const selectedId = items.some((i) => i.id === picked) ? picked : undefined;
  return {
    items,
    selectedId,
    canContinue: selectedId !== undefined,
    texts: {
      heading: translate(locale, 'heading'),
      confirm: translate(locale, 'confirm'),
      back: translate(locale, 'back'),
      selectPrompt: translate(locale, 'select_prompt'),
    },
  };
}
