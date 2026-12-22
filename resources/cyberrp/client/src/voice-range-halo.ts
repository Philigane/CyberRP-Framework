import type { MpClient } from '@cybermp/client-types';
import type { VoiceRangeDecal } from './voice-range-decal';
import type { VoiceRangeOutline } from './voice-range-outline';

export const HALO_MS = 3000;

type Vec3 = { x: number; y: number; z: number };

/**
 * F11: the red decal ring at the voice range (voice-range-decal.ts) plus red outlines
 * on the characters, vehicles and dropped items inside it, all for HALO_MS.
 */
export function createVoiceRangeHalo(
  mp: MpClient,
  log: (message: string, error?: unknown) => void,
  outline: VoiceRangeOutline,
  decal: VoiceRangeDecal,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  // Each part is an extra for the other: whatever one does, it never stops the other or the key.
  function safe(message: string, action: () => void) {
    try { action(); } catch (error) { log(message, error); }
  }

  function stop() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    safe('CyberRP: voice range outline clear failed', () => outline.clear());
    safe('CyberRP: voice range decal clear failed', () => decal.clear());
  }

  return {
    show(radius: number) {
      stop();
      let center: Vec3 | undefined;
      safe('CyberRP: voice range halo has no player position', () => {
        const position = mp.game.GetPlayer()?.GetWorldPosition();
        if (position) center = { x: position.x, y: position.y, z: position.z };
      });
      if (!center) return;
      const at = center;
      safe('CyberRP: voice range outline not started', () => {
        outline.start(at, radius);
        outline.reach(radius);
      });
      safe('CyberRP: voice range decal not shown', () => decal.show(at, radius));
      timer = setTimeout(stop, HALO_MS);
    },
    stop,
  };
}
