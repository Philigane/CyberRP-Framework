import type { EyeGlowColor } from '../../shared/eye-glow';
import type { CyberRPConfig } from './config/config';
import type { EyeGlowState } from './rpc/eye-glow-schema';
type Glow = { color: EyeGlowColor; intensity: number };
type Override = { color: EyeGlowColor; intensity?: number };
export function createEyeGlow(d: {
  config(): CyberRPConfig['eyeGlow'];
  dimension(id: number): number | undefined;
  viewers(): number[];
  publish(viewer: number, state: EyeGlowState): void;
}) {
  const owners = new Map<number, Map<string, Override | undefined>>();
  const shown = new Map<number, { dimension: number; glow: Glow }>();
  function current(playerId: number): Glow | null {
    const entries = owners.get(playerId);
    if (!entries?.size) return null;
    const [owner, override] = [...entries].at(-1)!;
    const config = d.config();
    return { color: override?.color ?? config.colors[owner] ?? config.defaultColor,
      intensity: override?.intensity ?? config.intensity };
  }
  function publish(playerId: number, dimension: number, glow: Glow | null) {
    for (const viewer of d.viewers()) {
      if (d.dimension(viewer) === dimension) d.publish(viewer, {
        playerId, self: viewer === playerId, color: glow?.color ?? null,
        intensity: glow?.intensity ?? d.config().intensity,
      });
    }
  }
  function sync(playerId: number) {
    const previous = shown.get(playerId);
    const dimension = d.dimension(playerId);
    if (dimension === undefined) owners.delete(playerId);
    const glow = current(playerId);
    if (previous && (dimension !== previous.dimension || !glow)) {
      shown.delete(playerId); publish(playerId, previous.dimension, null);
    }
    if (glow && dimension !== undefined && (previous?.dimension !== dimension ||
      previous.glow.color !== glow.color || previous.glow.intensity !== glow.intensity)) {
      shown.set(playerId, { dimension, glow }); publish(playerId, dimension, glow);
    }
  }
  function stop(playerId: number) { owners.delete(playerId); sync(playerId); }
  return {
    current, stop,
    isOn: (playerId: number) => current(playerId) !== null,
    set(playerId: number, owner: string, on: boolean, override?: Override): boolean {
      if (d.dimension(playerId) === undefined) { stop(playerId); return false; }
      const entries = owners.get(playerId) ?? new Map<string, Override | undefined>();
      entries.delete(owner);
      if (on) entries.set(owner, override);
      if (entries.size) owners.set(playerId, entries); else owners.delete(playerId);
      sync(playerId); return true;
    },
    releaseOwner(owner: string) {
      for (const [playerId, entries] of owners) {
        if (!entries.delete(owner)) continue;
        if (!entries.size) owners.delete(playerId);
        sync(playerId);
      }
    },
    list(viewer: number): EyeGlowState[] {
      for (const playerId of [...owners.keys()]) sync(playerId);
      const dimension = d.dimension(viewer);
      if (dimension === undefined) return [];
      return [...shown].filter(([, entry]) => entry.dimension === dimension)
        .map(([playerId, entry]) => ({ playerId, self: playerId === viewer, ...entry.glow }));
    },
  };
}
