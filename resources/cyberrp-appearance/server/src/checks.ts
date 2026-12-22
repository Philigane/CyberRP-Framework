import type { AppearanceConfig, SavedOption, Sex } from './config';
import { validateAppearance, type Verdict } from './rules';

/**
 * `validateAppearance` plus the one thing it does not look at: the same option
 * sent twice. Used by the submit handler and again when the data is written.
 */
export function checkAppearance(
  config: AppearanceConfig,
  sex: Sex,
  originId: string,
  options: SavedOption[],
): Verdict {
  const seen = new Set<string>();
  for (const o of options) {
    const id = `${o.category}:${o.slot}`;
    if (seen.has(id)) return { ok: false, key: 'appearance.error_duplicate_option' };
    seen.add(id);
  }
  return validateAppearance(config, sex, originId, options);
}
