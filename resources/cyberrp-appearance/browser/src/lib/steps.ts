/**
 * Steps of the character creation, in display order, with the position the
 * "Étape X/4" indicator shows. The origins step (order 20 of the core step
 * registry, `origin` today) keeps its place even before it is built; the
 * Description step of the core (order 90) comes after the outfit and is not
 * part of the count.
 *
 * Mirrors `CREATION_STEPS` of `resources/cyberrp/browser/src/lib/views.ts`:
 * the two resources cannot share a module, so the list is duplicated on
 * purpose and pinned by a unit test on each side.
 */
export const CREATION_STEPS: readonly { id: string; index: number }[] = [
  { id: 'identity', index: 1 },
  { id: 'origin', index: 2 },
  { id: 'appearance', index: 3 },
  { id: 'outfit', index: 4 },
];

/** Number of steps of the creation flow: identity, origins, appearance, outfit. */
export const CREATION_STEP_COUNT = 4;

export interface StepCounter {
  /** 1-based position of the step in the creation flow */
  index: number;
  total: number;
}

/**
 * Position of `stepId` in the creation flow, or null when the step is not one
 * of the counted ones.
 */
export function stepCounter(stepId: string): StepCounter | null {
  const step = CREATION_STEPS.find((s) => s.id === stepId);
  if (!step) return null;
  return { index: step.index, total: CREATION_STEP_COUNT };
}
