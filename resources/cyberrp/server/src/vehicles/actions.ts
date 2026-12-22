import type { CyberRPConfig } from '../config/config';
import type { PlayerRegistry } from '../core/player-registry';
import type { VehicleService } from './service';
import type { VehicleWorld } from './world';

export type LockReply = { ok: true; plate: string; locked: boolean } | { ok: false; reason: 'notFound' | 'busy' };

interface Deps {
  vehicles: Pick<VehicleService, 'get' | 'access' | 'driverChip' | 'setLocked' | 'issueChip'>;
  world: Pick<VehicleWorld, 'nearest' | 'playerPose'>;
  players: Pick<PlayerRegistry, 'get'>;
  config: Pick<CyberRPConfig['vehicles'], 'lockRange' | 'trunkRange' | 'orgAutoChip'>;
  now(): number;
  log(message: string, error?: unknown): void;
}

/** The lock and trunk keys: the server picks the nearest owned vehicle the player may act on. */
export function createVehicleActions(d: Deps) {
  const busy = new Set<number>();
  return {
    async toggleLock(playerId: number): Promise<LockReply> {
      const player = d.players.get(playerId); const pose = d.world.playerPose(playerId);
      if (!player?.isValid() || !pose) return { ok: false, reason: 'notFound' };
      if (busy.has(playerId)) return { ok: false, reason: 'busy' };
      const characterId = player.character.id; const at = d.now();
      const v = d.world.nearest(pose, d.config.lockRange,
        candidate => candidate.location === 'world' && d.vehicles.access(characterId, candidate.plate, 'lock', at));
      if (!v) return { ok: false, reason: 'notFound' };
      busy.add(playerId);
      try {
        const locked = !v.locked;
        const result = await d.vehicles.setLocked(v.plate, locked);
        if (!result.ok) return { ok: false, reason: 'busy' };
        if (!locked && d.config.orgAutoChip && v.owner.kind === 'organization' && d.vehicles.driverChip(characterId, v.plate) === null) {
          const issued = await d.vehicles.issueChip(v.plate, characterId, 'org');
          if (!issued.ok && issued.reason !== 'duplicate') d.log(`CyberRP: [vehicles] org chip for ${v.plate} refused: ${issued.reason}`);
        }
        return { ok: true, plate: v.plate, locked };
      } finally { busy.delete(playerId); }
    },
    /** The plate of the nearest owned vehicle within trunk reach; access is checked when the trunk opens. */
    trunkAt(playerId: number): string | null {
      const pose = d.world.playerPose(playerId);
      if (!pose) return null;
      return d.world.nearest(pose, d.config.trunkRange, v => v.location === 'world')?.plate ?? null;
    },
  };
}
export type VehicleActions = ReturnType<typeof createVehicleActions>;
