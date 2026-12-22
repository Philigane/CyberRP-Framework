/** A pickup the game announced from a known ground bag, waiting for its item add. */
export interface GroundTake { item: string; pileId: number; until: number }
export type TakeKind = { kind: 'groundTake'; pileId: number } | { kind: 'pickup' };
/** How long a bag note waits for the matching add. */
export const GROUND_TAKE_WINDOW_MS = 2000;

/** Decides how a pickup add is reported; consumes the matching note and drops expired ones. */
export function takeKind(item: string, now: number, groundTakes: GroundTake[]): TakeKind {
  for (let i = groundTakes.length - 1; i >= 0; i--) if (groundTakes[i]!.until <= now) groundTakes.splice(i, 1);
  const found = groundTakes.findIndex(note => note.item === item);
  if (found < 0) return { kind: 'pickup' };
  const [note] = groundTakes.splice(found, 1);
  return { kind: 'groundTake', pileId: note!.pileId };
}
