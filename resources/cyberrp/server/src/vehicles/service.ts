import type { Chip, ChipOrigin, CoOwner, CoOwnerOrigin, Garage, OwnedVehicle, Pose, VehicleLocation, VehicleOwner } from '../../../shared/vehicles';
import { CHIP_ITEM } from '../../../shared/vehicles';
import type { CyberRPConfig } from '../config/config';
import { Emitter } from '../core/emitter';
import type { PlayerRegistry } from '../core/player-registry';
import type { Db } from '../db/db';
import type { InventoryService } from '../inventory/service';
import { planAdd, type Op } from '../inventory/model';
import type { JobsService } from '../jobs/service';
import type { MoneyService } from '../money/service';
import type { Stmt } from '../money/repo';
import { newPlate, newSerial } from './ids';
import { canStoreIn, chipValid, hasAccess, type MemberInfo } from './rules';
import { garageSql, loadVehicles, sql, vehicleSql } from './repo';

export type VehResult = { ok: true } | { ok: false; reason: 'notFound' | 'duplicate' | 'full' | 'notOwner' | 'denied' | 'funds' | 'busy' | 'invalid' };
export type VehicleEvent = 'location' | 'lock' | 'owner' | 'coOwner' | 'chip' | 'destroyed' | 'driver';
type Events = { [K in VehicleEvent]: (v: OwnedVehicle) => void };
interface Deps {
  db: Db; queue: MoneyService['writeQueue']; jobs: Pick<JobsService, 'org' | 'membershipsOf' | 'isOnDuty'>;
  inventory: InventoryService; players: PlayerRegistry; config: CyberRPConfig['vehicles'];
  now?: () => number; log(message: string, error?: unknown): void;
}
const ok: VehResult = { ok: true };
const no = (reason: Extract<VehResult, { ok: false }>['reason']): VehResult => ({ ok: false, reason });
const validId = (id: number) => Number.isSafeInteger(id) && id > 0;
export const validPose = (p: Pose) => [p.x, p.y, p.z, p.yaw, p.dimension].every(Number.isFinite) && Number.isSafeInteger(p.dimension);

export function createVehicleService(d: Deps) {
  const vehicles = new Map<string, OwnedVehicle>();
  const coOwners = new Map<number, CoOwner[]>();
  const chips = new Map<string, Chip>();
  const garages = new Map<number, Garage>();
  const grants = new Map<string, number>();
  const retrieving = new Set<string>();
  const events = new Emitter<Events>(d.log);
  const now = d.now ?? Date.now;
  let names = new Map<number, string>();
  let nextId = 1, nextGarage = 1;
  let loaded = false;
  let tail: Promise<unknown> = Promise.resolve();
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = tail.then(fn); tail = result.catch(() => {}); return result;
  }
  async function persist(statements: Stmt[]) {
    let failed = false;
    d.queue.enqueue(statements, () => { failed = true; });
    await d.queue.drain();
    if (failed) throw new Error('Vehicle write refused by database');
  }
  function emit(event: VehicleEvent, v: OwnedVehicle) {
    d.log(`CyberRP: [vehicles] ${event} ${v.plate}`);
    events.emit(event, structuredClone(v));
  }
  async function save(v: OwnedVehicle, event: VehicleEvent) {
    await persist([vehicleSql(v)]); vehicles.set(v.plate, v); emit(event, v);
  }
  const ownerValid = (o: VehicleOwner) => validId(o.id) && (o.kind === 'character' ||
    (o.kind === 'organization' && !!d.jobs.org(o.id) && !d.jobs.org(o.id)?.closed && d.jobs.org(o.id)?.kind !== 'free'));
  function memberships(id: number): MemberInfo[] {
    return d.jobs.membershipsOf(id).flatMap(m => {
      const org = d.jobs.org(m.orgId);
      return !org || org.closed ? [] : [{ orgId: m.orgId, rank: m.rank, kind: org.kind, onDuty: d.jobs.isOnDuty(id, m.orgId) }];
    });
  }
  function issuedMember(c: Chip, v: OwnedVehicle) {
    return c.issuedTo === null ? undefined : memberships(c.issuedTo).find(m => m.orgId === v.owner.id);
  }
  function carried(characterId: number, v: OwnedVehicle): Chip[] {
    const p = d.players.byCharacterId(characterId);
    if (!p?.isValid()) return [];
    return d.inventory.inventoryInternal.snapshot(p).entries.flatMap(e => {
      const c = e.item === CHIP_ITEM && typeof e.metadata?.serial === 'string' ? chips.get(e.metadata.serial) : undefined;
      return c && e.metadata?.plate === v.plate && e.metadata?.lock === c.lockVersion ? [c] : [];
    });
  }
  async function issue(v: OwnedVehicle, characterId: number, origin: ChipOrigin, replace = false): Promise<VehResult & { serial?: string }> {
    const p = d.players.byCharacterId(characterId);
    if (!p?.isValid()) return no('notFound');
    if (!['owner', 'copy', 'org', 'admin', 'sdk'].includes(origin)) return no('invalid');
    if (v.owner.kind === 'organization' && !memberships(characterId).some(m => m.orgId === v.owner.id && m.kind !== 'free' && m.rank >= v.minRank)) return no('denied');
    const snapshot = d.inventory.inventoryInternal.snapshot(p);
    const old = snapshot.entries.filter(e => e.item === CHIP_ITEM && e.metadata?.plate === v.plate);
    if (old.length && !replace) return no('duplicate');
    const c: Chip = { serial: newSerial(s => chips.has(s)), vehicleId: v.id, lockVersion: v.lockVersion,
      issuedTo: characterId, origin, issuedAt: now(), revokedAt: null };
    const metadata = { serial: c.serial, plate: v.plate, lock: c.lockVersion };
    const plan = planAdd(snapshot.entries.filter(e => !old.includes(e)), snapshot.catalog.get(CHIP_ITEM), 1,
      { catalog: snapshot.catalog, metadata }, Infinity);
    if (!plan.ok) return no(plan.reason === 'duplicate' ? 'duplicate' : 'full');
    await persist([sql('INSERT INTO vehicle_chips (serial, vehicle_id, lock_version, issued_to_character_id, origin, issued_at) VALUES (?, ?, ?, ?, ?, ?)',
      c.serial, c.vehicleId, c.lockVersion, c.issuedTo, c.origin, new Date(c.issuedAt))]);
    chips.set(c.serial, c);
    // Revalidate after the database await: another inventory operation may have added a chip.
    const current = d.inventory.inventoryInternal.snapshot(p);
    const replaced = current.entries.filter(e => e.item === CHIP_ITEM && e.metadata?.plate === v.plate);
    let result: ReturnType<typeof d.inventory.inventoryInternal.add>;
    if (!replace) result = d.inventory.inventoryInternal.add(p, CHIP_ITEM, 1, { metadata }, 'api:vehicles');
    else {
      const addition = planAdd(current.entries.filter(e => !replaced.includes(e)), current.catalog.get(CHIP_ITEM), 1,
        { catalog: current.catalog, metadata }, Infinity);
      result = addition.ok ? d.inventory.inventoryInternal.mutate(characterId,
        [...replaced.map((e): Op => ({ kind: 'delete', id: e.id })), ...addition.ops], 'api:vehicles') : addition;
    }
    if (!result.ok) {
      await persist([sql('UPDATE vehicle_chips SET revoked_at = ? WHERE serial = ?', new Date(now()), c.serial)]);
      c.revokedAt = now();
      return no(result.reason === 'duplicate' ? 'duplicate' : 'full');
    }
    emit('chip', v); return { ok: true, serial: c.serial };
  }
  function garageCheck(v: OwnedVehicle, garageId: number): VehResult {
    const g = garages.get(garageId); if (!g) return no('notFound');
    const occupied = [...vehicles.values()].filter(other => other.id !== v.id && other.location === 'garage' && other.garageId === g.id).length;
    const result = canStoreIn(g, v, occupied); return result === 'ok' ? ok : no(result);
  }
  async function remove(plate: string): Promise<VehResult> {
    const v = vehicles.get(plate); if (!v) return no('notFound');
    await persist([sql('DELETE FROM vehicles WHERE id = ?', v.id)]);
    vehicles.delete(plate); coOwners.delete(v.id);
    for (const [key, c] of chips) if (c.vehicleId === v.id) chips.delete(key);
    emit('location', v); return ok;
  }
  const api = {
    memberships,
    load: () => serial(async () => {
      if (loaded) return;
      const state = await loadVehicles(d.db); names = state.names;
      for (const v of state.vehicles) { vehicles.set(v.plate, v); nextId = Math.max(nextId, v.id + 1); }
      for (const { vehicleId, ...c } of state.coOwners) coOwners.set(vehicleId, [...(coOwners.get(vehicleId) ?? []), c]);
      for (const c of state.chips) chips.set(c.serial, c);
      for (const g of state.garages) { garages.set(g.id, g); nextGarage = Math.max(nextGarage, g.id + 1); }
      for (const v of [...vehicles.values()]) {
        if (v.owner.kind === 'character' && !names.has(v.owner.id)) await remove(v.plate);
        else if (v.owner.kind === 'organization' && !ownerValid(v.owner)) await save({ ...v, location: 'impound', garageId: null }, 'location');
      }
      loaded = true;
    }),
    get(plate: string): OwnedVehicle | undefined { const v = vehicles.get(plate); return v && structuredClone(v); },
    byId(id: number) { return api.all().find(v => v.id === id); },
    all: (): OwnedVehicle[] => structuredClone([...vehicles.values()]),
    ofCharacter: (id: number) => api.all().filter(v => (v.owner.kind === 'character' && v.owner.id === id) || coOwners.get(v.id)?.some(c => c.characterId === id)),
    ofOrg: (id: number) => api.all().filter(v => v.owner.kind === 'organization' && v.owner.id === id),
    give: (input: { owner: VehicleOwner; model: string; appearance: string; garageId?: number; pose?: Pose }): Promise<OwnedVehicle> => serial(async () => {
      if (!ownerValid(input.owner) || !input.model || input.model.length > 255 || input.appearance.length > 255) throw new Error('Invalid vehicle');
      const g = input.garageId === undefined ? undefined : garages.get(input.garageId);
      if (input.garageId !== undefined && !g) throw new Error('Unknown garage');
      const position = input.pose ?? g?.spawn;
      if (!position || !validPose(position)) throw new Error('Invalid vehicle pose');
      const v: OwnedVehicle = { id: nextId++, plate: newPlate(p => vehicles.has(p)), model: input.model, appearance: input.appearance,
        owner: structuredClone(input.owner), location: g ? 'garage' : 'world', garageId: g?.id ?? null, pose: structuredClone(position),
        locked: false, lockVersion: 1, minRank: 0, customization: null, lastDriver: null, createdAt: now() };
      if (g && !garageCheck(v, g.id).ok) throw new Error('Garage refuses vehicle');
      await save(v, 'location');
      if (v.owner.kind === 'character' && d.players.byCharacterId(v.owner.id)) await issue(v, v.owner.id, 'owner');
      return structuredClone(v);
    }),
    transfer: (plate: string, owner: VehicleOwner): Promise<VehResult> => serial(async () => {
      const v = vehicles.get(plate); if (!v) return no('notFound'); if (!ownerValid(owner)) return no('invalid');
      const next = { ...v, owner: structuredClone(owner), lockVersion: v.lockVersion + 1 };
      if (next.location === 'garage' && next.garageId !== null && !garageCheck(next, next.garageId).ok) { next.location = 'impound'; next.garageId = null; }
      await save(next, 'owner'); emit('lock', next); emit('location', next);
      if (owner.kind === 'character' && d.players.byCharacterId(owner.id)) await issue(next, owner.id, 'owner', true);
      return ok;
    }),
    coOwners: (plate: string): CoOwner[] => structuredClone(coOwners.get(vehicles.get(plate)?.id ?? -1) ?? []),
    addCoOwner: (plate: string, characterId: number, o: { registeredName: string; origin: CoOwnerOrigin; trace?: unknown }): Promise<VehResult> => serial(async () => {
      const v = vehicles.get(plate); if (!v) return no('notFound');
      if (!validId(characterId) || !o.registeredName.trim() || o.registeredName.length > 64 || !['admin', 'sale', 'hack', 'sdk'].includes(o.origin)) return no('invalid');
      if (coOwners.get(v.id)?.some(c => c.characterId === characterId)) return no('duplicate');
      const c: CoOwner = { characterId, registeredName: o.registeredName, origin: o.origin, trace: structuredClone(o.trace ?? null), addedAt: now() };
      await persist([sql('INSERT INTO vehicle_co_owners (vehicle_id, character_id, registered_name, origin, trace, added_at) VALUES (?, ?, ?, ?, ?, ?)',
        v.id, characterId, c.registeredName, c.origin, JSON.stringify(c.trace), new Date(c.addedAt))]);
      coOwners.set(v.id, [...(coOwners.get(v.id) ?? []), c]); emit('coOwner', v); return ok;
    }),
    removeCoOwner: (plate: string, characterId: number): Promise<VehResult> => serial(async () => {
      const v = vehicles.get(plate); if (!v) return no('notFound');
      await persist([sql('DELETE FROM vehicle_co_owners WHERE vehicle_id = ? AND character_id = ?', v.id, characterId)]);
      coOwners.set(v.id, (coOwners.get(v.id) ?? []).filter(c => c.characterId !== characterId)); emit('coOwner', v); return ok;
    }),
    lookup(plate: string) {
      const v = vehicles.get(plate); if (!v) return undefined;
      return { plate, model: v.model, location: v.location, owner: { kind: v.owner.kind,
        name: v.owner.kind === 'organization' ? d.jobs.org(v.owner.id)?.name ?? '' : d.players.byCharacterId(v.owner.id)?.name ?? names.get(v.owner.id) ?? '' },
      coOwners: (coOwners.get(v.id) ?? []).map(c => ({ registeredName: c.registeredName, addedAt: c.addedAt })), lastDriverChip: v.lastDriver?.chip ?? null };
    },
    issueChip: (plate: string, characterId: number, origin: ChipOrigin) => serial(async () => {
      const v = vehicles.get(plate); return v ? issue(v, characterId, origin) : no('notFound');
    }),
    revokeChip: (serialNumber: string): Promise<VehResult> => serial(async () => {
      const c = chips.get(serialNumber); if (!c) return no('notFound');
      await persist([sql('UPDATE vehicle_chips SET revoked_at = ? WHERE serial = ?', new Date(now()), serialNumber)]);
      c.revokedAt = now(); const v = api.byId(c.vehicleId); if (v) { emit('chip', v); emit('lock', v); } return ok;
    }),
    relock: (plate: string, reissueTo?: number): Promise<VehResult> => serial(async () => {
      const v = vehicles.get(plate); if (!v) return no('notFound');
      const next = { ...v, lockVersion: v.lockVersion + 1 }; await save(next, 'lock');
      if (reissueTo !== undefined) { const result = await issue(next, reissueTo, 'owner', true); if (!result.ok) return result; } return ok;
    }),
    chips: (plate: string) => structuredClone([...chips.values()].filter(c => c.vehicleId === vehicles.get(plate)?.id)),
    chipBySerial(serialNumber: string) { const c = chips.get(serialNumber); return c && structuredClone(c); },
    access(characterId: number, plate: string, what: 'lock' | 'drive' | 'trunk' | 'garage', at: number): boolean {
      const v = vehicles.get(plate); if (!v || (v.owner.kind === 'organization' && !ownerValid(v.owner))) return false;
      const carriedChips = carried(characterId, v);
      return hasAccess({ v, carriedChips, members: memberships(characterId),
        issuedToMembers: new Map(carriedChips.filter(c => c.issuedTo !== null).map(c => [c.issuedTo!, issuedMember(c, v)])),
        grantUntil: grants.get(`${plate}:${characterId}`), now: at }, what);
    },
    driverChip(characterId: number, plate: string): string | null {
      const v = vehicles.get(plate); return v ? carried(characterId, v).find(c => chipValid(c, v, issuedMember(c, v)))?.serial ?? null : null;
    },
    grantStart(plate: string, characterId: number, ms: number) {
      const v = vehicles.get(plate); if (!v || !Number.isFinite(ms) || ms <= 0) return;
      grants.set(`${plate}:${characterId}`, now() + ms); emit('lock', v);
    },
    setLocked: (plate: string, locked: boolean): Promise<VehResult> => serial(async () => {
      const v = vehicles.get(plate); if (!v) return no('notFound'); await save({ ...v, locked }, 'lock'); return ok;
    }),
    setLocation(plate: string, to: { location: VehicleLocation; garageId?: number | null; pose?: Pose }): Promise<VehResult> {
      if (retrieving.has(plate)) return Promise.resolve(no('busy'));
      const retrieval = to.location === 'world' && vehicles.get(plate)?.location !== 'world';
      if (retrieval) retrieving.add(plate);
      return serial(async () => {
        const v = vehicles.get(plate); if (!v) return no('notFound');
        if (!['world', 'destroyed', 'garage', 'repair', 'impound'].includes(to.location) || (to.pose && !validPose(to.pose))) return no('invalid');
        const garageId = to.location === 'garage' ? to.garageId ?? v.garageId : null;
        if (to.location === 'garage') {
          if (garageId === null) return no('invalid'); const allowed = garageCheck(v, garageId); if (!allowed.ok) return allowed;
        }
        const next = { ...v, location: to.location, garageId, pose: structuredClone(to.pose ?? v.pose) };
        await save(next, 'location'); if (next.location === 'destroyed' && v.location !== 'destroyed') emit('destroyed', next); return ok;
      }).finally(() => { if (retrieval) retrieving.delete(plate); });
    },
    setMinRank: (plate: string, rank: number): Promise<VehResult> => serial(async () => {
      const v = vehicles.get(plate); if (!v) return no('notFound'); if (!Number.isSafeInteger(rank) || rank < 0) return no('invalid');
      await save({ ...v, minRank: rank }, 'lock'); return ok;
    }),
    setDriver(plate: string, characterId: number, chip: string | null): void {
      void serial(async () => { const v = vehicles.get(plate); if (v) await save({ ...v, lastDriver: { characterId, chip } }, 'driver'); })
        .catch(error => d.log('CyberRP: [vehicles] driver save failed', error));
    },
    remove: (plate: string) => serial(() => remove(plate)),
    garages: () => structuredClone([...garages.values()]),
    garage(id: number) { const g = garages.get(id); return g && structuredClone(g); },
    saveGarage: (input: Omit<Garage, 'id'> & { id?: number }): Promise<Garage> => serial(async () => {
      if (!input.name.trim() || input.name.length > 64 || !validPose(input.spawn) || !Number.isSafeInteger(input.capacity) || input.capacity < 0
        || !['public', 'private'].includes(input.kind) || (input.kind === 'private' && (!input.owner || !ownerValid(input.owner)))) throw new Error('Invalid garage');
      const g: Garage = { ...structuredClone(input), id: input.id ?? nextGarage++, owner: input.kind === 'public' ? null : structuredClone(input.owner) };
      if (!validId(g.id)) throw new Error('Invalid garage id'); nextGarage = Math.max(nextGarage, g.id + 1);
      const stored = api.inGarage(g.id);
      if (g.kind === 'private' && (stored.length > g.capacity || stored.some(v => canStoreIn(g, v, 0) !== 'ok'))) throw new Error('Garage contains incompatible vehicles');
      await persist([garageSql(g)]); garages.set(g.id, g); return structuredClone(g);
    }),
    removeGarage: (id: number): Promise<VehResult> => serial(async () => {
      if (!garages.has(id)) return no('notFound');
      const affected = api.inGarage(id).map(v => ({ ...v, location: 'impound' as const, garageId: null }));
      await persist([...affected.map(vehicleSql), sql('UPDATE bank_machines SET garage_id = NULL, enabled = 0 WHERE garage_id = ?', id), sql('DELETE FROM garages WHERE id = ?', id)]);
      garages.delete(id); for (const v of affected) { vehicles.set(v.plate, v); emit('location', v); } return ok;
    }),
    inGarage: (id: number) => api.all().filter(v => v.location === 'garage' && v.garageId === id),
    on: <K extends VehicleEvent>(event: K, cb: Events[K]) => events.on(event, cb),
    memberChanged(orgId: number) { for (const v of api.ofOrg(orgId)) emit('lock', v); },
    organizationClosed: (orgId: number): Promise<void> => serial(async () => {
      for (const v of api.ofOrg(orgId)) { await save({ ...v, location: 'impound', garageId: null }, 'location'); emit('lock', v); }
    }),
    characterDeleted: (id: number): Promise<void> => serial(async () => {
      for (const v of api.all()) if (v.owner.kind === 'character' && v.owner.id === id) await remove(v.plate);
      await persist([sql('DELETE FROM vehicle_co_owners WHERE character_id = ?', id),
        sql('UPDATE vehicle_chips SET revoked_at = ? WHERE issued_to_character_id = ? AND revoked_at IS NULL', new Date(now()), id)]);
      for (const [vehicleId, list] of coOwners) coOwners.set(vehicleId, list.filter(c => c.characterId !== id));
      for (const c of chips.values()) if (c.issuedTo === id && c.revokedAt === null) c.revokedAt = now();
      for (const v of api.all()) emit('lock', v);
      names.delete(id);
    }),
    async drain() { await tail; await d.queue.drain(); },
  };
  return api;
}
export type VehicleService = ReturnType<typeof createVehicleService>;
