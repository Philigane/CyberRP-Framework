// The Immersive Third Person settings an admin sets for the whole server.
// The server publishes them as the synced global meta `cyberrp:itpSettings`; the cyberrp-itp Lua shim
// lays them over each player's own ITP settings when ITP loads (itp-cet-shim.lua, parseServerSettings).

export const itpCameraRanges = {
  x: { min: -1.5, max: 1.5, step: 0.05 },
  y: { min: -6, max: -0.5, step: 0.05 },
  z: { min: 0, max: 3, step: 0.05 },
  fov: { min: 40, max: 110, step: 1 },
} as const;

export const itpBooleanKeys = [
  'scannerFpp', 'lootAssist', 'sceneTpp', 'interactionTpp', 'elevatorTpp', 'alertTpp',
  'cameraMotion', 'headLook', 'idleBreakAnim',
] as const;

export type ItpCameraKey = keyof typeof itpCameraRanges;
export type ItpBooleanKey = (typeof itpBooleanKeys)[number];
export type ItpSettings = Record<ItpCameraKey, number> & Record<ItpBooleanKey, boolean>;

/** ITP 2.0.1's own defaults. */
export const itpDefaults: ItpSettings = {
  x: 0.4, y: -1.5, z: 1.5, fov: 60,
  scannerFpp: false, lootAssist: true, sceneTpp: false, interactionTpp: false, elevatorTpp: false, alertTpp: false,
  cameraMotion: true, headLook: true, idleBreakAnim: true,
};

export const itpCameraKeys = Object.keys(itpCameraRanges) as ItpCameraKey[];

/** "v1;x=0.40;...;scannerFpp=1;..." — the format the Lua shim parses. */
export function encodeItpSettings(s: ItpSettings): string {
  const parts = ['v1'];
  for (const key of itpCameraKeys) parts.push(`${key}=${key === 'fov' ? Math.round(s[key]) : s[key].toFixed(2)}`);
  for (const key of itpBooleanKeys) parts.push(`${key}=${s[key] ? 1 : 0}`);
  return parts.join(';');
}
