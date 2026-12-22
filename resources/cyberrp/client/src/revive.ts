export function reviveMax(pool: number, known?: number) {
  if (Number.isFinite(pool) && pool > 0) return pool;
  return known && Number.isFinite(known) && known > 0 ? known : 100;
}

export const healthTarget = (maximum: number, fraction: number) => maximum * fraction;

export function healthConfirmed(actual: number, maximum: number, fraction: number, down: boolean) {
  if (down || !(maximum > 0) || !Number.isFinite(maximum) || !(actual > 0)) return false;
  const target = healthTarget(maximum, fraction);
  return Number.isFinite(actual) && actual >= target - 0.1 && (fraction === 1 || actual <= target + 1);
}
