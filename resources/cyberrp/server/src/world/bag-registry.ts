import type { GroundPile } from '../inventory/schemas';
import type { WorldEntities, WorldEntity } from './entities';

/** Registers a ground pile as a 'bag' world entity; destroy removes the pile. */
export function createBagRegistrar(d: { entities: WorldEntities; removePile(pileId: number): void }) {
  return (pile: GroundPile, createdBy: WorldEntity['createdBy']): WorldEntity =>
    d.entities.add({
      kind: 'bag', ref: pile.id, position: { x: pile.x, y: pile.y, z: pile.z }, dimension: pile.dimension,
      label: pile.items.map(i => `${i.quantity} × ${i.item}`).join(', '), createdBy,
    }, () => d.removePile(pile.id));
}
