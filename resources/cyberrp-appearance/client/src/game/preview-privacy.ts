import type { BodySex } from './body-sex';
import { createVisualCatalog } from './puppet-catalog';

// The preview NPC does not have the player's garment system to occlude skin.
// Match the actual recipe family, not the folder (it also contains chest parts).
export function previewPrivacy(
  sex: BodySex,
  choices: ReadonlyMap<string, number>,
  resourceId: (path: string) => string | null,
) {
  const catalog = createVisualCatalog(sex);
  const hidden = sex === 'male' ? catalog.family('genitals') : [];
  const paths = new Set<string>();
  const ids = new Set<string>();
  for (const path of hidden) {
    paths.add(path.toLowerCase());
    const id = resourceId(path);
    if (id && id !== '0') ids.add(id);
  }

  // A draft or a wardrobe fitting can omit the underwear option.
  // Never write this fallback into the character's choices.
  const view = new Map(choices);
  if (sex === 'male' &&
      !catalog.resolve('underpants', choices.get('underpants') ?? -1, choices)?.length) {
    view.set('underpants', 0);
  }
  return {
    view,
    excludes(path: string, id?: string | null, bind?: string) {
      return sex === 'male' && (
        bind === 'penis_dangles' ||
        paths.has(path.replaceAll('/', '\\').toLowerCase()) ||
        (id != null && ids.has(id))
      );
    },
  };
}
