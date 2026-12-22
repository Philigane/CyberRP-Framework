import { expect, it, vi } from 'vitest';
import { createWorldEntities, type WorldEntity } from '../../src/world/entities';

const origin = { x: 0, y: 0, z: 0 };
const entry = (overrides: Partial<Omit<WorldEntity, 'id' | 'createdAt'>> = {}): Omit<WorldEntity, 'id' | 'createdAt'> => ({
  kind: 'bag', position: { ...origin }, dimension: 0, createdBy: null, label: 'Ground bag', ref: 7, ...overrides,
});

it('add assigns increasing ids and byRef finds them', () => {
  let time = 1_000;
  const world = createWorldEntities({ now: () => time });
  const firstEntry = entry({ netId: 42, createdBy: { accountId: 1, characterId: 2, name: 'V' } });
  const first = world.add(firstEntry, vi.fn());
  time = 2_000;
  const second = world.add(entry({ kind: 'vehicle' }), vi.fn());
  expect(first).toEqual({ ...firstEntry, id: 1, createdAt: 1_000 });
  expect(second.id).toBe(2);
  expect(second.createdAt).toBe(2_000);
  expect(world.get(first.id)).toEqual(first);
  expect(world.byRef('bag', 7)).toEqual(first);
  expect(world.byRef('vehicle', 7)).toEqual(second);
  expect(world.byRef('prop', 7)).toBeUndefined();
  expect(world.byRef('bag', 999)).toBeUndefined();
  world.forget('bag', 7);
  expect(world.add(entry(), vi.fn()).id).toBe(3);
});

it('remove calls destroy once and forgets', async () => {
  const world = createWorldEntities();
  const destroy = vi.fn();
  const entity = world.add(entry(), destroy);
  expect(await world.remove(entity.id)).toBe(true);
  expect(destroy).toHaveBeenCalledTimes(1);
  expect(world.get(entity.id)).toBeUndefined();
  expect(world.byRef('bag', 7)).toBeUndefined();
  expect(await world.remove(entity.id)).toBe(false);
  expect(destroy).toHaveBeenCalledTimes(1);
});

it('remove of an unknown id returns false and destroys nothing', async () => {
  const world = createWorldEntities();
  const destroy = vi.fn();
  const entity = world.add(entry(), destroy);
  expect(await world.remove(999)).toBe(false);
  expect(destroy).not.toHaveBeenCalled();
  expect(world.get(entity.id)).toEqual(entity);
});

it('a throwing destroy keeps the entity and returns false', async () => {
  const world = createWorldEntities();
  const destroy = vi.fn(() => { throw new Error('destroy failed'); });
  const entity = world.add(entry(), destroy);
  expect(await world.remove(entity.id)).toBe(false);
  expect(world.get(entity.id)).toEqual(entity);
  expect(world.byRef('bag', 7)).toEqual(entity);
  expect(destroy).toHaveBeenCalledTimes(1);
});

it('forget drops without destroy', () => {
  const world = createWorldEntities();
  const destroy = vi.fn();
  const bag = world.add(entry(), destroy);
  const vehicle = world.add(entry({ kind: 'vehicle' }), destroy);
  world.forget('bag', 7);
  world.forget('bag', 7);
  world.forget('prop', 999);
  expect(world.get(bag.id)).toBeUndefined();
  expect(world.byRef('bag', 7)).toBeUndefined();
  expect(world.get(vehicle.id)).toEqual(vehicle);
  expect(destroy).not.toHaveBeenCalled();
});

it('removeNear keeps entities of other dimensions', async () => {
  const world = createWorldEntities();
  const localDestroy = vi.fn();
  const remoteDestroy = vi.fn();
  const local = world.add(entry(), localDestroy);
  const remote = world.add(entry({ ref: 8, dimension: 1 }), remoteDestroy);
  expect(world.near(origin, 50, 0)).toEqual([local]);
  for (const entity of world.near(origin, 50, 0)) await world.remove(entity.id);
  expect(world.get(local.id)).toBeUndefined();
  expect(world.get(remote.id)).toEqual(remote);
  expect(remoteDestroy).not.toHaveBeenCalled();
  expect(world.near(origin, 50, 1)).toEqual([remote]);
});

it('near filters by kind and sorts by distance', () => {
  const world = createWorldEntities();
  const far = world.add(entry({ position: { x: 3, y: 4, z: 0 } }), vi.fn());
  const prop = world.add(entry({ kind: 'prop', position: { x: 0, y: 0, z: 2 } }), vi.fn());
  const close = world.add(entry({ ref: 8, position: { x: 1, y: 0, z: 0 } }), vi.fn());
  world.add(entry({ ref: 9, position: { x: 0, y: 0, z: 6 } }), vi.fn());
  expect(world.near(origin, 5, 0)).toEqual([close, prop, far]);
  expect(world.near(origin, 5, 0, ['bag'])).toEqual([close, far]);
  expect(world.near(origin, 5, 0, ['bag', 'prop'])).toEqual([close, prop, far]);
  expect(world.near(origin, 5, 0, [])).toEqual([]);
});

it('move updates only the matching kind and ref and ignores unknown refs', () => {
  const world = createWorldEntities();
  const bag = world.add(entry(), vi.fn());
  const vehicle = world.add(entry({ kind: 'vehicle' }), vi.fn());
  const position = { x: 10, y: 20, z: 30 };
  world.move('bag', 7, position);
  world.move('prop', 7, position);
  world.move('bag', 999, position);
  expect(world.get(bag.id)?.position).toEqual(position);
  expect(world.byRef('bag', 7)?.position).toEqual(position);
  expect(world.get(vehicle.id)?.position).toEqual(origin);
  expect(world.near(origin, 0, 0)).toEqual([vehicle]);
  expect(world.near(position, 0, 0)).toEqual([world.get(bag.id)]);
});

it('remove awaits async destroy and prevents overlapping destruction', async () => {
  const world = createWorldEntities();
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const destroy = vi.fn(() => gate);
  const entity = world.add(entry(), destroy);
  const removing = world.remove(entity.id);
  expect(world.get(entity.id)).toEqual(entity);
  expect(await world.remove(entity.id)).toBe(false);
  expect(destroy).toHaveBeenCalledTimes(1);
  finish();
  expect(await removing).toBe(true);
  expect(world.get(entity.id)).toBeUndefined();
});

it('a rejected async destroy keeps the entity and allows retry', async () => {
  const world = createWorldEntities();
  const destroy = vi.fn<() => Promise<void>>()
    .mockRejectedValueOnce(new Error('destroy failed'))
    .mockResolvedValueOnce(undefined);
  const entity = world.add(entry(), destroy);
  expect(await world.remove(entity.id)).toBe(false);
  expect(world.get(entity.id)).toEqual(entity);
  expect(world.byRef('bag', 7)).toEqual(entity);
  expect(await world.remove(entity.id)).toBe(true);
  expect(world.get(entity.id)).toBeUndefined();
  expect(destroy).toHaveBeenCalledTimes(2);
});

it('destroy may forget its own entity without dropping a replacement', async () => {
  const world = createWorldEntities();
  const replacementDestroy = vi.fn();
  const entity = world.add(entry(), () => {
    world.forget('bag', 7);
    world.add(entry(), replacementDestroy);
  });
  expect(await world.remove(entity.id)).toBe(true);
  expect(world.get(entity.id)).toBeUndefined();
  expect(world.byRef('bag', 7)?.id).toBe(entity.id + 1);
  expect(replacementDestroy).not.toHaveBeenCalled();
});

it('add accepts entries without optional fields and uses the default clock', () => {
  const world = createWorldEntities();
  const before = Date.now();
  const entity = world.add({ kind: 'prop', position: origin, dimension: 0, createdBy: null, label: 'Prop' }, vi.fn());
  expect(entity.createdAt).toBeGreaterThanOrEqual(before);
  expect(entity.createdAt).toBeLessThanOrEqual(Date.now());
  expect(entity.ref).toBeUndefined();
  expect(entity.netId).toBeUndefined();
  expect(world.get(entity.id)).toEqual(entity);
});

it("near uses a vehicle's live position", () => {
  const live = new Map<number, { x: number; y: number; z: number }>();
  const world = createWorldEntities({ locate: e => live.get(e.ref!) });
  const drivenAway = world.add(entry({ kind: 'vehicle', ref: 1 }), vi.fn());
  const parkedNearby = world.add(entry({ kind: 'vehicle', ref: 2, position: { x: 3000, y: 0, z: 0 } }), vi.fn());
  const bag = world.add(entry({ kind: 'bag', ref: 3 }), vi.fn());
  live.set(1, { x: 3000, y: 0, z: 0 });
  live.set(2, { x: 5, y: 0, z: 0 });
  expect(world.near(origin, 20, 0).map(e => e.id)).toEqual([bag.id, parkedNearby.id]);
  expect(world.near(origin, 20, 0).map(e => e.id)).not.toContain(drivenAway.id);
});

it('near falls back to the stored position when locate fails', () => {
  const world = createWorldEntities({
    locate: e => { if (e.ref === 1) throw new Error('gone'); return undefined; },
  });
  const thrown = world.add(entry({ kind: 'vehicle', ref: 1 }), vi.fn());
  const missing = world.add(entry({ kind: 'vehicle', ref: 2, position: { x: 1, y: 0, z: 0 } }), vi.fn());
  expect(world.near(origin, 20, 0).map(e => e.id)).toEqual([thrown.id, missing.id]);
});
