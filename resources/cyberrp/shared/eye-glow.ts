export const EYE_GLOW_COLORS = [
  'red', 'orange', 'gold', 'yellow', 'green', 'aqua',
  'cyan', 'blue', 'purple', 'pink', 'magenta', 'white',
] as const;
export type EyeGlowColor = (typeof EYE_GLOW_COLORS)[number];
export const EYE_GLOW_MAP_OWNER = 'cyberrp:map';
export const EYE_GLOW_ADMIN_OWNER = 'cyberrp:admin';
export const EYE_GLOW_LOCAL_Y = 0.00085;
export function eyeGlowEffect(color: EyeGlowColor): string {
  return `cyberrp\\fx\\eyes\\eye_glow_${color}.effect`;
}
