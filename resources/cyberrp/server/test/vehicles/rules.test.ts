import { describe, expect, it } from 'vitest';
import type { Chip, Garage, OwnedVehicle } from '../../../shared/vehicles';
import { canStoreIn, canUseGarage, chipValid, hasAccess, plausibleMove, trunkCapacity, type MemberInfo } from '../../src/vehicles/rules';

const v: OwnedVehicle = { id: 1, plate: 'NC-0001-AA', model: 'car', appearance: '', owner: { kind: 'character', id: 1 },
  location: 'world', garageId: null, pose: { x: 0, y: 0, z: 0, yaw: 0, dimension: 0 }, locked: true,
  lockVersion: 2, minRank: 1, customization: null, lastDriver: null, createdAt: 0 };
const chip: Chip = { serial: 'CH-0000-0001', vehicleId: 1, lockVersion: 2, issuedTo: 10, origin: 'owner', issuedAt: 0, revokedAt: null };
const member: MemberInfo = { orgId: 3, rank: 1, onDuty: false, kind: 'company' };
const orgVehicle: OwnedVehicle = { ...v, owner: { kind: 'organization', id: 3 } };
const garage: Garage = { id: 1, name: 'Garage', kind: 'private', owner: v.owner, capacity: 2, machineId: null, spawn: v.pose };
const input = { v, carriedChips: [], members: [], issuedToMembers: new Map<number, MemberInfo | undefined>(), now: 100 };

describe('vehicle rules', () => {
  it('requires a registered, unrevoked chip for the current vehicle and lock', () => {
    expect(chipValid(chip, v, undefined)).toBe(true);
    expect(chipValid(undefined, v, undefined)).toBe(false);
    expect(chipValid({ ...chip, lockVersion: 1 }, v, undefined)).toBe(false);
    expect(chipValid({ ...chip, revokedAt: 0 }, v, undefined)).toBe(false);
    expect(chipValid({ ...chip, vehicleId: 2 }, v, undefined)).toBe(false);
  });
  it('checks the issued organization member, not the carrier or duty', () => {
    const orgChip: Chip = { ...chip, origin: 'org' };
    expect(chipValid(orgChip, orgVehicle, member)).toBe(true);
    for (const issued of [undefined, { ...member, rank: 0 }, { ...member, orgId: 4 }, { ...member, kind: 'free' as const }]) {
      expect(chipValid(orgChip, orgVehicle, issued)).toBe(false);
      expect(hasAccess({ ...input, v: orgVehicle, carriedChips: [orgChip], issuedToMembers: new Map([[10, issued]]) }, 'lock')).toBe(false);
    }
    expect(hasAccess({ ...input, v: orgVehicle, carriedChips: [orgChip], issuedToMembers: new Map([[10, member]]) }, 'lock')).toBe(true);
    expect(chipValid({ ...orgChip, issuedTo: null }, orgVehicle, member)).toBe(false);
  });
  it('requires company duty and rank, while factions have no duty requirement', () => {
    expect(hasAccess({ ...input, v: orgVehicle, members: [member] }, 'lock')).toBe(false);
    expect(hasAccess({ ...input, v: orgVehicle, members: [{ ...member, onDuty: true }] }, 'lock')).toBe(true);
    expect(hasAccess({ ...input, v: orgVehicle, members: [{ ...member, kind: 'faction' }] }, 'lock')).toBe(true);
    expect(hasAccess({ ...input, v: orgVehicle, members: [{ ...member, rank: 0, onDuty: true }] }, 'lock')).toBe(false);
    expect(hasAccess({ ...input, v: orgVehicle, members: [{ ...member, kind: 'free', onDuty: true }] }, 'lock')).toBe(false);
  });
  it.each(['lock', 'drive', 'trunk', 'garage'] as const)('uses chips for %s and grants only driving', what => {
    expect(hasAccess(input, what)).toBe(false);
    expect(hasAccess({ ...input, carriedChips: [undefined, chip] }, what)).toBe(true);
    expect(hasAccess({ ...input, grantUntil: 101 }, what)).toBe(what === 'drive');
    expect(hasAccess({ ...input, grantUntil: 100 }, what)).toBe(false);
  });
  it('restricts private garages to their character or organization members', () => {
    expect(canUseGarage({ ...garage, kind: 'public', owner: null }, 9, [])).toBe(true);
    expect(canUseGarage(garage, 1, [])).toBe(true);
    expect(canUseGarage(garage, 2, [])).toBe(false);
    const g = { ...garage, owner: orgVehicle.owner };
    expect(canUseGarage(g, 9, [member])).toBe(true);
    expect(canUseGarage(g, 9, [])).toBe(false);
    expect(canUseGarage({ ...g, owner: null }, 9, [member])).toBe(false);
  });
  it('limits private storage by registered owner and capacity, public storage is unlimited', () => {
    expect(canStoreIn(garage, v, 1)).toBe('ok');
    expect(canStoreIn(garage, v, 2)).toBe('full');
    expect(canStoreIn(garage, orgVehicle, 0)).toBe('notOwner');
    expect(canStoreIn({ ...garage, owner: { kind: 'organization', id: 1 } }, v, 0)).toBe('notOwner');
    expect(canStoreIn({ ...garage, kind: 'public', owner: null }, orgVehicle, 100)).toBe('ok');
  });
  it('falls back to the default trunk capacity for unknown categories', () => {
    const cfg = { bikes: 8, default: 30, sport: 0 };
    expect(trunkCapacity('bikes', cfg)).toBe(8);
    expect(trunkCapacity('xyz', cfg)).toBe(30);
    expect(trunkCapacity(undefined, cfg)).toBe(30);
    expect(trunkCapacity('toString', cfg)).toBe(30);
    expect(trunkCapacity('sport', cfg)).toBe(0);
  });
  it('rejects implausible moves, dimension changes and invalid measurements', () => {
    expect(plausibleMove(v.pose, { ...v.pose, x: 1000 }, 2000)).toBe(false);
    expect(plausibleMove(v.pose, { ...v.pose, x: 240 }, 2000)).toBe(true);
    expect(plausibleMove(v.pose, { ...v.pose, z: 241 }, 2000)).toBe(false);
    expect(plausibleMove(v.pose, { ...v.pose, x: 21 }, 2000, 10)).toBe(false);
    expect(plausibleMove(v.pose, { ...v.pose, dimension: 1 }, 2000)).toBe(false);
    expect(plausibleMove(v.pose, v.pose, 0)).toBe(true);
    expect(plausibleMove(v.pose, v.pose, -1)).toBe(false);
    expect(plausibleMove(v.pose, { ...v.pose, x: NaN }, 2000)).toBe(false);
  });
});
