import type { Vector3 } from '@cyberrp/sdk/types';

export function isPlayablePosition(position: Vector3): boolean {
  const { x, y, z } = position;
  return [x, y, z].every(Number.isFinite) && (x !== 0 || y !== 0 || z !== 0);
}

/**
 * The server runtime gives a player's position as an `[x, y, z]` tuple, the
 * core works with `{ x, y, z }`. Anything else (player gone, bad values) is
 * `undefined`, so callers keep the last known position instead.
 */
export function readMpPosition(raw: unknown): Vector3 | undefined {
  if (!Array.isArray(raw) || raw.length < 3) return undefined;
  const [x, y, z] = raw as unknown[];
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!finite(x) || !finite(y) || !finite(z)) return undefined;
  const position = { x, y, z };
  return isPlayablePosition(position) ? position : undefined;
}
