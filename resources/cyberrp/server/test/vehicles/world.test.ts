import { describe, expect, it, vi } from 'vitest';
import type { Pose } from '../../../shared/vehicles';
import { createVehicleWorld } from '../../src/vehicles/world';
import { createWorldEntities } from '../../src/world/entities';
import { harness, pose } from './harness';

async function setup() {
  const h = await harness();
  const live = new Map<number, { position: unknown; yaw: number; dimension: number }>(); let nextId = 50;
  const create = vi.fn((_model: string, _appearance: string, p: Pose) => {
    const id = nextId++; live.set(id, { position: [p.x, p.y, p.z], yaw: p.yaw, dimension: p.dimension }); return id;
  });
  const destroy = vi.fn((id: number) => { live.delete(id); });
  const registry = createWorldEntities(); const send = vi.fn();
  const world = createVehicleWorld({ vehicles: h.vehicles, registry,
    mp: { create, destroy, exists: id => live.has(id), at: id => live.get(id) },
    players: h.players, dimension: id => h.dimensions.get(id) ?? 0, config: h.vehicleConfig, send, log: h.log, now: () => 1000 });
  return { ...h, world, live, create, destroy, registry, send };
}

describe('owned vehicle world', () => {
  it('respawns a world vehicle on demand and refuses one in a garage', async () => {
    const h = await setup(); const v = await h.give(); h.world.start();
    const first = h.world.entityOf(v.plate)!;
    expect(h.world.respawn(v.plate)).toEqual({ ok: true });
    expect(h.world.entityOf(v.plate)).not.toBe(first);
    expect(h.live.has(first)).toBe(false);
    await h.vehicles.setLocation(v.plate, { location: 'impound' });
    expect(h.world.respawn(v.plate)).toEqual({ ok: false, reason: 'invalid' });
    await h.service.drain(1);
  });
  it('brings the entity to a pose set by the admin, but not for its own position saves', async () => {
    const h = await setup(); const v = await h.give(); h.world.start();
    const first = h.world.entityOf(v.plate)!;
    await h.vehicles.setLocation(v.plate, { location: 'world', pose: { ...pose, x: 1 } });
    expect(h.world.entityOf(v.plate)).toBe(first);
    await h.vehicles.setLocation(v.plate, { location: 'world', pose: { ...pose, x: 40 } });
    expect(h.world.entityOf(v.plate)).not.toBe(first);
    expect(h.live.get(h.world.entityOf(v.plate)!)!.position).toEqual([40, 0, 1]);
    await h.service.drain(1);
  });
  it('starts world vehicles only and never creates two entities for a plate', async () => {
    const h = await setup(); const v = await h.give(); const wreck = await h.give();
    await h.vehicles.setLocation(wreck.plate, { location: 'destroyed' });
    h.world.start(); h.world.start();
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.world.spawn(v.plate, pose)).toEqual({ ok: false, reason: 'busy' });
    expect(h.world.entityOf(wreck.plate)).toBeUndefined();
    expect(h.world.plateOf(h.world.entityOf(v.plate)!)).toBe(v.plate);
    await h.service.drain(1);
  });
  it('records the driver chip and saves server pose on exit and passenger disconnect', async () => {
    const h = await setup(); const v = await h.give(); h.world.start();
    const id = h.world.entityOf(v.plate)!;
    h.world.enter(1, id, 0); h.world.enter(2, id, 1);
    expect(h.world.occupied(v.plate)).toBe(true);
    h.live.set(id, { position: [100, 200, 3], yaw: 90, dimension: 0 });
    h.world.exit(1, id); await h.vehicles.drain();
    expect(h.vehicles.get(v.plate)?.pose).toEqual({ x: 100, y: 200, z: 3, yaw: 90, dimension: 0 });
    expect(h.vehicles.get(v.plate)?.lastDriver).toEqual({ characterId: 1, chip: h.vehicles.chips(v.plate)[0]!.serial });
    h.live.set(id, { position: [110, 200, 3], yaw: 90, dimension: 0 });
    h.world.disconnected(2); await h.vehicles.drain();
    expect(h.vehicles.get(v.plate)?.pose.x).toBe(110);
    expect(h.world.occupied(v.plate)).toBe(false); await h.service.drain(1);
  });
  it('saves moved positions only at the configured interval', async () => {
    const h = await setup(); const v = await h.give(); h.world.start(); await h.service.drain(1);
    const save = vi.spyOn(h.vehicles, 'setLocation');
    h.world.tick(61000); expect(save).not.toHaveBeenCalled();
    h.live.set(h.world.entityOf(v.plate)!, { position: [10, 0, 0], yaw: 0, dimension: 0 });
    h.world.tick(62000); expect(save).not.toHaveBeenCalled();
    h.world.tick(121000); await h.vehicles.drain(); expect(save).toHaveBeenCalledTimes(1);
    h.world.tick(181000); expect(save).toHaveBeenCalledTimes(1);
  });
  it('recreates an unexpected despawn at the last saved pose', async () => {
    const h = await setup(); const v = await h.give(); h.world.start();
    const old = h.world.entityOf(v.plate)!; h.live.delete(old); h.world.vehicleDespawn(old);
    expect(h.create).toHaveBeenCalledTimes(2);
    expect(h.create).toHaveBeenLastCalledWith(v.model, v.appearance, pose);
    expect(h.world.entityOf(v.plate)).not.toBe(old);
    expect(h.registry.byRef('vehicle', old)).toBeUndefined(); await h.service.drain(1);
  });
  it('accepts a report at 250m, keeps the wreck until despawn, and does not recreate it', async () => {
    const h = await setup(); const v = await h.give(); h.world.start(); const id = h.world.entityOf(v.plate)!;
    h.positions.set(2, { x: 250, y: 0, z: 0 });
    expect(await h.world.destroyedReport(2, id)).toEqual({ ok: true });
    expect(h.vehicles.get(v.plate)?.location).toBe('destroyed'); expect(h.destroy).not.toHaveBeenCalled();
    h.live.delete(id); h.world.vehicleDespawn(id); h.world.tick(61000);
    expect(h.create).toHaveBeenCalledTimes(1); await h.service.drain(1);
  });
  it('rejects far, cross-dimension, unloaded and unknown reports', async () => {
    const h = await setup(); const v = await h.give(); h.world.start(); const id = h.world.entityOf(v.plate)!;
    h.positions.set(2, { x: 2000, y: 0, z: 0 }); expect((await h.world.destroyedReport(2, id)).ok).toBe(false);
    h.positions.set(2, pose); h.dimensions.set(2, 1); expect((await h.world.destroyedReport(2, id)).ok).toBe(false);
    expect((await h.world.destroyedReport(99, id)).ok).toBe(false);
    expect((await h.world.destroyedReport(1, 999)).ok).toBe(false);
    expect(h.vehicles.get(v.plate)?.location).toBe('world'); await h.service.drain(1);
  });
  it('impounds through the world registry and destroys only once without recreation', async () => {
    const h = await setup(); const v = await h.give(); h.world.start(); const id = h.world.entityOf(v.plate)!;
    expect(await h.registry.remove(h.registry.byRef('vehicle', id)!.id)).toBe(true);
    expect(h.vehicles.get(v.plate)?.location).toBe('impound'); expect(h.destroy).toHaveBeenCalledExactlyOnceWith(id);
    h.world.vehicleDespawn(id); expect(h.create).toHaveBeenCalledTimes(1); await h.service.drain(1);
  });
  it('sends dimension-scoped access on arrival, lock changes, chip transfers and grant expiry', async () => {
    const h = await setup(); const v = await h.give(); h.world.start(); const id = h.world.entityOf(v.plate)!;
    h.world.arrived(1);
    expect(h.send).toHaveBeenLastCalledWith(1, [{ netId: id, plate: v.plate, locked: false, access: true }]);
    h.world.arrived(2); expect(h.send.mock.lastCall?.[1][0].access).toBe(false);
    h.dimensions.set(2, 1); h.world.arrived(2); expect(h.send).toHaveBeenLastCalledWith(2, []);
    h.dimensions.set(2, 0); await h.vehicles.setLocked(v.plate, true);
    expect(h.send).toHaveBeenCalledWith(2, [{ netId: id, plate: v.plate, locked: true, access: false }]);
    await h.service.drain(1); h.api.transfer(1, 2, 'vehicle_chip', 1); h.world.tick(2000);
    expect(h.send).toHaveBeenCalledWith(2, [{ netId: id, plate: v.plate, locked: true, access: true }]);
    h.vehicles.grantStart(v.plate, 1, 100); h.world.tick(1101);
    expect(h.send).toHaveBeenCalledWith(1, [{ netId: id, plate: v.plate, locked: true, access: false }]);
    await h.service.drain(2);
  });
  it('spawns and removes entities as locations change and stops without respawning', async () => {
    const h = await setup(); h.world.start(); const v = await h.give(); const id = h.world.entityOf(v.plate)!;
    expect(id).toBeDefined(); await h.vehicles.setLocation(v.plate, { location: 'impound' });
    expect(h.world.entityOf(v.plate)).toBeUndefined();
    await h.vehicles.setLocation(v.plate, { location: 'world', pose });
    h.world.stop(); h.world.vehicleDespawn(id); expect(h.live.size).toBe(0);
    await h.vehicles.drain(); await h.service.drain(1);
  });
});
