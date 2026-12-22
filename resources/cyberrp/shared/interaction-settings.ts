export const INTERACTION_SETTINGS_META = 'cyberrp:interactionSettings';
export const DEFAULT_REACH = 1.35;

// Pick only public fields. The server config also accepts extension keys.
export function interactionSettings(value?: unknown) {
  const data = (value ?? {}) as Record<string, unknown>;
  return {
    places: data.places !== false,
    cigarette: data.cigarette !== false,
    consumables: data.consumables !== false,
    reach: typeof data.reach === 'number' && Number.isFinite(data.reach) && data.reach > 0 ? data.reach : DEFAULT_REACH,
  };
}
