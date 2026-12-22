import type { RPPlayer, Vector3 } from '@cyberrp/sdk/types';
import type { WorldEntities, WorldEntity, WorldKind } from '../world/entities';
import type { Permission } from './permissions';

export type WorldEntityView = {
  id: number; kind: WorldKind; label: string; distance: number; createdBy: string | null; createdAt: number;
};

/** An admin can only remove what is within this many meters. */
const maxRemoveDistance = 200;

interface AdminWorldDeps {
  allowed(id: number, permission: Permission): RPPlayer | undefined;
  position(id: number): Vector3 | undefined;
  dimension(id: number): number | undefined;
  registry: WorldEntities;
  bagContents(pileId: number): string | undefined;
  log(message: string): void;
}

export function createAdminWorld(d: AdminWorldDeps) {
  const distance = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  /** The admin's caller, position and dimension, or undefined when not allowed or not in the world. */
  function origin(id: number) {
    const caller = d.allowed(id, 'world');
    const position = d.position(id);
    const dimension = d.dimension(id);
    return caller && position && dimension !== undefined ? { caller, position, dimension } : undefined;
  }

  async function removeEntity(caller: RPPlayer, entity: WorldEntity): Promise<boolean> {
    // read everything the log needs first: the registry forgets the entity once removed
    const { id, kind, label, position: p, dimension } = entity;
    const contents = kind === 'bag' && entity.ref !== undefined ? d.bagContents(entity.ref) : undefined;
    if (!await d.registry.remove(id)) return false;
    d.log(`CyberRP: admin ${caller.accountId} removed ${kind} #${id} (${label}) at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} dim ${dimension}`
      + (contents ? `; contents: ${contents}` : ''));
    return true;
  }

  return {
    /** null = not allowed */
    list(id: number, radius: number): WorldEntityView[] | null {
      const here = origin(id);
      if (!here) return null;
      return d.registry.near(here.position, radius, here.dimension).map((e) => ({
        id: e.id, kind: e.kind, label: e.label,
        distance: Math.round(distance(d.registry.positionOf(e), here.position) * 10) / 10,
        createdBy: e.createdBy?.name ?? null, createdAt: e.createdAt,
      }));
    },
    async remove(id: number, entityId: number): Promise<boolean> {
      const here = origin(id);
      const entity = d.registry.get(entityId);
      if (!here || !entity || entity.dimension !== here.dimension
        || distance(d.registry.positionOf(entity), here.position) > maxRemoveDistance) return false;
      return removeEntity(here.caller, entity);
    },
    /** number removed, null = not allowed */
    async removeNear(id: number, radius: number, kinds: WorldKind[]): Promise<number | null> {
      const here = origin(id);
      if (!here) return null;
      let removed = 0;
      for (const entity of d.registry.near(here.position, Math.min(radius, maxRemoveDistance), here.dimension, kinds)) {
        if (await removeEntity(here.caller, entity)) removed += 1;
      }
      return removed;
    },
  };
}

export type AdminWorld = ReturnType<typeof createAdminWorld>;
