import type { Place } from './detect';

const STABLE_MS = 300;
const SAME_PLACE_METERS = 0.2;
const SAME_YAW_DEGREES = 15;

export function createPlacePrompt(d: {
  show(text: { fr: string; en: string }): void;
  hide(): void;
  now(): number;
}) {
  let anchor: Place | null = null;
  let latest: Place | null = null;
  let since = 0;
  let visible = false;
  function hide() { if (visible) d.hide(); visible = false; }
  return {
    update(place: Place | null) {
      latest = place ? { ...place } : null;
      if (!place) { anchor = null; hide(); return; }
      const yawDelta = anchor ? Math.abs(((place.yaw - anchor.yaw) % 360 + 540) % 360 - 180) : Infinity;
      if (!anchor || anchor.kind !== place.kind || yawDelta > SAME_YAW_DEGREES ||
        Math.hypot(anchor.x - place.x, anchor.y - place.y, anchor.z - place.z) >= SAME_PLACE_METERS) {
        hide(); anchor = { ...place }; since = d.now();
      }
      if (!visible && d.now() - since >= STABLE_MS) {
        visible = true;
        d.show(place.kind === 'bench' || place.kind === 'couch'
          ? { fr: "S'asseoir", en: 'Sit down' } : { fr: "S'appuyer", en: 'Lean' });
      }
    },
    current(): Place | null { return visible && latest ? { ...latest } : null; },
  };
}
