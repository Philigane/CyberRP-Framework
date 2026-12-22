import { describe, expect, it, vi } from 'vitest';
import { createAdminVehicles } from '../../src/admin/vehicles';
import { harness, pose } from '../vehicles/harness';

const MODEL = 'v_sport1_rayfield_aerondight_player';
async function setup(permitted = true, adminPose: typeof pose | undefined = pose) {
  const h = await harness();
  const admin = { id: 10, accountId: 1, locale: 'fr' } as never;
  const setDevice = vi.fn(async (p: { x: number; y: number; z: number }, change: object) => ({ id: 'device:g', ...p, ...change }));
  const teleport = vi.fn();
  const issue = vi.fn(async () => ({ ok: true as const }));
  const a = createAdminVehicles({
    allowed: (id, permission) => (permitted && id === 10 && permission === 'vehicles' ? admin : undefined),
    vehicles: h.vehicles, world: { poseOf: plate => h.vehicles.get(plate)?.pose, respawn: () => ({ ok: true }) },
    jobs: h.jobs, machines: { all: () => [], setDevice: setDevice as never }, bills: { issue },
    pose: () => adminPose, teleport,
    character: id => (id === 10 ? 1 : id === 20 ? 2 : undefined),
    names: async ids => new Map(ids.map(i => [i, `Perso ${i}`])),
    findCharacters: async text => new Map(text === 'perso 1' ? [[1, 'Perso 1']] : []),
    t: (_l, key) => key, log: vi.fn(),
  });
  return { ...h, a, setDevice, teleport, issue };
}

describe('admin vehicles', () => {
  it('refuses without the vehicles permission', async () => {
    const h = await setup(false);
    expect(await h.a.execute(10, { action: 'vehicles.search', query: '' })).toMatchObject({ ok: false, reason: 'forbidden' });
    expect(await h.a.command(10, ['give', '10', MODEL])).toBe('vehicles.admin.forbidden');
  });

  it('rpveh checks the usage, the model and the loaded character', async () => {
    const h = await setup();
    expect(await h.a.command(10, ['give', '10'])).toBe('vehicles.admin.usage');
    expect(await h.a.command(10, ['give', '10', 'Vehicle.nope'])).toBe('vehicles.admin.unknownModel');
    expect(await h.a.command(10, ['give', '99', MODEL])).toBe('vehicles.admin.noCharacter');
  });

  it('rpveh give puts an unlocked vehicle beside the player and hands the chip', async () => {
    const h = await setup();
    expect(await h.a.command(10, ['give', '10', `Vehicle.${MODEL}`])).toBe('vehicles.admin.given');
    const [v] = h.vehicles.ofCharacter(1);
    expect(v).toMatchObject({ model: MODEL, location: 'world', locked: false, appearance: 'rayfield_aerondight__basic_player_01' });
    expect(h.vehicles.chips(v!.plate)).toEqual([expect.objectContaining({ issuedTo: 1, origin: 'owner' })]);
    await h.vehicles.saveGarage({ name: 'Public', kind: 'public', owner: null, capacity: 0, machineId: null, spawn: { ...pose, x: 50 } });
    await h.a.command(10, ['give', '10', MODEL]);
    expect(h.vehicles.ofCharacter(1).filter(x => x.location === 'garage')).toHaveLength(1);
  });

  it('searches by owner name and shows the real co-owners and chips on the card', async () => {
    const h = await setup(); const v = await h.give();
    await h.vehicles.addCoOwner(v.plate, 2, { registeredName: 'Faux Nom', origin: 'hack', trace: { by: 'netrunner' } });
    expect((await h.a.execute(10, { action: 'vehicles.search', query: 'Perso 1' })).vehicles).toEqual([expect.objectContaining({ plate: v.plate, owner: 'Perso 1' })]);
    const { card } = await h.a.execute(10, { action: 'vehicles.card', plate: v.plate });
    expect(card!.coOwners).toEqual([expect.objectContaining({ name: 'Perso 2', registeredName: 'Faux Nom', trace: '{"by":"netrunner"}' })]);
    expect(card!.chips).toEqual([expect.objectContaining({ issuedTo: 'Perso 1', valid: true })]);
  });

  it('refuses a garage without an aimed computer, then makes one with its terminal', async () => {
    const h = await setup();
    const base = { action: 'vehicles.garages.save' as const, name: 'Kabuki', kind: 'public' as const, owner: null, capacity: 0, spawnHere: true };
    expect(await h.a.execute(10, base)).toMatchObject({ ok: false, reason: 'noComputer' });
    expect(await h.a.execute(10, { ...base, computer: { x: 40, y: 0, z: 1 } })).toMatchObject({ ok: false, reason: 'tooFar' });
    expect(await h.a.execute(10, { ...base, computer: { x: 1, y: 0, z: 1 } })).toMatchObject({ ok: true });
    const [g] = h.vehicles.garages();
    expect(h.setDevice).toHaveBeenCalledWith({ x: 1, y: 0, z: 1 }, { role: 'garage', garageId: g!.id }, 1);
  });

  it('deletes a vehicle with its chips', async () => {
    const h = await setup(); const v = await h.give();
    expect(await h.a.execute(10, { action: 'vehicles.remove', plate: v.plate })).toMatchObject({ ok: true });
    expect(h.vehicles.get(v.plate)).toBeUndefined();
    expect(h.vehicles.chips(v.plate)).toEqual([]);
    expect(await h.a.execute(10, { action: 'vehicles.goto', plate: v.plate })).toMatchObject({ ok: false, reason: 'notFound' });
  });

  it('rpveh fine addresses an organisation vehicle to the organisation with the plate', async () => {
    const h = await setup();
    const org = h.jobs.orgs().find(o => o.kind !== 'free' && o.id !== 1)!;
    const v = await h.vehicles.give({ owner: { kind: 'organization', id: org.id }, model: MODEL, appearance: '', pose });
    expect(await h.a.command(10, ['fine', v.plate.toLowerCase(), '1'])).toBe('vehicles.admin.done');
    expect(h.issue).toHaveBeenCalledWith(expect.objectContaining({ orgId: 1, debtorOrgId: org.id, plate: v.plate, kind: 'fine' }));
  });
});
