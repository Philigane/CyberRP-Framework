import {
  HOLO_KINDS,
  type HoloPin,
  type HoloPinKind,
} from '../../../../shared/holo-map';

export const FILTER_KEY = 'cyberrp:holo:hidden';
export function parseFilters(raw: string | null): HoloPinKind[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(data)
      ? HOLO_KINDS.filter((k) => data.includes(k))
      : [];
  } catch {
    return [];
  }
}
export function readFilters() {
  try {
    return parseFilters(localStorage.getItem(FILTER_KEY));
  } catch {
    return [];
  }
}

/** Keep the first real pin as the click target, never a synthetic centroid. */
export function groupPins(pins: readonly HoloPin[], cell: number): HoloPin[] {
  if (!cell) return [...pins];
  const result: HoloPin[] = [];
  const occupied = new Map<string, HoloPin>();
  for (const pin of pins) {
    if (pin.kind === 'player' || pin.kind === 'custom') {
      result.push(pin);
      continue;
    }
    const key = Math.floor(pin.x / cell) + ',' + Math.floor(pin.y / cell);
    const group = occupied.get(key);
    if (group) group.count = (group.count ?? 1) + 1;
    else {
      const first = { ...pin };
      occupied.set(key, first);
      result.push(first);
    }
  }
  return result;
}
