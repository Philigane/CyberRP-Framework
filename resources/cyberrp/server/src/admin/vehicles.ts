import type { Locale, RPPlayer } from '@cyberrp/sdk/types';
import models from '../../../shared/admin-catalog.json';
import type { GarageAdminView, VehicleAdminRow, VehiclesAdminAction, VehiclesAdminResult } from '../../../shared/admin-tools';
import type { OwnedVehicle, Pose, VehicleOwner } from '../../../shared/vehicles';
import type { Bills } from '../jobs/bills';
import type { JobsService } from '../jobs/service';
import type { MachineRegistry } from '../money/machines';
import type { VehicleService, VehResult } from '../vehicles/service';
import type { VehicleWorld } from '../vehicles/world';
import type { Permission } from './permissions';

type Pos = { x: number; y: number; z: number };

export interface AdminVehiclesDeps {
  allowed(id: number, permission: Permission): RPPlayer | undefined;
  vehicles: Pick<VehicleService, 'all' | 'get' | 'give' | 'garage' | 'garages' | 'inGarage' | 'coOwners' | 'addCoOwner' | 'removeCoOwner'
    | 'chips' | 'chipBySerial' | 'revokeChip' | 'relock' | 'issueChip' | 'setLocked' | 'setLocation' | 'remove' | 'saveGarage' | 'removeGarage'>;
  world: Pick<VehicleWorld, 'poseOf' | 'respawn'>;
  jobs: Pick<JobsService, 'org' | 'orgs'>;
  /** `rpveh fine`: a test fine addressed like a police resource would (owner, plate, chip of the last driver). */
  bills?: Pick<Bills, 'issue'>;
  machines: Pick<MachineRegistry, 'all' | 'setDevice'>;
  pose(id: number): Pose | undefined;
  teleport(id: number, position: Pos, dimension: number): void | false;
  /** A loaded player: its character. */
  character(playerId: number): number | undefined;
  names(ids: number[]): Promise<Map<number, string>>;
  /** Characters whose name contains the text, at most 50. */
  findCharacters(text: string): Promise<Map<number, string>>;
  t(locale: Locale | undefined, key: string, vars?: Record<string, string | number>): string;
  log(message: string, error?: unknown): void;
}

/** The admin must stand at the computer it makes into a garage terminal. */
export const GARAGE_REACH = 5;
const MAX_ROWS = 100;
const known = (model: string) => models.vehicles.some(m => m.id === model);

/** F7 « Véhicules possédés » and `rpveh`. Every action needs the `vehicles` permission and is logged. */
export function createAdminVehicles(d: AdminVehiclesDeps) {
  const fail = (admin: RPPlayer | undefined, reason: string): VehiclesAdminResult =>
    ({ ok: false, reason, message: d.t(admin?.locale, `vehicles.admin.${reason}`) });
  const from = (admin: RPPlayer, r: VehResult): VehiclesAdminResult =>
    (r.ok ? { ok: true } : { ok: false, reason: r.reason, message: d.t(admin.locale, `vehicles.refusal.${r.reason}`) });

  async function ownerNames(list: OwnedVehicle[]): Promise<Map<string, string>> {
    const ids = [...new Set(list.flatMap(v => (v.owner.kind === 'character' ? [v.owner.id] : [])))];
    const names = await d.names(ids);
    return new Map(list.map(v => [v.plate, v.owner.kind === 'character'
      ? names.get(v.owner.id) ?? `#${v.owner.id}` : d.jobs.org(v.owner.id)?.name ?? `#org ${v.owner.id}`]));
  }
  const where = (v: OwnedVehicle) => (v.location === 'garage' ? `garage:${d.vehicles.garage(v.garageId ?? -1)?.name ?? v.garageId}` : v.location);
  async function rows(list: OwnedVehicle[]): Promise<VehicleAdminRow[]> {
    const names = await ownerNames(list);
    return list.slice(0, MAX_ROWS).map(v => ({ plate: v.plate, model: v.model, location: where(v), owner: names.get(v.plate) ?? '' }));
  }
  /** Character vehicles get an unlocked spawn beside the player, or the nearest public garage. */
  async function give(admin: RPPlayer, owner: VehicleOwner, model: string, near: Pose | undefined): Promise<VehiclesAdminResult> {
    if (!known(model)) return fail(admin, 'unknownModel');
    const publics = d.vehicles.garages().filter(g => g.kind === 'public');
    const garage = near && publics.filter(g => g.spawn.dimension === near.dimension)
      .sort((a, b) => Math.hypot(a.spawn.x - near.x, a.spawn.y - near.y) - Math.hypot(b.spawn.x - near.x, b.spawn.y - near.y))[0];
    const pose = near && !garage ? { ...near, x: near.x + 3 * Math.cos(near.yaw), y: near.y + 3 * Math.sin(near.yaw) } : undefined;
    if (!garage && !pose) return fail(admin, 'noPlace');
    const v = await d.vehicles.give({ owner, model, appearance: models.vehicles.find(m => m.id === model)?.appearance ?? '', ...(garage ? { garageId: garage.id } : { pose: pose! }) });
    d.log(`CyberRP: admin ${admin.accountId} gave vehicle ${v.plate} (${model}) to ${owner.kind} ${owner.id}`);
    return { ok: true, plate: v.plate, message: d.t(admin.locale, 'vehicles.admin.given', { plate: v.plate }) };
  }

  async function run(admin: RPPlayer, a: VehiclesAdminAction): Promise<VehiclesAdminResult> {
    const who = `CyberRP: admin ${admin.accountId} `;
    const vehicle = 'plate' in a ? d.vehicles.get(a.plate) : undefined;
    if ('plate' in a && !vehicle) return fail(admin, 'notFound');
    const v = vehicle!;
    switch (a.action) {
      case 'vehicles.search': {
        const q = a.query.trim().toLowerCase();
        if (!q) return { ok: true, vehicles: await rows(d.vehicles.all()) };
        const chars = await d.findCharacters(q);
        const orgs = new Set(d.jobs.orgs().filter(o => o.name.toLowerCase().includes(q)).map(o => o.id));
        const list = d.vehicles.all().filter(x => x.plate.toLowerCase().includes(q) || x.model.toLowerCase().includes(q)
          || (x.owner.kind === 'character' ? chars.has(x.owner.id) : orgs.has(x.owner.id))
          || d.vehicles.coOwners(x.plate).some(c => chars.has(c.characterId)));
        return { ok: true, vehicles: await rows(list) };
      }
      case 'vehicles.card': {
        const coOwners = d.vehicles.coOwners(v.plate);
        const chips = d.vehicles.chips(v.plate);
        const ids = [...coOwners.map(c => c.characterId), ...chips.flatMap(c => (c.issuedTo === null ? [] : [c.issuedTo])),
          ...(v.lastDriver ? [v.lastDriver.characterId] : [])];
        const names = await d.names([...new Set(ids)]);
        const [row] = await rows([v]);
        return {
          ok: true, card: {
            ...row!, garage: v.garageId === null ? null : d.vehicles.garage(v.garageId)?.name ?? null, locked: v.locked, minRank: v.minRank,
            lastDriver: v.lastDriver ? `${names.get(v.lastDriver.characterId) ?? `#${v.lastDriver.characterId}`}${v.lastDriver.chip ? ` · ${v.lastDriver.chip}` : ''}` : null,
            coOwners: coOwners.map(c => ({ characterId: c.characterId, name: names.get(c.characterId) ?? `#${c.characterId}`,
              registeredName: c.registeredName, origin: c.origin, trace: c.trace === null || c.trace === undefined ? '' : JSON.stringify(c.trace).slice(0, 500) })),
            chips: chips.map(c => ({ serial: c.serial, issuedTo: c.issuedTo === null ? null : names.get(c.issuedTo) ?? `#${c.issuedTo}`,
              origin: c.origin, valid: c.revokedAt === null && c.lockVersion === v.lockVersion })),
          },
        };
      }
      case 'vehicles.give': {
        if (a.owner === 'org') {
          const org = d.jobs.org(a.id);
          if (!org || org.closed || org.kind === 'free') return fail(admin, 'notFound');
          return give(admin, { kind: 'organization', id: a.id }, a.model, d.pose(admin.id));
        }
        const characterId = d.character(a.id);
        if (characterId === undefined) return fail(admin, 'noCharacter');
        return give(admin, { kind: 'character', id: characterId }, a.model, d.pose(a.id));
      }
      case 'vehicles.move': {
        let r: VehResult;
        if (a.to === 'here') {
          const pose = d.pose(admin.id);
          if (!pose) return fail(admin, 'noPlace');
          r = await d.vehicles.setLocation(v.plate, { location: 'world', pose });
          if (r.ok) d.world.respawn(v.plate);
        } else if (a.to === 'garage') {
          if (a.garageId === undefined || !d.vehicles.garage(a.garageId)) return fail(admin, 'notFound');
          r = await d.vehicles.setLocation(v.plate, { location: 'garage', garageId: a.garageId });
        } else r = await d.vehicles.setLocation(v.plate, { location: a.to });
        if (r.ok) d.log(`${who}moved vehicle ${v.plate} to ${a.to}${a.garageId ? ` ${a.garageId}` : ''}`);
        return from(admin, r);
      }
      case 'vehicles.lock': {
        const r = await d.vehicles.setLocked(v.plate, a.locked);
        if (r.ok) d.log(`${who}${a.locked ? 'locked' : 'unlocked'} vehicle ${v.plate}`);
        return from(admin, r);
      }
      case 'vehicles.goto': {
        const pose = v.location === 'world' ? d.world.poseOf(v.plate) ?? v.pose
          : v.location === 'garage' ? d.vehicles.garage(v.garageId ?? -1)?.spawn : undefined;
        if (!pose) return fail(admin, 'noPlace');
        if (d.teleport(admin.id, { x: pose.x + 2, y: pose.y, z: pose.z + 0.5 }, pose.dimension) === false) return fail(admin, 'travelBlocked');
        d.log(`${who}teleported to vehicle ${v.plate}`);
        return { ok: true };
      }
      case 'vehicles.remove': {
        const r = await d.vehicles.remove(v.plate);
        if (r.ok) d.log(`${who}deleted vehicle ${v.plate} (${v.model}), its trunk and its chips`);
        return from(admin, r);
      }
      case 'vehicles.coOwners.add': {
        const name = a.registeredName.trim();
        if (!name) return fail(admin, 'name');
        const r = await d.vehicles.addCoOwner(v.plate, a.characterId, { registeredName: name, origin: 'admin', trace: { admin: admin.accountId } });
        if (r.ok) d.log(`${who}added co-owner ${a.characterId} (« ${name} ») to ${v.plate}`);
        return from(admin, r);
      }
      case 'vehicles.coOwners.remove': {
        const r = await d.vehicles.removeCoOwner(v.plate, a.characterId);
        if (r.ok) d.log(`${who}removed co-owner ${a.characterId} from ${v.plate}`);
        return from(admin, r);
      }
      case 'vehicles.chips.revoke': {
        if (!d.vehicles.chipBySerial(a.serial)) return fail(admin, 'notFound');
        const r = await d.vehicles.revokeChip(a.serial);
        if (r.ok) d.log(`${who}revoked chip ${a.serial}`);
        return from(admin, r);
      }
      case 'vehicles.chips.relock': {
        const r = await d.vehicles.relock(v.plate);
        if (r.ok) d.log(`${who}changed the lock of ${v.plate}`);
        return from(admin, r);
      }
      case 'vehicles.chips.give': {
        const characterId = d.character(a.playerId);
        if (characterId === undefined) return fail(admin, 'noCharacter');
        const r = await d.vehicles.issueChip(v.plate, characterId, 'admin');
        if (r.ok) d.log(`${who}gave a chip of ${v.plate} to character ${characterId}`);
        return from(admin, r.ok ? { ok: true } : r);
      }
      case 'vehicles.garages.list': {
        const pose = d.pose(admin.id);
        const terminals = d.machines.all().filter(m => m.role === 'garage');
        const owners = d.vehicles.garages().flatMap(g => (g.owner?.kind === 'character' ? [g.owner.id] : []));
        const names = await d.names([...new Set(owners)]);
        const garages: GarageAdminView[] = d.vehicles.garages().map(g => ({
          id: g.id, name: g.name, kind: g.kind, owner: g.owner,
          ownerName: !g.owner ? null : g.owner.kind === 'character' ? names.get(g.owner.id) ?? `#${g.owner.id}` : d.jobs.org(g.owner.id)?.name ?? `#org ${g.owner.id}`,
          capacity: g.capacity, stored: d.vehicles.inGarage(g.id).length, terminals: terminals.filter(m => m.garageId === g.id).length,
          distance: pose && pose.dimension === g.spawn.dimension ? Math.round(Math.hypot(g.spawn.x - pose.x, g.spawn.y - pose.y, g.spawn.z - pose.z)) : null,
        })).sort((x, y) => (x.distance ?? Infinity) - (y.distance ?? Infinity));
        return { ok: true, garages };
      }
      case 'vehicles.garages.save': {
        const pose = d.pose(admin.id);
        const old = a.id === undefined ? undefined : d.vehicles.garage(a.id);
        if (a.id !== undefined && !old) return fail(admin, 'notFound');
        if (!old && !a.computer) return fail(admin, 'noComputer');
        if (a.computer && (!pose || Math.hypot(a.computer.x - pose.x, a.computer.y - pose.y, a.computer.z - pose.z) > GARAGE_REACH)) return fail(admin, 'tooFar');
        const spawn = a.spawnHere || !old ? pose : old.spawn;
        if (!spawn) return fail(admin, 'noPlace');
        if (a.kind === 'private' && a.owner?.kind === 'organization' && !d.jobs.org(a.owner.id)) return fail(admin, 'notFound');
        let g: Awaited<ReturnType<typeof d.vehicles.saveGarage>>;
        try {
          g = await d.vehicles.saveGarage({ ...(old ? { id: old.id } : {}), name: a.name.trim(), kind: a.kind, owner: a.kind === 'private' ? a.owner : null,
            capacity: a.capacity, machineId: old?.machineId ?? null, spawn });
        } catch (error) {
          d.log(`${who}garage save refused`, error);
          return fail(admin, 'invalidGarage');
        }
        if (a.computer) await d.machines.setDevice(a.computer, { role: 'garage', garageId: g.id }, admin.accountId);
        d.log(`${who}saved garage ${g.id} « ${g.name} » (${g.kind}, ${g.capacity} places)${a.computer ? ' with a terminal' : ''}`);
        return { ok: true };
      }
      case 'vehicles.garages.remove': {
        const r = await d.vehicles.removeGarage(a.id);
        if (r.ok) d.log(`${who}removed garage ${a.id}; its vehicles went to the impound`);
        return from(admin, r);
      }
    }
  }

  return {
    async execute(id: number, action: VehiclesAdminAction): Promise<VehiclesAdminResult> {
      const admin = d.allowed(id, 'vehicles');
      if (!admin) return fail(undefined, 'forbidden');
      try {
        const result = await run(admin, action);
        if (!result.ok) d.log(`CyberRP: admin ${admin.accountId} was refused ${action.action}: ${result.reason}`);
        return result;
      } catch (error) {
        d.log(`CyberRP: admin vehicles action failed (${action.action})`, error);
        return fail(admin, 'failed');
      }
    },
    /** `rpveh give <player id> <model>`, `rpveh org <organisation id> <model>`, `rpveh fine <plate> <issuing organisation id>`. */
    async command(id: number, args: string[]): Promise<string> {
      const admin = d.allowed(id, 'vehicles');
      if (!admin) return d.t(undefined, 'vehicles.admin.forbidden');
      const [kind, rawId, rawModel] = args;
      if (kind === 'fine' && args.length === 3 && /^\d+$/.test(rawModel ?? '') && d.bills) {
        const v = d.vehicles.get((rawId ?? '').toUpperCase());
        if (!v) return d.t(admin.locale, 'vehicles.admin.notFound');
        const org = v.owner.kind === 'organization';
        const r = await d.bills.issue({ orgId: Number(rawModel), issuerCharacterId: null, kind: 'fine', amount: 100, reason: `Test ${v.plate}`, plate: v.plate,
          chipSerial: v.lastDriver?.chip ?? null, ...(org ? { debtorOrgId: v.owner.id } : { debtorCharacterId: v.owner.id }) });
        if (r.ok) d.log(`CyberRP: admin ${admin.accountId} rpveh fine ${v.plate} from organisation ${rawModel}`);
        return r.ok ? d.t(admin.locale, 'vehicles.admin.done') : d.t(admin.locale, `jobs.refusal.${r.reason}`);
      }
      const model = rawModel?.replace(/^Vehicle\./, '');
      if (args.length !== 3 || (kind !== 'give' && kind !== 'org') || !/^\d+$/.test(rawId ?? '') || !model) return d.t(admin.locale, 'vehicles.admin.usage');
      const r = await this.execute(id, { action: 'vehicles.give', owner: kind === 'give' ? 'player' : 'org', id: Number(rawId), model });
      return r.message ?? d.t(admin.locale, r.ok ? 'vehicles.admin.done' : 'vehicles.admin.failed');
    },
  };
}
export type AdminVehicles = ReturnType<typeof createAdminVehicles>;
