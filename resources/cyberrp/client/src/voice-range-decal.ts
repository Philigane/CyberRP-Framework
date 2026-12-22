import type { MpClient } from '@cybermp/client-types';

/** Radii baked in resources/cyberrp/voicerange/cyberrp_voicerange.archive (one effect each). */
export const DECAL_BUCKETS = [3, 5, 10, 15, 20, 25, 30, 40] as const;
/** The effect fades out by itself at 3 s; we kill it then in any case. */
export const DECAL_MS = 3000;

type Center = { x: number; y: number; z: number };
type Effect = { Kill(): void };
export type VoiceRangeDecal = { show(center: Center, radius: number): void; clear(): void };

/** Nearest baked radius; a tie goes to the larger one. */
export function nearestDecalBucket(meters: number): number {
  let best: number = DECAL_BUCKETS[0];
  for (const bucket of DECAL_BUCKETS) {
    if (Math.abs(bucket - meters) <= Math.abs(best - meters)) best = bucket;
  }
  return best;
}

export function voiceRangeDecalEffect(bucket: number): string {
  return `cyberrp\\fx\\voice\\voice_range_${bucket}.effect`;
}

/**
 * Red ring decal projected top-down around the player (F11). It paints the ground,
 * slopes and the tops of props and vehicles, and is hidden behind what hides them.
 */
export function createVoiceRangeDecal(
  mp: MpClient,
  log: (message: string, error?: unknown) => void,
): VoiceRangeDecal {
  let effect: Effect | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    const current = effect;
    effect = undefined;
    if (!current) return;
    try { current.Kill(); } catch (error) { log('CyberRP: voice range decal kill failed', error); }
  }

  function show(center: Center, radius: number) {
    clear();
    try {
      const g = mp.game;
      const transform = new g.WorldTransform();
      g.WorldTransform.SetIdentity(transform);
      g.WorldTransform.SetPosition(transform, Object.assign(new g.Vector4(), { ...center, w: 1 }));
      const resource = Object.assign(new g.gameFxResource(), {
        effect: voiceRangeDecalEffect(nearestDecalBucket(radius)) as any,
      });
      const spawned = g.ScriptGameInstance.GetFxSystem().SpawnEffect(resource, transform) as unknown as Effect | null;
      if (!spawned) throw new Error('SpawnEffect returned no instance');
      effect = spawned;
      timer = setTimeout(clear, DECAL_MS);
    } catch (error) {
      log('CyberRP: voice range decal failed', error);
    }
  }

  return { show, clear };
}
