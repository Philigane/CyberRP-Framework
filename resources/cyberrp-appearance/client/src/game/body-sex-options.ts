/**
 * Workstream D — the options of the body, when the sex changes.
 *
 * The option table (`cyberrp-appearance.config.json`) knows two kinds of
 * options:
 *
 * - the **shared** ones (no `sex`): they exist for both sexes, the value the
 *   player chose stays valid;
 * - the **sex specific** ones (`sex: "male"`, e.g. the genitals): they only
 *   exist for one sex, so when the body changes sex they cannot be kept.
 *
 * A sex specific option that does not exist for the new sex is reset: to the
 * default of the new sex when the table has one, otherwise it is dropped (the
 * game does not have that slot any more).
 *
 * The logic is pure: it says what to reset, the caller does it.
 */

import type { BodySex } from './body-sex';

export interface SexScopedOption {
  category: string;
  slot: number;
  name: string;
  /** the editor group of the option, when the table has one */
  group?: string;
  /** the label of the option, when the table has one */
  label?: Record<string, string>;
  /** the sex the option belongs to; absent = shared by both sexes */
  sex?: BodySex;
}

export interface OptionValue {
  category: string;
  slot: number;
  name: string;
  index: number;
}

export interface OptionReset {
  option: OptionValue;
  /** the value to set; null = the option does not exist for the new sex */
  to: number | null;
}

export interface OptionResetPlan {
  /** the options that stay as they are */
  kept: OptionValue[];
  /** the options to reset */
  reset: OptionReset[];
}

const keyOf = (o: { category: string; slot: number }): string => `${o.category}:${o.slot}`;

/**
 * What to do with the chosen options when the body changes sex.
 *
 * @param saved the options the player chose
 * @param options the option table (with the sex of each option)
 * @param defaults the defaults of the **new** sex
 * @param sex the new sex of the body
 */
export function planOptionReset(
  saved: OptionValue[],
  options: SexScopedOption[],
  defaults: { category: string; slot: number; index: number }[],
  sex: BodySex,
): OptionResetPlan {
  const table = new Map(options.map((o) => [keyOf(o), o]));
  const defaultByKey = new Map(defaults.map((d) => [keyOf(d), d.index]));
  const kept: OptionValue[] = [];
  const reset: OptionReset[] = [];
  for (const option of saved) {
    const key = keyOf(option);
    const def = table.get(key);
    if (def === undefined) {
      // not in the table any more: the game does not know it
      reset.push({ option, to: null });
      continue;
    }
    if (def.sex === undefined || def.sex === sex) {
      // shared option, or an option of the new sex: the value stays
      kept.push(option);
      continue;
    }
    // the option belongs to the other sex: it does not exist any more
    const to = defaultByKey.get(key);
    reset.push({ option, to: to === undefined ? null : to });
  }
  return { kept, reset };
}

/**
 * The options of the table that exist for a sex: the shared ones and the ones
 * of that sex.
 */
export function optionsForSex(options: SexScopedOption[], sex: BodySex): SexScopedOption[] {
  return options.filter((o) => o.sex === undefined || o.sex === sex);
}
