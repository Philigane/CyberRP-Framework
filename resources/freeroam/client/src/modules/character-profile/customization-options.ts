import type {
  gameuiCharacterCustomizationOption,
  gameuiICharacterCustomizationSystem,
} from '@cybermp/client-types/game';
import type { CharacterAppearanceOption } from '@freeroam/shared/character-profile';

/**
 * The game stores "no selection" for an option as the unsigned value -1.
 */
export const NO_SELECTION = 4294967295;

function safe<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** The three lists of options of the game, empty when they are unreadable. */
export function readOptionLists(system: gameuiICharacterCustomizationSystem): {
  head: gameuiCharacterCustomizationOption[];
  body: gameuiCharacterCustomizationOption[];
  arms: gameuiCharacterCustomizationOption[];
} {
  return {
    head: safe(() => system.GetHeadOptions()) ?? [],
    body: safe(() => system.GetBodyOptions()) ?? [],
    arms: safe(() => system.GetArmsOptions()) ?? [],
  };
}

/**
 * Finds the option of the game matching a saved entry.
 *
 * The name of an option is the name of the appearance it drives
 * (`hairstyle`, `skin_color`, `nails_l`…): it identifies the slot and does
 * not change when the player picks another variant — the variant is the
 * index. The position in the list is only a fallback, for the profiles
 * captured without a name.
 */
export function findOption(
  list: gameuiCharacterCustomizationOption[],
  saved: CharacterAppearanceOption,
): gameuiCharacterCustomizationOption | undefined {
  const byName = list.find((candidate) => {
    const info = safe(() => candidate.info);
    const name = safe(() => info?.name);
    return name === saved.name;
  });
  if (byName) return byName;
  if (typeof saved.slot === 'number') return list[saved.slot];
  return undefined;
}

/**
 * Applies the saved options to the customization system of the editor.
 * Only meant to run while the native editor is alive.
 */
export function applySavedOptions(
  system: gameuiICharacterCustomizationSystem,
  saved: CharacterAppearanceOption[],
): { applied: number; unchanged: number; failed: number; sample: string[] } {
  const report = {
    applied: 0,
    unchanged: 0,
    failed: 0,
    sample: [] as string[],
  };
  const lists = readOptionLists(system);
  const byCategory = new Map<
    CharacterAppearanceOption['category'],
    gameuiCharacterCustomizationOption[]
  >([
    ['head', lists.head],
    ['body', lists.body],
    ['arms', lists.arms],
  ]);

  for (const entry of saved) {
    // "No selection" is left to the state of the editor.
    if (entry.index === NO_SELECTION) continue;
    const option = findOption(byCategory.get(entry.category) ?? [], entry);
    if (!option) {
      report.failed++;
      continue;
    }
    // The option already holds the wanted variant: applying it again would
    // ask the game to rebuild the same mesh for nothing.
    const current = safe(() => option.currIndex);
    if (current === entry.index) {
      report.unchanged++;
      continue;
    }
    try {
      system.ApplyChangeToOption(option, entry.index);
      report.applied++;
      if (report.sample.length < 12) {
        report.sample.push(`${entry.name}=${entry.index}`);
      }
    } catch {
      report.failed++;
    }
  }
  return report;
}
