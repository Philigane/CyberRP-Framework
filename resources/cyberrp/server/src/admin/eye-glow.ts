import { EYE_GLOW_ADMIN_OWNER, EYE_GLOW_COLORS, type EyeGlowColor } from '../../../shared/eye-glow';
import type { createEyeGlow } from '../eye-glow';
import { hasPermission } from './permissions';
import type { AdminGroup } from './groups';
export interface AdminPlayer { group: AdminGroup }
const usage = `Usage : rpeyeglow <${EYE_GLOW_COLORS.join('|')}|off> [intensité 0..1]`;
export function createEyeGlowCommand(d: {
  player(id: number): AdminPlayer | undefined;
  eyeGlow: ReturnType<typeof createEyeGlow>;
}) {
  return { command(id: number, args: string[]): string {
    const player = d.player(id);
    if (!player || !hasPermission(player.group, 'eyeGlow')) return 'CyberRP: permission refusée.';
    const color = args[0];
    if (color === 'off' && args.length === 1) {
      d.eyeGlow.set(id, EYE_GLOW_ADMIN_OWNER, false); return 'CyberRP: lueur désactivée.';
    }
    const intensity = args[1] === undefined ? undefined : Number(args[1]);
    if (!EYE_GLOW_COLORS.includes(color as EyeGlowColor) || args.length > 2 ||
      (intensity !== undefined && (!args[1]?.trim() || !Number.isFinite(intensity) || intensity < 0 || intensity > 1))) return usage;
    return d.eyeGlow.set(id, EYE_GLOW_ADMIN_OWNER, true, {
      color: color as EyeGlowColor, ...(intensity === undefined ? {} : { intensity }),
    }) ? `CyberRP: lueur ${color}.` : 'CyberRP: personnage indisponible.';
  } };
}
