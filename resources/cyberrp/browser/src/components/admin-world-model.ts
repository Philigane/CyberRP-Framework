export type WorldKind = 'bag' | 'vehicle' | 'prop';
export const worldKinds: readonly WorldKind[] = ['bag', 'vehicle', 'prop'];
export type WorldEntityRow = {
  id: number; kind: WorldKind; label: string; distance: number; createdBy: string | null; createdAt: number;
};
export type KindFilter = Record<WorldKind, boolean>;

export const defaultRadius = 50;

export const countToRemove = (rows: readonly WorldEntityRow[], kinds: KindFilter): number =>
  rows.filter((row) => kinds[row.kind]).length;

export const checkedKinds = (kinds: KindFilter): WorldKind[] => worldKinds.filter((kind) => kinds[kind]);

export const formatDistance = (distance: number): string => `${Math.round(distance)} m`;

export function clampRadius(input: string): number {
  const value = Number(input);
  if (!input.trim() || !Number.isFinite(value)) return defaultRadius;
  return Math.min(200, Math.max(1, Math.round(value)));
}

export function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Remove-all is only offered for exactly what the loaded list announced. */
export const canRemoveAll = (
  rows: readonly WorldEntityRow[], kinds: KindFilter, typedRadius: string, loadedRadius: number | undefined,
): boolean =>
  loadedRadius !== undefined && clampRadius(typedRadius) === loadedRadius &&
  checkedKinds(kinds).length > 0 && countToRemove(rows, kinds) > 0;
