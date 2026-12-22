import { describe, expect, it, vi } from 'vitest';
import { chipValid } from '../../src/vehicles/rules';
import { harness, pose } from './harness';

describe('owned vehicle service', () => {
  it('gives a loaded character a registered vehicle and owner chip', async () => {
    const h = await harness();
    const v = await h.give();
    expect(v.plate).toMatch(/^NC-\d{4}-[A-Z]{2}$/);
    expect(v).not.toHaveProperty('health');
    expect(h.api.of(1).list()).toContainEqual(expect.objectContaining({ item: 'vehicle_chip', metadata: {
      plate: v.plate, serial: h.vehicles.chips(v.plate)[0]!.serial, lock: v.lockVersion,
    } }));
    expect(h.vehicles.chips(v.plate)[0]?.origin).toBe('owner');
    expect(h.vehicles.access(1, v.plate, 'lock', 1000)).toBe(true);
    await h.service.drain(1);
    expect(h.calls.some(c => c.sql.startsWith('INSERT INTO vehicles'))).toBe(true);
  });
  it('transfers ownership with a new lock and chip, invalidating every old chip', async () => {
    const h = await harness(); const v = await h.give(); const old = h.vehicles.chips(v.plate)[0]!;
    expect(await h.vehicles.transfer(v.plate, { kind: 'character', id: 2 })).toEqual({ ok: true });
    const next = h.vehicles.get(v.plate)!;
    expect(next.lockVersion).toBe(v.lockVersion + 1);
    expect(chipValid(old, next, undefined)).toBe(false);
    expect(h.vehicles.access(1, v.plate, 'lock', 1000)).toBe(false);
    expect(h.vehicles.access(2, v.plate, 'lock', 1000)).toBe(true);
    await h.service.drain(2);
  });
  it('refuses duplicate issue and relocks with one replacement chip', async () => {
    const h = await harness(); const v = await h.give(); const old = h.vehicles.chips(v.plate)[0]!;
    expect(await h.vehicles.issueChip(v.plate, 1, 'copy')).toEqual({ ok: false, reason: 'duplicate' });
    expect(await h.vehicles.relock(v.plate, 1)).toEqual({ ok: true });
    expect(chipValid(old, h.vehicles.get(v.plate)!, undefined)).toBe(false);
    expect(h.api.of(1).count('vehicle_chip')).toBe(1);
    expect(h.vehicles.access(1, v.plate, 'lock', 1000)).toBe(true);
    await h.service.drain(1);
  });
  it('lookup exposes only registered co-owner names, never their identities or traces', async () => {
    const h = await harness(); const v = await h.give();
    expect(await h.vehicles.addCoOwner(v.plate, 987654, { registeredName: 'Ryo Tanaka', origin: 'hack', trace: { characterId: 987654 } })).toEqual({ ok: true });
    const publicView = JSON.stringify(h.vehicles.lookup(v.plate));
    expect(publicView).toContain('Ryo Tanaka'); expect(publicView).not.toContain('987654');
    expect(publicView).not.toContain('characterId'); expect(publicView).not.toContain('trace');
    expect(h.vehicles.coOwners(v.plate)[0]?.characterId).toBe(987654);
    expect(h.vehicles.ofCharacter(987654)).toHaveLength(1);
    expect(await h.vehicles.addCoOwner(v.plate, 3, { registeredName: 'x'.repeat(65), origin: 'sdk' })).toEqual({ ok: false, reason: 'invalid' });
  });
  it('invalidates organization chips after demotion, including chips carried by another player', async () => {
    const h = await harness(); await h.jobs.join(1, 1); await h.jobs.setRank(1, 1, 1, 'admin');
    const v = await h.vehicles.give({ owner: { kind: 'organization', id: 1 }, model: 'car', appearance: '', pose });
    await h.vehicles.setMinRank(v.plate, 1);
    expect((await h.vehicles.issueChip(v.plate, 1, 'org')).ok).toBe(true);
    await h.service.drain(1);
    h.api.transfer(1, 2, 'vehicle_chip', 1);
    expect(h.vehicles.access(2, v.plate, 'lock', 1000)).toBe(true);
    await h.jobs.setRank(1, 1, 0, 'admin');
    expect(h.vehicles.access(2, v.plate, 'lock', 1000)).toBe(false);
    await h.service.drain(2);
  });
  it('impounds closed organizations and publishes changed access', async () => {
    const h = await harness();
    const v = await h.vehicles.give({ owner: { kind: 'organization', id: 1 }, model: 'car', appearance: '', pose });
    const lock = vi.fn(); h.vehicles.on('lock', lock);
    h.vehicles.memberChanged(1);
    expect(lock).toHaveBeenCalledWith(expect.objectContaining({ plate: v.plate }));
    await h.jobs.closeOrg(1); await h.vehicles.organizationClosed(1);
    expect(h.vehicles.get(v.plate)?.location).toBe('impound');
    expect(h.vehicles.access(1, v.plate, 'lock', 1000)).toBe(false);
    await expect(h.vehicles.give({ owner: { kind: 'organization', id: 3 }, model: 'car', appearance: '', pose })).rejects.toThrow();
  });
  it('deletes personal vehicles and co-ownerships and revokes issued chips on character deletion', async () => {
    const h = await harness(); const v = await h.give();
    const other = await h.vehicles.give({ owner: { kind: 'character', id: 2 }, model: 'car', appearance: '', pose });
    await h.vehicles.addCoOwner(other.plate, 1, { registeredName: 'Alias', origin: 'admin' });
    await h.vehicles.issueChip(other.plate, 1, 'copy');
    await h.vehicles.characterDeleted(1);
    expect(h.vehicles.get(v.plate)).toBeUndefined();
    expect(h.vehicles.coOwners(other.plate)).toEqual([]);
    expect(h.vehicles.chips(other.plate).filter(c => c.issuedTo === 1).every(c => c.revokedAt !== null)).toBe(true);
    await h.service.drain(1); await h.service.drain(2);
  });
  it('enforces garage ownership and capacity, and rejects concurrent retrieval', async () => {
    const h = await harness(); const v = await h.give(); const second = await h.give();
    const g = await h.vehicles.saveGarage({ name: 'Home', kind: 'private', owner: v.owner, capacity: 1, machineId: null, spawn: pose });
    expect(await h.vehicles.setLocation(v.plate, { location: 'garage', garageId: g.id })).toEqual({ ok: true });
    expect(await h.vehicles.setLocation(second.plate, { location: 'garage', garageId: g.id })).toEqual({ ok: false, reason: 'full' });
    const results = await Promise.all([h.vehicles.setLocation(v.plate, { location: 'world', pose }), h.vehicles.setLocation(v.plate, { location: 'world', pose })]);
    expect(results).toEqual([{ ok: true }, { ok: false, reason: 'busy' }]);
    expect(h.vehicles.get(v.plate)?.garageId).toBeNull();
    await h.service.drain(1);
  });
  it('keeps state unchanged when the database permanently refuses a change', async () => {
    const h = await harness(); const v = await h.give(); await h.service.drain(1);
    h.state.beforeExecute = async () => { throw Object.assign(new Error('refused'), { sqlState: '23000' }); };
    await expect(h.vehicles.setLocked(v.plate, true)).rejects.toThrow();
    expect(h.vehicles.get(v.plate)?.locked).toBe(false);
  });
  it('returns detached state and limits grants to driving', async () => {
    const h = await harness(); const v = await h.give();
    const read = h.vehicles.get(v.plate)!; read.owner.id = 99;
    expect(h.vehicles.byId(v.id)?.owner.id).toBe(1);
    h.vehicles.grantStart(v.plate, 2, 100);
    expect(h.vehicles.access(2, v.plate, 'drive', 1099)).toBe(true);
    expect(h.vehicles.access(2, v.plate, 'trunk', 1099)).toBe(false);
    expect(h.vehicles.access(2, v.plate, 'drive', 1100)).toBe(false);
    await h.service.drain(1);
  });
});
