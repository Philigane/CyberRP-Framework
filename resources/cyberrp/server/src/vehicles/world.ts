import type { OwnedVehicle, Pose } from '../../../shared/vehicles';
import type { CyberRPConfig } from '../config/config';
import type { PlayerRegistry } from '../core/player-registry';
import { readMpPosition } from '../mp-position';
import type { WorldEntities } from '../world/entities';
import type { VehicleService, VehResult } from './service';

export interface VehicleState { netId: number; plate: string; locked: boolean; access: boolean }
export interface VehicleMp {
  create(model: string, appearance: string, pose: Pose): number | undefined;
  destroy(id: number): void;
  exists(id: number): boolean;
  at(id: number): { position: unknown; yaw?: number; dimension?: number } | undefined;
}
interface Deps {
  vehicles: VehicleService; mp: VehicleMp; registry: WorldEntities; players: PlayerRegistry;
  dimension(id: number): number; config: CyberRPConfig['vehicles'];
  send(id: number, items: VehicleState[]): void; log(message: string, error?: unknown): void; now?: () => number;
}
const samePose = (a: Pose, b: Pose) => a.x === b.x && a.y === b.y && a.z === b.z && a.yaw === b.yaw && a.dimension === b.dimension;
export function createVehicleWorld(d: Deps) {
  const entities = new Map<string, number>();
  const plates = new Map<number, string>();
  const occupants = new Map<number, { netId: number; driver: boolean }>();
  const reporting = new Set<string>();
  const saving = new Map<string, Pose>();
  const sent = new Map<number, string>();
  const now = d.now ?? Date.now;
  let active = false;
  let lastSave = now();
  function poseOf(plate: string): Pose | undefined {
    const id = entities.get(plate); if (id === undefined) return undefined;
    try {
      if (!d.mp.exists(id)) return undefined;
      const entity = d.mp.at(id); const position = readMpPosition(entity?.position); const v = d.vehicles.get(plate);
      if (!entity || !position || !v) return undefined;
      return { ...position, yaw: entity.yaw ?? v.pose.yaw, dimension: entity.dimension ?? v.pose.dimension };
    } catch { return undefined; }
  }
  function feed(playerId: number, at: number, force = false) {
    const player = d.players.get(playerId); if (!player?.isValid()) return;
    const items: VehicleState[] = [];
    for (const [plate, netId] of entities) {
      const v = d.vehicles.get(plate); const p = poseOf(plate);
      if (v && p && p.dimension === d.dimension(playerId)) items.push({ netId, plate, locked: v.locked,
        access: d.vehicles.access(player.character.id, plate, 'drive', at) });
    }
    const serialized = JSON.stringify(items);
    if (!force && sent.get(playerId) === serialized) return;
    try { d.send(playerId, items); sent.set(playerId, serialized); }
    catch (error) { d.log('CyberRP: [vehicles] state delivery failed', error); }
  }
  function broadcast(at = now()) { if (active) for (const p of d.players.all()) feed(p.id, at); }
  function forget(plate: string) {
    const id = entities.get(plate); if (id === undefined) return;
    entities.delete(plate); plates.delete(id); d.registry.forget('vehicle', id);
    for (const [playerId, occupant] of occupants) if (occupant.netId === id) occupants.delete(playerId);
  }
  function despawn(plate: string) {
    const id = entities.get(plate); if (id === undefined) return;
    forget(plate);
    try { if (d.mp.exists(id)) d.mp.destroy(id); }
    catch (error) { d.log('CyberRP: [vehicles] despawn failed', error); }
    broadcast();
  }
  function spawn(plate: string, pose: Pose): VehResult {
    const v = d.vehicles.get(plate); if (!v) return { ok: false, reason: 'notFound' };
    if (entities.has(plate) || reporting.has(plate)) return { ok: false, reason: 'busy' };
    if (v.location !== 'world') return { ok: false, reason: 'invalid' };
    try {
      const id = d.mp.create(v.model, v.appearance, pose);
      if (id === undefined) { d.log(`CyberRP: [vehicles] the game refused to create ${plate} (${v.model})`); return { ok: false, reason: 'busy' }; }
      d.log(`CyberRP: [vehicles] spawned ${plate} (${v.model}) as ${id} at ${pose.x.toFixed(1)},${pose.y.toFixed(1)},${pose.z.toFixed(1)} dim ${pose.dimension}`);
      entities.set(plate, id); plates.set(id, plate);
      d.registry.add({ kind: 'vehicle', netId: id, ref: id, position: pose, dimension: pose.dimension,
        createdBy: null, label: `${plate} ${v.model}` }, async () => {
        const result = await d.vehicles.setLocation(plate, { location: 'impound', pose: poseOf(plate) ?? v.pose });
        if (!result.ok) throw new Error(`Impound refused: ${result.reason}`);
        despawn(plate);
      });
      broadcast(); return { ok: true };
    } catch (error) { d.log('CyberRP: [vehicles] spawn failed', error); return { ok: false, reason: 'busy' }; }
  }
  function savePosition(plate: string) {
    const v = d.vehicles.get(plate); const pose = poseOf(plate);
    if (!v || !pose || v.location !== 'world' || samePose(v.pose, pose) || reporting.has(plate)) return;
    const pending = saving.get(plate); if (pending && samePose(pending, pose)) return;
    saving.set(plate, pose);
    void d.vehicles.setLocation(plate, { location: 'world', pose }).catch(error => d.log('CyberRP: [vehicles] position save failed', error))
      .finally(() => { if (saving.get(plate) === pose) saving.delete(plate); });
  }
  function location(v: OwnedVehicle) {
    if (!active) return;
    if (!d.vehicles.get(v.plate) || (v.location !== 'world' && v.location !== 'destroyed')) despawn(v.plate);
    else if (v.location === 'world' && !entities.has(v.plate)) spawn(v.plate, v.pose);
    else if (v.location === 'world' && !saving.has(v.plate)) {
      // Moved by the admin or a resource (not a position save): bring the entity there.
      const at = poseOf(v.plate);
      if (at && (at.dimension !== v.pose.dimension || Math.hypot(at.x - v.pose.x, at.y - v.pose.y, at.z - v.pose.z) > 3)) { despawn(v.plate); spawn(v.plate, v.pose); }
    }
    broadcast();
  }
  d.vehicles.on('location', location);
  for (const event of ['lock', 'owner', 'chip', 'coOwner'] as const) d.vehicles.on(event, () => broadcast());
  const api = {
    start() { if (active) return; active = true; lastSave = now(); for (const v of d.vehicles.all()) if (v.location === 'world') spawn(v.plate, v.pose); },
    spawn, despawn, poseOf,
    /** Recreates the entity on its saved pose (the admin's « Amener ici », even a few metres away). */
    respawn(plate: string): VehResult {
      const v = d.vehicles.get(plate);
      if (!active || v?.location !== 'world') return { ok: false, reason: 'invalid' };
      despawn(plate); return spawn(plate, v.pose);
    },
    playerPose(playerId: number): Pose | undefined {
      const player = d.players.get(playerId); if (!player?.isValid()) return undefined;
      return { ...player.getPosition(), yaw: 0, dimension: d.dimension(playerId) };
    },
    entityOf: (plate: string) => entities.get(plate),
    plateOf: (id: number) => plates.get(id),
    occupied: (plate: string) => [...occupants.values()].some(o => o.netId === entities.get(plate)),
    nearest(pos: Pose, range: number, filter: (v: OwnedVehicle) => boolean = () => true): OwnedVehicle | undefined {
      return d.vehicles.all().flatMap(v => {
        const p = poseOf(v.plate); if (!p || p.dimension !== pos.dimension || !filter(v)) return [];
        const distance = Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z);
        return distance <= range ? [{ v, distance }] : [];
      }).sort((a, b) => a.distance - b.distance)[0]?.v;
    },
    tick(at: number) {
      if (!active) return;
      for (const [plate, id] of [...entities]) if (!d.mp.exists(id)) api.vehicleDespawn(id);
      if (at - lastSave >= d.config.positionSaveSeconds * 1000) {
        lastSave = at; for (const plate of entities.keys()) savePosition(plate);
      }
      broadcast(at);
    },
    enter(playerId: number, netId: number, seat: number) {
      const plate = plates.get(netId); const player = d.players.get(playerId); if (!plate || !player?.isValid()) return;
      occupants.set(playerId, { netId, driver: seat === 0 });
      if (seat === 0) d.vehicles.setDriver(plate, player.character.id, d.vehicles.driverChip(player.character.id, plate));
    },
    exit(playerId: number, netId: number) {
      const occupant = occupants.get(playerId); if (!occupant || occupant.netId !== netId) return;
      const plate = plates.get(netId); if (plate && occupant.driver) savePosition(plate);
      occupants.delete(playerId);
    },
    disconnected(playerId: number) {
      const occupant = occupants.get(playerId); const plate = occupant && plates.get(occupant.netId);
      if (plate) savePosition(plate);
      occupants.delete(playerId); sent.delete(playerId);
    },
    arrived(playerId: number) { if (active) feed(playerId, now(), true); },
    vehicleDespawn(netId: number) {
      const plate = plates.get(netId); if (!plate) return;
      forget(plate);
      const v = d.vehicles.get(plate);
      if (active && v?.location === 'world' && !reporting.has(plate)) spawn(plate, v.pose);
      broadcast();
    },
    async destroyedReport(playerId: number, netId: number): Promise<VehResult> {
      const plate = plates.get(netId); const player = d.players.get(playerId);
      const v = plate && d.vehicles.get(plate); const position = plate && poseOf(plate);
      if (!v || !position || !player?.isValid() || v.location !== 'world') return { ok: false, reason: 'notFound' };
      const p = player.getPosition();
      if (position.dimension !== d.dimension(playerId) || !p || Math.hypot(position.x - p.x, position.y - p.y, position.z - p.z) > 300) return { ok: false, reason: 'denied' };
      if (reporting.has(v.plate)) return { ok: false, reason: 'busy' };
      reporting.add(v.plate);
      try { return await d.vehicles.setLocation(v.plate, { location: 'destroyed', pose: position }); }
      finally {
        reporting.delete(v.plate);
        const current = d.vehicles.get(v.plate);
        if (active && !entities.has(v.plate) && current?.location === 'world') spawn(v.plate, current.pose);
        broadcast();
      }
    },
    stop() {
      if (!active) return;
      for (const plate of entities.keys()) savePosition(plate);
      active = false;
      for (const plate of [...entities.keys()]) despawn(plate);
      sent.clear(); occupants.clear();
    },
  };
  return api;
}
export type VehicleWorld = ReturnType<typeof createVehicleWorld>;
