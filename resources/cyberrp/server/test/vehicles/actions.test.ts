import { describe, expect, it } from 'vitest';
import type { OwnedVehicle, Pose } from '../../../shared/vehicles';
import { createVehicleActions } from '../../src/vehicles/actions';
import { harness, pose } from './harness';

async function setup(orgAutoChip = true) {
  const h = await harness();
  const near: { v?: OwnedVehicle } = {};
  const world = {
    playerPose: (_id: number): Pose | undefined => pose,
    nearest: (_p: Pose, _r: number, filter: (v: OwnedVehicle) => boolean = () => true) => {
      const v = near.v && h.vehicles.get(near.v.plate); return v && filter(v) ? v : undefined;
    },
  };
  const actions = createVehicleActions({ vehicles: h.vehicles, world, players: h.players,
    config: { lockRange: 5, trunkRange: 2.5, orgAutoChip }, now: () => 1000, log: h.log });
  return { ...h, actions, near };
}

describe('vehicle lock and trunk keys', () => {
  it('toggles the lock of the nearest vehicle the player holds a chip for', async () => {
    const h = await setup(); const v = await h.give(); h.near.v = v;
    expect(await h.actions.toggleLock(1)).toEqual({ ok: true, plate: v.plate, locked: true });
    expect(h.vehicles.get(v.plate)?.locked).toBe(true);
    expect(await h.actions.toggleLock(1)).toEqual({ ok: true, plate: v.plate, locked: false });
  });
  it('finds nothing to lock without access', async () => {
    const h = await setup(); const v = await h.vehicles.give({ owner: { kind: 'character', id: 2 }, model: 'car', appearance: '', pose });
    h.near.v = v;
    expect(await h.actions.toggleLock(1)).toEqual({ ok: false, reason: 'notFound' });
  });
  it('gives the trunk plate of a vehicle in the world only', async () => {
    const h = await setup(); const v = await h.give(); h.near.v = v;
    expect(h.actions.trunkAt(1)).toBe(v.plate);
    await h.vehicles.setLocation(v.plate, { location: 'destroyed' });
    expect(h.actions.trunkAt(1)).toBeNull();
  });
});
