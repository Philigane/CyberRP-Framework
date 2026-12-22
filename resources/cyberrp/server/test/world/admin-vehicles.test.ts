import { expect, it, vi } from 'vitest';
import { createWorldEntities } from '../../src/world/entities';
import { forgetAdminVehicle, trackAdminVehicle } from '../../src/world/admin-vehicles';

const actor = { id: 4, accountId: 7, characterId: 9, name: 'Johnny' };
const vehicle = { id: 31, label: 'Quadra Turbo-R', position: { x: 1, y: 2, z: 3 }, dimension: 2 };

function setup() {
  const registry = createWorldEntities();
  const owned = new Map<number, Set<number>>([[4, new Set([31, 32])]]);
  const destroy = vi.fn();
  return { registry, owned, destroy, d: { registry, owned, destroy } };
}

it('a spawned admin vehicle is registered', () => {
  const { registry, d } = setup();
  trackAdminVehicle(d, actor, vehicle);
  expect(registry.byRef('vehicle', 31)).toMatchObject({
    kind: 'vehicle', ref: 31, netId: 31, label: 'Quadra Turbo-R', dimension: 2,
    position: { x: 1, y: 2, z: 3 }, createdBy: { accountId: 7, characterId: 9, name: 'Johnny' },
  });
});

it('registry remove destroys the vehicle and frees the admin slot', async () => {
  const { registry, owned, destroy, d } = setup();
  trackAdminVehicle(d, actor, vehicle);
  expect(await registry.remove(registry.byRef('vehicle', 31)!.id)).toBe(true);
  expect(destroy).toHaveBeenCalledWith(31);
  expect([...owned.get(4)!]).toEqual([32]);
  expect(registry.byRef('vehicle', 31)).toBeUndefined();
});

it('a replaced vehicle is forgotten, not destroyed twice', () => {
  const { registry, destroy, d } = setup();
  trackAdminVehicle(d, actor, vehicle);
  forgetAdminVehicle(registry, 31);
  expect(registry.byRef('vehicle', 31)).toBeUndefined();
  expect(destroy).not.toHaveBeenCalled();
});
