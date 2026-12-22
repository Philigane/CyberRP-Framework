export interface Part { slot: string; item: string }
export function partsToInstall(defaultParts: readonly Part[], wanted: readonly Part[]): { install: Part[] } {
  const defaults = new Map(defaultParts.map(part => [part.slot, part.item]));
  const desired = new Map(wanted.map(part => [part.slot, part.item]));
  return { install: [...desired].flatMap(([slot, item]) => defaults.get(slot) === item ? [] : [{ slot, item }]) };
}
export const isFixedPartFailure = (result: boolean): boolean => !result;
