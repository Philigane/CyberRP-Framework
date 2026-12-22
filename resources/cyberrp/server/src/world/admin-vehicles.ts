import type { WorldEntities } from './entities';

/** Registers a confirmed admin network vehicle; the registry's destroy frees the admin slot too. */
export function trackAdminVehicle(
  d: { registry: WorldEntities; owned: Map<number, Set<number>>; destroy(id: number): void },
  actor: { id: number; accountId: number; characterId: number; name: string },
  vehicle: { id: number; label: string; position: { x: number; y: number; z: number }; dimension: number },
): void {
  d.registry.add({
    kind: 'vehicle', ref: vehicle.id, netId: vehicle.id, label: vehicle.label,
    position: vehicle.position, dimension: vehicle.dimension,
    createdBy: { accountId: actor.accountId, characterId: actor.characterId, name: actor.name },
  }, () => {
    d.owned.get(actor.id)?.delete(vehicle.id);
    d.destroy(vehicle.id);
  });
}

/** The vehicle was destroyed by its owner path (replace, limit, clear): drop it from the registry. */
export function forgetAdminVehicle(registry: WorldEntities, vehicleId: number): void {
  registry.forget('vehicle', vehicleId);
}
