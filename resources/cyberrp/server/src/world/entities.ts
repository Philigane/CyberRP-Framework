export type WorldKind = 'bag' | 'vehicle' | 'prop';

export interface WorldEntity {
  id: number;
  kind: WorldKind;
  netId?: number;
  position: { x: number; y: number; z: number };
  dimension: number;
  createdBy: { accountId: number; characterId: number; name: string } | null;
  createdAt: number;
  label: string;
  ref?: number;
}

type Position = WorldEntity['position'];

export function createWorldEntities(opts: { now?: () => number; locate?: (entity: WorldEntity) => Position | undefined } = {}) {
  const now = opts.now ?? Date.now;
  const entities = new Map<number, WorldEntity>();
  const destroyers = new Map<number, () => void | Promise<void>>();
  const removing = new Set<number>();
  let nextId = 1;

  const forgetId = (id: number): void => {
    entities.delete(id);
    destroyers.delete(id);
  };

  /** Vehicles move: ask for the live position, keep the stored one when it cannot be read. */
  const positionOf = (e: WorldEntity): Position => {
    if (e.kind !== 'vehicle' || !opts.locate) return e.position;
    try {
      return opts.locate(e) ?? e.position;
    } catch {
      return e.position;
    }
  };

  const matching = (kind: WorldKind, ref: number): WorldEntity[] =>
    [...entities.values()].filter(e => e.kind === kind && e.ref === ref);

  return {
    add(entry: Omit<WorldEntity, 'id' | 'createdAt'>, destroy: () => void | Promise<void>): WorldEntity {
      const entity: WorldEntity = { ...entry, position: { ...entry.position }, id: nextId++, createdAt: now() };
      entities.set(entity.id, entity);
      destroyers.set(entity.id, destroy);
      return entity;
    },
    /** Admin path: calls destroy, then forgets. false if unknown or destroy threw. */
    async remove(id: number): Promise<boolean> {
      const destroy = destroyers.get(id);
      if (!destroy || removing.has(id)) return false;
      removing.add(id);
      try {
        await destroy();
      } catch {
        return false;
      } finally {
        removing.delete(id);
      }
      forgetId(id);
      return true;
    },
    /** The owner already destroyed it (pile emptied, vehicle replaced): forget without destroy. */
    forget(kind: WorldKind, ref: number): void {
      for (const e of matching(kind, ref)) forgetId(e.id);
    },
    move(kind: WorldKind, ref: number, position: WorldEntity['position']): void {
      for (const e of matching(kind, ref)) e.position = { ...position };
    },
    positionOf,
    near(pos: WorldEntity['position'], r: number, dimension: number, kinds?: WorldKind[]): WorldEntity[] {
      const dist = (e: WorldEntity) => {
        const p = positionOf(e);
        return Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z);
      };
      return [...entities.values()]
        .filter(e => e.dimension === dimension && (!kinds || kinds.includes(e.kind)))
        .map(e => ({ e, d: dist(e) }))
        .filter(x => x.d <= r)
        .sort((a, b) => a.d - b.d)
        .map(x => x.e);
    },
    get(id: number): WorldEntity | undefined {
      return entities.get(id);
    },
    byRef(kind: WorldKind, ref: number): WorldEntity | undefined {
      return matching(kind, ref)[0];
    },
  };
}

export type WorldEntities = ReturnType<typeof createWorldEntities>;
