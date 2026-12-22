import { localizedText } from '../i18n/localized-schema';
import { z } from 'zod';
import type { CyberRPServerApi, MapPointDef as SdkMapPointDef } from '@cyberrp/sdk/types';
import { MAP_POINT_ICONS, type MapPoint, type MapPointDef } from '../../../shared/holo-map';


/** zod numbers refuse NaN and infinities. */
export const mapPointDefSchema = z.object({
  position: z.object({ x: z.number(), y: z.number(), z: z.number() }),
  icon: z.enum(MAP_POINT_ICONS),
  label: localizedText(64),
});
export const mapPointSchema = mapPointDefSchema.extend({ key: z.string().min(1).max(256) });
/** Most points the core holds; a client accepts no more in one `mapPoints.set`. */
export const MAX_MAP_POINTS = 1024;
const idSchema = z.string().min(1).max(64);

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/** Compile-time check: the SDK's point definition is the shared one. */
export const sdkPointMatchesShared: Same<SdkMapPointDef, MapPointDef> = true;

/**
 * The points server resources declare, keyed `${owner}/${id}`. `onChange`
 * gets the full list after every change, for the clients.
 */
export function createMapPoints(onChange: (all: MapPoint[]) => void) {
  const points = new Map<string, MapPoint>();
  const all = (): MapPoint[] => [...points.values()];

  return {
    forOwner(owner: string): CyberRPServerApi['map'] {
      return {
        setPoint(id, def) {
          const key = `${owner}/${idSchema.parse(id)}`;
          const point: MapPoint = { key, ...mapPointDefSchema.parse(def) };
          const previous = points.get(key);
          if (!previous && points.size >= MAX_MAP_POINTS) {
            throw new Error(`CyberRP: at most ${MAX_MAP_POINTS} map points`);
          }
          if (previous && JSON.stringify(previous) === JSON.stringify(point)) return;
          points.set(key, point);
          onChange(all());
        },
        removePoint(id) {
          if (points.delete(`${owner}/${idSchema.parse(id)}`)) onChange(all());
        },
      };
    },
    releaseOwner(owner: string): void {
      let removed = false;
      for (const key of points.keys()) {
        if (key.startsWith(`${owner}/`)) removed = points.delete(key) || removed;
      }
      if (removed) onChange(all());
    },
    all,
  };
}

export type MapPoints = ReturnType<typeof createMapPoints>;
