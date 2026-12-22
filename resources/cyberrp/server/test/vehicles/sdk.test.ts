import { describe, expect, it } from 'vitest';
import { createVehiclesSdk } from '../../src/vehicles/sdk';
import { harness, pose } from './harness';

async function setup() {
  const h = await harness();
  let now = 1000;
  const trunk = new Map<string, { id: number; item: string; quantity: number }[]>();
  const sdk = createVehiclesSdk({
    vehicles: h.vehicles, world: { plateOf: id => (id === 77 ? h.vehicles.all()[0]?.plate : undefined) },
    trunks: {
      list: plate => (trunk.get(plate) ?? []) as never,
      canCarry: (_p, _i, n) => n <= 5,
      add: (plate, item, n) => { trunk.set(plate, [...(trunk.get(plate) ?? []), { id: 1, item, quantity: n }]); return { ok: true }; },
      remove: () => ({ ok: false, reason: 'notFound' }),
    },
    players: h.players, now: () => now,
  }).forOwner('test');
  return { ...h, sdk, advance: (ms: number) => { now += ms; } };
}

describe('vehicles SDK', () => {
  it('never shows the character of a co-owner, except through coOwnerIdentity', async () => {
    const h = await setup(); const v = await h.give();
    await h.vehicles.addCoOwner(v.plate, 2, { registeredName: 'Faux Nom', origin: 'hack', trace: null });
    for (const read of [h.sdk.get(v.plate), h.sdk.ofCharacter(1), h.sdk.ofCharacter(2), h.sdk.lookup(v.plate), h.sdk.byEntity(77), h.sdk.responsible(v.plate)]) {
      const json = JSON.stringify(read);
      expect(json).not.toMatch(/"characterId"/);
      expect(json).not.toMatch(/"id":2\b/);
    }
    expect(h.sdk.get(v.plate)!.coOwners).toEqual([expect.objectContaining({ registeredName: 'Faux Nom' })]);
    expect(h.sdk.coOwnerIdentity(v.plate, 'Faux Nom')).toBe(2);
    expect(h.sdk.coOwnerIdentity(v.plate, 'Autre')).toBeUndefined();
  });

  it('gives a vehicle with the chip of its loaded owner, and transfers it with an owner event', async () => {
    const h = await setup();
    const plate = await h.sdk.give({ owner: { kind: 'character', id: 1 }, model: 'car', pose });
    expect(h.sdk.chips(plate)).toEqual([expect.objectContaining({ issuedTo: 1, valid: true })]);
    const seen: string[] = [];
    h.vehicles.on('owner', v => seen.push(v.plate));
    expect(await h.sdk.transfer(plate, { kind: 'character', id: 2 })).toEqual({ ok: true });
    expect(seen).toEqual([plate]);
    expect(h.sdk.chips(plate).filter(c => c.issuedTo === 1).every(c => !c.valid)).toBe(true);
  });

  it('impounds, sends to repair and releases into a garage only from there', async () => {
    const h = await setup(); const v = await h.give();
    const g = await h.vehicles.saveGarage({ name: 'Public', kind: 'public', owner: null, capacity: 0, machineId: null, spawn: pose });
    expect(await h.sdk.release(v.plate, g.id)).toEqual({ ok: false, reason: 'invalid' });
    await h.sdk.impound(v.plate);
    expect(h.sdk.get(v.plate)!.location).toBe('impound');
    await h.sdk.sendToRepair(v.plate);
    expect(h.sdk.get(v.plate)!.location).toBe('repair');
    expect(await h.sdk.release(v.plate, g.id)).toEqual({ ok: true });
    expect(h.sdk.get(v.plate)).toMatchObject({ location: 'garage', garageId: g.id });
  });

  it('a start grant drives only, and expires', async () => {
    const h = await setup(); const v = await h.vehicles.give({ owner: { kind: 'character', id: 2 }, model: 'car', appearance: '', pose });
    expect(h.sdk.hasAccess(1, v.plate)).toBe(false);
    h.sdk.grantStart(v.plate, 1, 5000);
    expect(h.sdk.hasAccess(1, v.plate)).toBe(true);
    expect(h.sdk.hasAccess(1, v.plate, 'lock')).toBe(false);
    h.advance(6000);
    expect(h.sdk.hasAccess(1, v.plate)).toBe(false);
  });

  it('opens the trunk like an inventory', async () => {
    const h = await setup(); const v = await h.give();
    const trunk = h.sdk.trunk(v.plate);
    expect(trunk.canCarry('cash', 9)).toBe(false);
    expect(trunk.add('cash', 3)).toEqual({ ok: true });
    expect(trunk.list()).toEqual([expect.objectContaining({ item: 'cash', quantity: 3 })]);
  });
});
