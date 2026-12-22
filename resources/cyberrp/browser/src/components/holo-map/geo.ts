import type { District } from './data';

/** Game axes (x, y, z) to three axes (x, z, -y). */
export function toThree(p: { x: number; y: number; z: number }): [number, number, number] {
  return [p.x, p.z, -p.y];
}

/** Game quaternion (i, j, k, r) to three quaternion (i, k, -j, r). */
export function quatToThree(q: [number, number, number, number]): [number, number, number, number] {
  return [q[0], q[2], -q[1], q[3]];
}

/** Even-odd ray casting test. */
export function pointInPolygon(x: number, y: number, points: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** District and sub-district containing a game position (x, y). */
export function districtAt(x: number, y: number, districts: District[]): { district?: District; sub?: District } {
  const sub = districts.find((d) => d.parent !== null && pointInPolygon(x, y, d.points));
  if (sub) return { sub, district: districts.find((d) => d.id === sub.parent) };
  return { district: districts.find((d) => d.parent === null && pointInPolygon(x, y, d.points)) };
}

/** A pin's icon on screen: centre and radius in pixels. */
export interface PinHit<T> { item: T; x: number; y: number; radius: number }

/** The item whose icon contains the cursor; the nearest centre wins, null when the cursor is on none. */
export function nearestPin<T>(candidates: readonly PinHit<T>[], x: number, y: number): T | null {
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const c of candidates) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d <= c.radius && d < bestDistance) {
      best = c.item;
      bestDistance = d;
    }
  }
  return best;
}

/** Metres below 1000, else kilometres with one decimal. */
export function formatDistance(metres: number): string {
  if (Math.round(metres) < 1000) return `${Math.round(metres)} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

/** Pixels from (x, y) to the middle of a pin sprite `heightPx` tall whose tip is at (tipX, tipY): the head is drawn above the tip. */
export function distanceToPinMiddle(tipX: number, tipY: number, heightPx: number, x: number, y: number): number {
  return Math.hypot(tipX - x, tipY - heightPx / 2 - y);
}
