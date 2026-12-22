import { expect, it, vi } from 'vitest';
import type { GroundPile } from '../../src/inventory/schemas';
import { createWorldEntities } from '../../src/world/entities';
import { createBagRegistrar } from '../../src/world/bag-registry';

const pile: GroundPile = { id: 5, x: 1, y: 2, z: 3, dimension: 2,
  items: [{ item: 'cash', quantity: 3, quality: null, parts: [], metadata: null }] };

it('a startup pile is registered with no creator and its destroy removes the pile', async () => {
  const entities = createWorldEntities();
  const removePile = vi.fn();
  createBagRegistrar({ entities, removePile })(pile, null);
  const entity = entities.byRef('bag', 5)!;
  expect(entity).toMatchObject({ kind: 'bag', createdBy: null, dimension: 2, position: { x: 1, y: 2, z: 3 }, label: '3 × cash' });
  expect(await entities.remove(entity.id)).toBe(true);
  expect(removePile).toHaveBeenCalledWith(5);
});
