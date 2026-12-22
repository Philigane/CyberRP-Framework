// District outlines of the native 3D map, named with district-names.json.

const round1 = (v) => Math.round(v * 10) / 10;

/**
 * @param {{ id: string, points: [number, number][] }[]} triggers outlines in game x/y (extractor triggers.json)
 * @param {Record<string, { parent: string | null, fr: string, en: string }>} names
 * @returns {{ id: string, parent: string | null, name: { fr: string, en: string }, points: [number, number][] }[]}
 */
export function toDistricts(triggers, names) {
  return triggers.map(({ id, points }) => {
    const entry = names[id];
    if (!entry) throw new Error(`district "${id}" has no name in district-names.json`);
    if (entry.parent !== null && !names[entry.parent]) {
      throw new Error(`district "${id}" has parent "${entry.parent}", which is not in district-names.json`);
    }
    return {
      id,
      parent: entry.parent,
      name: { fr: entry.fr, en: entry.en },
      points: points.map(([x, y]) => [round1(x), round1(y)]),
    };
  });
}
