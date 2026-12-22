import type * as THREE from 'three';

/** The visible ground surfaces a click can land on; buildings are left out on purpose. */
export const GROUND_LAYERS = ['terrain', 'roads', 'metro', 'cliffs', 'water'] as const;

/** The hit closest to the camera over all `surfaces` (the surface the user sees and clicked), if any. */
export function pickGround(raycaster: THREE.Raycaster, surfaces: readonly THREE.Object3D[]): THREE.Vector3 | undefined {
  let best: THREE.Intersection | undefined;
  for (const surface of surfaces) {
    const hit = raycaster.intersectObject(surface, true)[0];
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }
  return best?.point;
}
