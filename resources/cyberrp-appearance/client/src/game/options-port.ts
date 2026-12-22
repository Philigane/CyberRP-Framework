import type { gameuiICharacterCustomizationSystem } from '@cybermp/client-types/game';
import {
  applyOptions,
  headOptionCount,
  INSTANT_OPTIONS,
  readOptions,
  type SavedOption,
} from './customization-options';
import { discoverCount, infoValueCount } from './option-count';
import { mp } from './mp';

export type SlotOption = SavedOption & { slot: number };
type Category = SavedOption['category'];

/** What the editor session needs from the game options (a fake in the tests). */
export interface OptionsPort {
  /** The editor exposes its full list (outside it, the head only has `neck`). */
  isReady(): boolean;
  /** Every option V has, with its slot. */
  read(): SlotOption[];
  /** One pass of `saved` on the options; `applied` is how many changed. */
  apply(saved: SlotOption[]): { applied: number };
  /** Sets one option by its (category, slot). */
  set(category: Category, slot: number, index: number): void;
  /** Number of values of an option; `undefined` when it cannot be found. */
  count(category: Category, slot: number): number | undefined;
  /** What the game holds at (category, slot), for the log. */
  inspect?(category: Category, slot: number): string;
}

const LISTS = {
  head: (s: gameuiICharacterCustomizationSystem) => s.GetHeadOptions(),
  body: (s: gameuiICharacterCustomizationSystem) => s.GetBodyOptions(),
  arms: (s: gameuiICharacterCustomizationSystem) => s.GetArmsOptions(),
} as const;

/** The options of the live customization system. */
export function createOptionsPort(): OptionsPort {
  const system = () => mp.game.ScriptGameInstance.GetCharacterCustomizationSystem();
  /** Counts do not change during a session: found once per (category, slot). */
  const counts = new Map<string, number | undefined>();

  const optionAt = (category: Category, slot: number) => LISTS[category](system())[slot];

  return {
    isReady() {
      try {
        return headOptionCount(system()) > 1;
      } catch {
        return false;
      }
    },
    read() {
      return readOptions(system()).filter((o): o is SlotOption => o.slot !== undefined);
    },
    apply(saved) {
      return { applied: applyOptions(system(), saved).applied };
    },
    set(category, slot, index) {
      const option = optionAt(category, slot);
      if (!option) return;
      const name = option.info?.name;
      system().ApplyChangeToOption(
        option,
        index,
        typeof name === 'string' && INSTANT_OPTIONS.has(name) ? true : undefined,
      );
    },
    count(category, slot) {
      const id = `${category}:${slot}`;
      if (counts.has(id)) return counts.get(id);
      const option = optionAt(category, slot);
      const fromInfo = option ? infoValueCount(safeInfo(option)) : undefined;
      if (fromInfo) {
        counts.set(id, fromInfo.count);
        return fromInfo.count;
      }
      const found = option
        ? discoverCount({
            read: () => {
              const value = option.currIndex;
              return typeof value === 'number' ? value : undefined;
            },
            apply: (index) => {
              // Instant: nothing animates while a count is being searched.
              system().ApplyChangeToOption(option, index, true);
            },
          })
        : undefined;
      if (found !== undefined) counts.set(id, found);
      return found;
    },
    inspect(category, slot) {
      try {
        const list = LISTS[category](system());
        const option = list[slot];
        if (!option) return `no option at this slot (the ${category} list has ${list.length})`;
        const info = safeInfo(option) as { name?: unknown } | undefined;
        const read = <T>(get: () => T): T | string => {
          try {
            return get();
          } catch {
            return '?';
          }
        };
        const values = infoValueCount(info);
        return (
          `game name ${read(() => info?.name)}, index ${read(() => option.currIndex)}, ` +
          `active ${read(() => option.isActive)}, censored ${read(() => option.isCensored)}, ` +
          `values ${values ? `${values.count} (${values.from})` : 'not listed by its info'}`
        );
      } catch (error) {
        return `could not be read (${String(error)})`;
      }
    },
  };
}

function safeInfo(option: { info?: unknown }): unknown {
  try {
    return option.info;
  } catch {
    return undefined;
  }
}
