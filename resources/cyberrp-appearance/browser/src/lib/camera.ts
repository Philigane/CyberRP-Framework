/**
 * The camera bar of the wardrobe. The head and face slots are seen closer than
 * the rest of the body: the camera moves to the head when one of them is open.
 *
 * Mirrors `cameraFocusForArea` of the client script
 * (`client/src/game/wardrobe-camera.ts`): the two cannot share a module.
 */

/** Slots seen with the head framing. */
export const HEAD_AREAS = ['head', 'face'] as const;

/** True when the slot is seen with the head framing. */
export function isHeadArea(area: string | undefined): boolean {
  return area !== undefined && (HEAD_AREAS as readonly string[]).includes(area);
}
