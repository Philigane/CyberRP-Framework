import type { CyberRPServerApi, RPPlayer, VehicleInfo, VehicleResult } from '@cyberrp/sdk/types';
import type { OwnedVehicle } from '../../../shared/vehicles';
import type { VehicleService } from './service';
import type { Trunks } from './trunk';
import type { VehicleWorld } from './world';

type Vehicles = Pick<VehicleService, 'get' | 'ofCharacter' | 'ofOrg' | 'lookup' | 'access' | 'give' | 'transfer' | 'coOwners' | 'addCoOwner'
  | 'removeCoOwner' | 'setLocked' | 'grantStart' | 'setLocation' | 'remove' | 'issueChip' | 'revokeChip' | 'relock' | 'chips' | 'garage'>;

/** The public shape of a vehicle: co-owners by registered name only (their character stays on the server). */
export function vehicleInfo(v: OwnedVehicle, coOwners: ReturnType<VehicleService['coOwners']>): VehicleInfo {
  return {
    plate: v.plate, model: v.model, appearance: v.appearance, owner: { ...v.owner }, location: v.location, garageId: v.garageId,
    pose: { ...v.pose }, locked: v.locked, minRank: v.minRank, lastDriverChip: v.lastDriver?.chip ?? null,
    coOwners: coOwners.map(c => ({ registeredName: c.registeredName, origin: c.origin, addedAt: c.addedAt })),
  };
}
const result = (r: { ok: boolean; reason?: string }): VehicleResult => (r.ok ? { ok: true } : { ok: false, reason: r.reason ?? 'notFound' });

/** The `vehicles` namespace handed to a resource: no right is checked, the resource decides. */
export function createVehiclesSdk(d: {
  vehicles: Vehicles; world: Pick<VehicleWorld, 'plateOf'>; trunks: Pick<Trunks, 'list' | 'canCarry' | 'add' | 'remove'>;
  players: { get(id: number): RPPlayer | undefined };
  now?(): number;
}) {
  const { vehicles } = d;
  const now = d.now ?? Date.now;
  const info = (v: OwnedVehicle | undefined) => v && vehicleInfo(v, vehicles.coOwners(v.plate));
  const move = async (plate: string, from: OwnedVehicle['location'][] | null, to: Parameters<Vehicles['setLocation']>[1]) => {
    const v = vehicles.get(plate);
    if (!v) return { ok: false as const, reason: 'notFound' };
    if (from && !from.includes(v.location)) return { ok: false as const, reason: 'invalid' };
    return result(await vehicles.setLocation(plate, to));
  };
  const api: CyberRPServerApi['vehicles'] = {
    get: plate => info(vehicles.get(plate)),
    ofCharacter: id => vehicles.ofCharacter(id).map(v => info(v)!),
    ofOrg: id => vehicles.ofOrg(id).map(v => info(v)!),
    byEntity: netId => { const plate = d.world.plateOf(netId); return plate ? info(vehicles.get(plate)) : undefined; },
    lookup: plate => vehicles.lookup(plate),
    responsible: plate => { const v = vehicles.get(plate); return v && { owner: { ...v.owner }, lastDriverChip: v.lastDriver?.chip ?? null }; },
    hasAccess: (who, plate, what = 'drive') => {
      const characterId = typeof who === 'number' ? who : d.players.get(who.id)?.character.id;
      return characterId !== undefined && vehicles.access(characterId, plate, what, now());
    },
    give: async input => (await vehicles.give({ owner: input.owner, model: input.model, appearance: input.appearance ?? '',
      ...(input.garageId !== undefined ? { garageId: input.garageId } : {}), ...(input.pose ? { pose: input.pose } : {}) })).plate,
    transfer: async (plate, owner) => result(await vehicles.transfer(plate, owner)),
    addCoOwner: async (plate, characterId, o) => result(await vehicles.addCoOwner(plate, characterId,
      { registeredName: o.registeredName, origin: o.origin ?? 'sdk', trace: o.trace ?? null })),
    removeCoOwner: async (plate, characterId) => result(await vehicles.removeCoOwner(plate, characterId)),
    coOwnerIdentity: (plate, registeredName) => vehicles.coOwners(plate).find(c => c.registeredName === registeredName)?.characterId,
    lock: async plate => result(await vehicles.setLocked(plate, true)),
    unlock: async plate => result(await vehicles.setLocked(plate, false)),
    grantStart: (plate, characterId, ms) => vehicles.grantStart(plate, characterId, ms),
    store: (plate, garageId) => move(plate, null, { location: 'garage', garageId }),
    spawn: (plate, pose) => move(plate, null, { location: 'world', pose }),
    impound: plate => move(plate, null, { location: 'impound' }),
    sendToRepair: plate => move(plate, null, { location: 'repair' }),
    release: (plate, garageId) => move(plate, ['impound', 'repair'], { location: 'garage', garageId }),
    repair: async plate => (vehicles.get(plate) ? { ok: true } : { ok: false, reason: 'notFound' }),
    remove: async plate => result(await vehicles.remove(plate)),
    issueChip: async (plate, characterId, origin = 'sdk') => {
      const r = await vehicles.issueChip(plate, characterId, origin);
      return r.ok ? { ok: true, ...('serial' in r && r.serial ? { serial: r.serial } : {}) } : result(r);
    },
    revokeChip: async serial => result(await vehicles.revokeChip(serial)),
    relock: async plate => result(await vehicles.relock(plate)),
    chips: plate => {
      const v = vehicles.get(plate);
      return v ? vehicles.chips(plate).map(c => ({ serial: c.serial, issuedTo: c.issuedTo, origin: c.origin, issuedAt: c.issuedAt,
        valid: c.revokedAt === null && c.lockVersion === v.lockVersion })) : [];
    },
    trunk: plate => ({
      list: () => d.trunks.list(plate),
      canCarry: (item, n) => d.trunks.canCarry(plate, item, n),
      add: (item, n, opts) => result(d.trunks.add(plate, item, n, opts)),
      remove: (entryId, n) => result(d.trunks.remove(plate, entryId, n)),
    }),
  };
  return { forOwner: (_owner: string): CyberRPServerApi['vehicles'] => api };
}
