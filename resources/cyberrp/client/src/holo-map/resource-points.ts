import { gamedataMappinVariant as V } from '@cybermp/client-types/enums';
import type { HoloPinKind, MapPoint, MapPointDef, MapPointIcon } from '../../../shared/holo-map';
import type { MappinId, MappinPort } from './gps';

// Native approximations. The holo map preserves the original resource kind by id.
const VARIANT_BY_ICON: Record<MapPointIcon, V> = {
  atm: V.ServicePointDropPointVariant,
  counter: V.FixerVariant,
  shop: V.ServicePointClothesVariant,
  garage: V.VehicleVariant,
  medical: V.ServicePointMedsVariant,
  police: V.Zzz06_NCPDGigVariant,
  bar: V.ServicePointBarVariant,
  generic: V.DefaultQuestVariant,
};

export function variantOf(icon: MapPointIcon): V {
  return VARIANT_BY_ICON[icon];
}

export interface ResourcePointPort extends Pick<MappinPort, 'unregister'> {
  registerPoint(def: MapPointDef): MappinId;
}

/**
 * Keeps the native pins of the resource points in step with the server's list.
 * The native pin has no caption the game shows: the holo map draws the label itself, found by native id (labelOf).
 */
export function createResourcePoints(port: ResourcePointPort, log?: (m: string, e?: unknown) => void) {
  const registered = new Map<string, { id: MappinId; def: string }>();
  const kinds = new Map<MappinId, HoloPinKind>();
  const labels = new Map<MappinId, MapPointDef['label']>();

  const drop = (key: string) => {
    const entry = registered.get(key);
    registered.delete(key);
    if (!entry) return;
    kinds.delete(entry.id);
    labels.delete(entry.id);
    try { port.unregister(entry.id); } catch (e) { log?.('CyberRP: [holo-map] unregister of point ' + key + ' failed', e); }
  };

  return {
    set(all: MapPoint[]): void {
      const wanted = new Map(all.map(p => [p.key, p]));
      for (const [key, entry] of [...registered]) {
        const next = wanted.get(key);
        if (!next || JSON.stringify(definition(next)) !== entry.def) drop(key);
      }
      for (const [key, point] of wanted) {
        if (registered.has(key)) continue;
        const def = definition(point);
        try {
          const id = port.registerPoint(def);
          registered.set(key, { id, def: JSON.stringify(def) });
          kinds.set(id, def.icon === 'generic' ? 'other' : def.icon);
          labels.set(id, def.label);
        } catch (e) {
          log?.('CyberRP: [holo-map] register of point ' + key + ' failed', e);
        }
      }
    },
    /** The label of the point registered as this native pin id, undefined for any other pin. */
    kindOf: (id: number) => kinds.get(id),
    labelOf: (id: number): MapPointDef['label'] | undefined => labels.get(id),
    clear(): void {
      for (const key of [...registered.keys()]) drop(key);
    },
  };
}

const definition = (p: MapPoint): MapPointDef => ({
  position: { x: p.position.x, y: p.position.y, z: p.position.z },
  icon: p.icon,
  // every language the server sent (lot 11h), copied so the stored definition is not shared
  label: { ...p.label },
});

/** The native side: service points are not drawn through walls, unlike the GPS destination. */
export function nativePointPort(port: Pick<MappinPort, 'unregister'> & {
  registerAs(at: MapPointDef['position'], variant: V, visibleThroughWalls: boolean): MappinId;
}): ResourcePointPort {
  return {
    registerPoint: def => port.registerAs(def.position, variantOf(def.icon), false),
    unregister: id => port.unregister(id),
  };
}
