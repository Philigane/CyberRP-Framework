/** Past this many values an option is not counted (the game has none that large). */
export const COUNT_CAP = 512;

export interface CountProbe {
  /** The value the game currently holds for the option. */
  read(): number | undefined;
  /** Asks the game to set the value (it may refuse, clamp or wrap). */
  apply(index: number): void;
  cap?: number;
}

/**
 * The dump has no number of values per option, so it is found by trying:
 * value `i` exists when setting it reads back as `i`. Whatever the game does
 * past the end (refuse, clamp, wrap), the read-back then differs. The search
 * gallops (+1, +2, +4...) then bisects, and puts the original value back.
 * `undefined` when the option has more than `cap` values or cannot be read.
 */
export function discoverCount(probe: CountProbe): number | undefined {
  const cap = probe.cap ?? COUNT_CAP;
  const original = probe.read();
  if (original === undefined) return undefined;
  const exists = (index: number): boolean => {
    try {
      probe.apply(index);
      return probe.read() === index;
    } catch {
      return false;
    }
  };

  let result: number | undefined;
  let low = original; // a value known to exist
  let high: number | undefined;
  for (let step = 1; ; step *= 2) {
    const candidate = low + step;
    if (candidate > cap) break;
    if (exists(candidate)) low = candidate;
    else {
      high = candidate;
      break;
    }
  }
  if (high !== undefined) {
    let upper: number = high;
    while (upper - low > 1) {
      const middle: number = low + Math.floor((upper - low) / 2);
      if (exists(middle)) low = middle;
      else upper = middle;
    }
    result = upper;
  }
  try {
    probe.apply(original);
  } catch {
    // The caller re-reads the options afterwards.
  }
  return result;
}

/** The lists of values an option info can hold, by info class. */
const VALUE_LISTS = [
  'definitions', // gameuiAppearanceInfo (hairstyles, skin tones, tattoos...)
  'morphNames', // gameuiMorphInfo (nose, eyes, mouth shapes...)
  'options', // gameuiSwitcherInfo (switches like the beard or the genitals)
] as const;

/**
 * Number of values of an option, read from the list its info holds
 * (`definitions`, `morphNames` or `options`, by info class). In game the
 * read-back probe of `discoverCount` found no count for most options (they
 * were all left out of the editor), so this comes first.
 */
export function infoValueCount(
  info: unknown,
): { count: number; from: (typeof VALUE_LISTS)[number] } | undefined {
  if (!info || typeof info !== 'object') return undefined;
  for (const from of VALUE_LISTS) {
    let length: unknown;
    try {
      length = (info as Record<string, { length?: unknown } | undefined>)[from]?.length;
    } catch {
      continue;
    }
    if (typeof length === 'number' && Number.isSafeInteger(length) && length > 0) {
      return { count: length, from };
    }
  }
  return undefined;
}
