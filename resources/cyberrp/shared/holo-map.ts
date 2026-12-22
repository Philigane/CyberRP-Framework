// Lot 10: the holo map settings an admin sets for the whole server. The server publishes them as the
// synced global meta below; the client reads them when it needs them.

export const HOLO_MAP_SETTINGS_META = 'cyberrp:holoMapSettings';

export interface HoloMapSettings {
  /** the game's HUD minimap */
  hiddenKinds?: HoloPinKind[];
  minimap: boolean;
  /** keep the vehicle camera while the holo map is open */
  keepVehicleCamera: boolean;
}

export const defaultHoloMapSettings: HoloMapSettings = { minimap: true, keepVehicleCamera: false };

/** Unknown or malformed input gives the defaults, field by field. */
export function parseHoloMapSettings(raw: unknown): HoloMapSettings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    ...(Array.isArray(source.hiddenKinds) ? { hiddenKinds: HOLO_KINDS.filter(k => (source.hiddenKinds as unknown[]).includes(k)) } : {}),
    minimap: typeof source.minimap === 'boolean' ? source.minimap : defaultHoloMapSettings.minimap,
    keepVehicleCamera: typeof source.keepVehicleCamera === 'boolean'
      ? source.keepVehicleCamera
      : defaultHoloMapSettings.keepVehicleCamera,
  };
}

/** V's position in game space; `yaw` in degrees, 0 = north (+y). */
export interface HoloPose { x: number; y: number; z: number; yaw: number }

export const HOLO_KINDS = ['player', 'atm', 'counter', 'shop', 'garage', 'medical', 'police', 'bar', 'custom', 'other', 'travel', 'home', 'contract', 'quest', 'poi', 'vehicle', 'service', 'danger', 'interaction', 'loot'] as const;
export type HoloPinKind = typeof HOLO_KINDS[number];

/** A native map pin the holo map draws, in game space. */
export interface HoloPin { count?: number; id: string; x: number; y: number; z: number; kind: HoloPinKind; label?: Record<string, string> }

/** The tracked destination: `mine` when the holo map set it, `pending` while the game registers it. */
export type HoloDestination = { x: number; y: number; z: number; mine: boolean; state: 'pending' | 'active' } | null;

// Points a server resource declares (ATMs, counters...); every client registers them as native map pins.
export const MAP_POINT_ICONS = ['atm', 'counter', 'shop', 'garage', 'medical', 'police', 'bar', 'generic'] as const;
export type MapPointIcon = typeof MAP_POINT_ICONS[number];
export interface MapPointDef { position: { x: number; y: number; z: number }; icon: MapPointIcon; label: Record<string, string> }
/** `key` is `${owner}/${id}`: ids are unique per resource. */
export interface MapPoint extends MapPointDef { key: string }
