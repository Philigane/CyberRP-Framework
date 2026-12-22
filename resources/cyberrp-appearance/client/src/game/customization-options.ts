import type {
  gameuiCharacterCustomizationOption,
  gameuiICharacterCustomizationSystem,
} from '@cybermp/client-types/game';

/** One customization option of V, as stored on the server. */
export interface SavedOption {
  category: 'head' | 'body' | 'arms';
  /** Name of the slot (`hairstyle`, `skin_color`, `nails_l`…). */
  name: string;
  /** Selected variant in that slot. */
  index: number;
  /** Position of the slot in its list, used when the name is not found. */
  slot?: number;
}

export interface ApplyReport {
  applied: number;
  unchanged: number;
  /** Censored or inactive options, left alone. */
  skipped: number;
  /** Saved options the editor does not list. */
  failed: number;
}

/**
 * Options linked to others (the skin tone drives the face, body and arms
 * skins): changed with `isInstant`, so the linked ones follow at once.
 */
export const INSTANT_OPTIONS = new Set(['skin_color']);

/** The game stores "no selection" as the unsigned value -1. */
const NO_SELECTION = 4294967295;

function safe<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

function readLists(system: gameuiICharacterCustomizationSystem) {
  return {
    head: safe(() => system.GetHeadOptions()) ?? [],
    body: safe(() => system.GetBodyOptions()) ?? [],
    arms: safe(() => system.GetArmsOptions()) ?? [],
  };
}

/**
 * Number of head options the system exposes. Outside the editor the head only
 * exposes `neck`, so a full list means the editor is ready to be read or set.
 */
export function headOptionCount(
  system: gameuiICharacterCustomizationSystem,
): number {
  return readLists(system).head.length;
}

/**
 * Reads every option of V. Only complete while the native editor is open:
 * call it when the player confirms the editor.
 */
export function readOptions(
  system: gameuiICharacterCustomizationSystem,
): SavedOption[] {
  const options: SavedOption[] = [];
  for (const [category, list] of Object.entries(readLists(system)) as [
    SavedOption['category'],
    gameuiCharacterCustomizationOption[],
  ][]) {
    list.forEach((option, slot) => {
      const name = safe(() => option.info?.name);
      const index = safe(() => option.currIndex);
      if (typeof name !== 'string' || !name) return;
      if (typeof index !== 'number' || !Number.isSafeInteger(index)) return;
      if (index < 0 || index === NO_SELECTION) return;
      options.push({ category, name, index, slot });
    });
  }
  return options;
}

/**
 * Censored and inactive options are left alone: an inactive option only
 * comes alive once another one (the hairstyle, say) selects it.
 */
function isSettable(option: gameuiCharacterCustomizationOption): boolean {
  return (
    safe(() => option.isActive) !== false &&
    safe(() => option.isCensored) !== true
  );
}

/**
 * One pass of the saved options on the open editor. Options already on the
 * right variant are left alone, so the game does not rebuild their mesh.
 * A switch can turn other options live or dead: run passes until one
 * applies nothing (see `AppearanceRestore`).
 */
export function applyOptions(
  system: gameuiICharacterCustomizationSystem,
  saved: SavedOption[],
): ApplyReport {
  const report: ApplyReport = {
    applied: 0,
    unchanged: 0,
    skipped: 0,
    failed: 0,
  };
  const lists = readLists(system);

  for (const entry of saved) {
    if (entry.index === NO_SELECTION) continue;
    const list = lists[entry.category];
    const option =
      list.find(
        (candidate) => safe(() => candidate.info?.name) === entry.name,
      ) ?? (entry.slot === undefined ? undefined : list[entry.slot]);
    if (!option) {
      report.failed++;
      continue;
    }
    if (safe(() => option.currIndex) === entry.index) {
      report.unchanged++;
      continue;
    }
    if (!isSettable(option)) {
      report.skipped++;
      continue;
    }
    try {
      system.ApplyChangeToOption(
        option,
        entry.index,
        INSTANT_OPTIONS.has(entry.name) ? true : undefined,
      );
      report.applied++;
    } catch {
      report.failed++;
    }
  }
  return report;
}
