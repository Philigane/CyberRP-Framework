// Turns the raw points of interest of the extractor into resources/cyberrp/shared/world-map-points.json.

const PREFIX = 'points_of_interest/';
/** a FastTravelVariant point this close (m) to a terminal of fast-travel-points.json is the same place */
export const TERMINAL_RADIUS = 10;

const round2 = (v) => Math.round(v * 100) / 100;

/**
 * @param {{ path: string, variant: string, phase: string | null, x: number, y: number, z: number }[]} raw
 * @param {{ id: string, position: { x: number, y: number, z: number } }[]} terminals
 * @returns {{ id: string, variant: string, position: { x: number, y: number, z: number } }[]}
 */
export function toWorldPoints(raw, terminals) {
  const byId = new Map();
  for (const r of raw) {
    if (!r.path.startsWith(PREFIX)) throw new Error(`${r.path}: not under ${PREFIX}`);
    const id = r.path.slice(PREFIX.length);
    if (!r.variant) throw new Error(`${id}: no variant`);
    if (![r.x, r.y, r.z].every(Number.isFinite)) throw new Error(`${id}: no finite position`);
    if (r.variant === 'FastTravelVariant' && terminals.some(({ position: t }) =>
      (t.x - r.x) ** 2 + (t.y - r.y) ** 2 + (t.z - r.z) ** 2 < TERMINAL_RADIUS ** 2)) continue;
    if (!byId.has(id)) byId.set(id, { id, variant: r.variant, position: { x: round2(r.x), y: round2(r.y), z: round2(r.z) } });
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return [...byId.values()].sort((a, b) => cmp(a.variant, b.variant) || cmp(a.id, b.id));
}
