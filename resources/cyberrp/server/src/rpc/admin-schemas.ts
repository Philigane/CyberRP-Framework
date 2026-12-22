import { z } from 'zod';
import { adminRefusals, announcementMaxLength, healthActions, maximumGive, placeNameMaxLength, weatherStates } from '../../../shared/admin-tools';
import { itpCameraRanges } from '../../../shared/itp-settings';

const scope = z.enum(['server', 'local']);
const playerId = z.number().int().positive();
const catalogId = z.string().max(128);
const weather = z.enum(weatherStates);
const setting = z.enum(['time', 'weather']);
export const positionSchema = z.object({ x: z.number(), y: z.number(), z: z.number() });
export const vehicleArrival = z.object({ netId: playerId, mount: z.boolean() });
export const vehiclePose = positionSchema.extend({ yaw: z.number() });
export const localVehicle = z.object({
  characterId: playerId, model: catalogId, appearance: catalogId, pose: vehiclePose,
});
export const vehicleCheck = z.object({
  characterId: playerId,
  list: z.array(z.object({ id: catalogId, appearance: catalogId })),
  from: z.number().int().nonnegative(),
});
const clock = z.object({ at: z.number(), minute: z.number().int().min(0).max(1439) });
export const weatherRequest = z.object({ scope, weather });
export const weatherResult = z.object({ accepted: z.boolean(), active: z.string() });
export const worldUpdate = z.object({ scope, sync: z.boolean().optional(), clock: clock.optional(), weather: weather.optional(), reset: setting.optional() });

export const worldKind = z.enum(['bag', 'vehicle', 'prop']);
export const worldEntityView = z.object({
  id: z.number().int().positive(), kind: worldKind, label: z.string(), distance: z.number(),
  createdBy: z.string().nullable(), createdAt: z.number(),
});
export const adminPlayer = z.object({
  id: playerId, nickname: z.string(), self: z.boolean(), ping: z.number(),
  character: z.object({ name: z.string(), id: playerId, accountId: playerId }).optional(),
});
export const peopleQuery = z.object({
  query: z.string().max(64), kinds: z.array(z.enum(['character', 'player', 'organization'])).min(1),
});
export const personView = z.object({
  kind: z.enum(['character', 'player', 'organization']), id: z.number().int().positive(), name: z.string(),
  online: z.boolean().optional(), accountId: z.number().int().positive().optional(),
});
export const announceAction = z.discriminatedUnion('scope', [
  z.object({ scope: z.literal('server'), text: z.string().max(announcementMaxLength * 2) }),
  z.object({ scope: z.literal('player'), playerId, text: z.string().max(announcementMaxLength * 2), warning: z.boolean().optional() }),
]);
export const announcementSchema = z.object({
  scope: z.enum(['server', 'player']), text: z.string().min(1).max(announcementMaxLength), from: z.string().max(64), warning: z.boolean().optional(),
});
export const placesAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({ action: z.literal('save'), name: z.string().max(placeNameMaxLength * 2) }),
  z.object({ action: z.literal('remove'), id: playerId }),
]);
export const placesResult = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), places: z.array(z.object({
    id: playerId, name: z.string(), position: positionSchema, author: z.string(),
  })) }),
  z.object({ ok: z.literal(false), reason: z.enum(adminRefusals) }),
]);
export const giveInput = z.object({
  item: catalogId, quantity: z.number().int().min(1).max(maximumGive), characterId: playerId,
});
const healthAction = z.enum(healthActions);
export const healthRequest = z.object({ action: healthAction, characterId: playerId });
export const toolAction = z.discriminatedUnion('action', [
  z.object({ action: healthAction }),
  giveInput.extend({ action: z.literal('give'), playerId, characterId: playerId.optional() }),
  z.object({ action: z.literal('vehicle'), model: catalogId }),
  z.object({ action: z.literal('teleportPlayer'), playerId, characterId: playerId }),
  z.object({ action: z.literal('teleportLocation'), location: catalogId }),
  z.object({ action: z.literal('time'), scope, hours: z.number().int().min(0).max(23), minutes: z.number().int().min(0).max(59) }),
  z.object({ action: z.literal('weather'), scope, weather }),
  z.object({ action: z.literal('reset'), setting }),
]);

const camera = (key: keyof typeof itpCameraRanges) => z.number().min(itpCameraRanges[key].min).max(itpCameraRanges[key].max);
export const itpSettingsSchema = z.object({
  x: camera('x'), y: camera('y'), z: camera('z'), fov: camera('fov'),
  scannerFpp: z.boolean(), lootAssist: z.boolean(), sceneTpp: z.boolean(), interactionTpp: z.boolean(),
  elevatorTpp: z.boolean(), alertTpp: z.boolean(), cameraMotion: z.boolean(), headLook: z.boolean(), idleBreakAnim: z.boolean(),
});

const machineId = z.string().regex(/^(dp|pl):\d+$/);
const bankRole = z.enum(['atm', 'counter']);
const bankNumber = z.string().regex(/^MB-\d{4}-\d{4}$/);
const bankHolders = z.array(z.number().int().positive()).max(50);
export const bankAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('bank.machines.list') }),
  z.object({ action: z.literal('bank.machines.teleport'), id: machineId }),
  z.object({ action: z.literal('bank.machines.dropPoint'), id: machineId, enabled: z.boolean().optional(), role: bankRole.optional() }),
  // Dormant until the placing lot: placed machines are not loaded, so these two always answer notFound.
  z.object({ action: z.literal('bank.machines.model'), id: machineId, model: z.string().max(260) }),
  z.object({ action: z.literal('bank.machines.remove'), id: machineId }),
  z.object({ action: z.literal('bank.accounts.find'), query: z.string().max(128) }),
  z.object({ action: z.literal('bank.accounts.adjust'), number: bankNumber, amount: z.number().int(), reason: z.string().max(500) }),
  z.object({ action: z.literal('bank.accounts.history'), number: bankNumber, offset: z.number().int().min(0) }),
  z.object({ action: z.literal('bank.characters.find'), query: z.string().max(128) }),
  z.object({ action: z.literal('bank.company.open'), label: z.string().max(64), holders: bankHolders }),
  z.object({ action: z.literal('bank.company.holders'), number: bankNumber, holders: bankHolders }),
  z.object({ action: z.literal('bank.company.close'), number: bankNumber, reason: z.string().max(500) }),
]);
const jobsId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const jobsGrades = z.array(z.object({
  rank: z.number().int().min(0).max(20), name: z.string().min(1).max(64), salary: z.number().int().min(0).max(1_000_000),
  rights: z.array(z.string().max(16)).max(16),
})).min(1).max(21);
export const jobsAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('jobs.orgs.list') }),
  z.object({ action: z.literal('jobs.orgs.create'), kind: z.enum(['company', 'free', 'faction']), name: z.string().max(64), authority: z.boolean(), grades: jobsGrades }),
  z.object({ action: z.literal('jobs.orgs.close'), orgId: jobsId }),
  z.object({ action: z.literal('jobs.grades.set'), orgId: jobsId, grades: jobsGrades }),
  z.object({ action: z.literal('jobs.members.list'), orgId: jobsId }),
  z.object({ action: z.literal('jobs.members.add'), orgId: jobsId, characterId: jobsId }),
  z.object({ action: z.literal('jobs.members.rank'), orgId: jobsId, characterId: jobsId, rank: z.number().int().min(0).max(20) }),
  z.object({ action: z.literal('jobs.members.remove'), orgId: jobsId, characterId: jobsId }),
  z.object({ action: z.literal('jobs.members.boss'), orgId: jobsId, characterId: jobsId }),
  z.object({ action: z.literal('jobs.terminals.list') }),
  z.object({ action: z.literal('jobs.terminals.make'), role: z.enum(['org', 'agency']), orgId: jobsId.optional(),
    position: z.object({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() }) }),
  z.object({ action: z.literal('jobs.terminals.remove'), id: z.string().min(1).max(64) }),
  z.object({ action: z.literal('jobs.bills.list'), orgId: jobsId.optional(), characterId: jobsId.optional() }),
  z.object({ action: z.literal('jobs.bills.cancel'), billId: jobsId }),
]);
const jobsGradeView = z.object({ rank: z.number(), name: z.string(), salary: z.number(), rights: z.array(z.string()) });
export const jobsResult = z.object({
  ok: z.boolean(), reason: z.string().optional(), message: z.string().optional(), orgId: z.number().optional(),
  orgs: z.array(z.object({
    id: z.number(), kind: z.enum(['company', 'free', 'faction']), name: z.string(), authority: z.boolean(),
    accountNumber: z.string().nullable(), balance: z.number().nullable(), closed: z.boolean(), members: z.number(), grades: z.array(jobsGradeView),
  })).optional(),
  members: z.array(z.object({ characterId: z.number(), name: z.string(), rank: z.number(), online: z.boolean(), onDuty: z.boolean() })).optional(),
  terminals: z.array(z.object({
    id: z.string(), role: z.enum(['org', 'agency']), orgId: z.number().nullable(), orgName: z.string().nullable(),
    x: z.number(), y: z.number(), z: z.number(), distance: z.number().nullable(),
  })).optional(),
  bills: z.array(z.object({
    id: z.number(), org: z.string(), debtor: z.string(), kind: z.enum(['invoice', 'fine']), amount: z.number(), reason: z.string(), state: z.string(), at: z.string(),
  })).optional(),
});
export const bankResult = z.object({
  ok: z.boolean(), reason: z.string().optional(), message: z.string().optional(),
  machines: z.array(z.object({
    id: z.string(), source: z.enum(['drop_point', 'placed', 'device']), role: z.enum(['atm', 'counter', 'org', 'agency', 'garage']), enabled: z.boolean(), model: z.string(),
    x: z.number(), y: z.number(), z: z.number(), dimension: z.number(), distance: z.number().nullable(),
  })).optional(),
  accounts: z.array(z.object({
    number: z.string(), kind: z.enum(['personal', 'company']), label: z.string().nullable(), balance: z.number(),
    closed: z.boolean(), holders: z.array(z.object({ id: z.number(), name: z.string() })),
  })).optional(),
  history: z.array(z.object({
    id: z.number(), at: z.string(), kind: z.string(), amount: z.number(), balanceAfter: z.number(),
    counterpart: z.string().nullable(), reason: z.string().nullable(),
  })).optional(),
  characters: z.array(z.object({ id: z.number(), name: z.string() })).optional(),
  more: z.boolean().optional(), number: z.string().optional(), balance: z.number().optional(),
});

const plate = z.string().min(1).max(16);
const vehId = z.number().int().positive();
const ownerRef = z.object({ kind: z.enum(['character', 'organization']), id: vehId });
const pos3 = z.object({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() });
export const vehiclesAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('vehicles.search'), query: z.string().max(64) }),
  z.object({ action: z.literal('vehicles.card'), plate }),
  z.object({ action: z.literal('vehicles.give'), owner: z.enum(['player', 'org']), id: vehId, model: z.string().min(1).max(128) }),
  z.object({ action: z.literal('vehicles.move'), plate, to: z.enum(['garage', 'impound', 'repair', 'here']), garageId: vehId.optional() }),
  z.object({ action: z.literal('vehicles.lock'), plate, locked: z.boolean() }),
  z.object({ action: z.literal('vehicles.goto'), plate }),
  z.object({ action: z.literal('vehicles.remove'), plate }),
  z.object({ action: z.literal('vehicles.coOwners.add'), plate, characterId: vehId, registeredName: z.string().max(64) }),
  z.object({ action: z.literal('vehicles.coOwners.remove'), plate, characterId: vehId }),
  z.object({ action: z.literal('vehicles.chips.revoke'), serial: z.string().min(1).max(16) }),
  z.object({ action: z.literal('vehicles.chips.relock'), plate }),
  z.object({ action: z.literal('vehicles.chips.give'), plate, playerId: vehId }),
  z.object({ action: z.literal('vehicles.garages.list') }),
  z.object({ action: z.literal('vehicles.garages.save'), id: vehId.optional(), name: z.string().max(64), kind: z.enum(['public', 'private']),
    owner: ownerRef.nullable(), capacity: z.number().int().min(0).max(500), spawnHere: z.boolean(), computer: pos3.optional() }),
  z.object({ action: z.literal('vehicles.garages.remove'), id: vehId }),
]);
const vehicleRow = z.object({ plate: z.string(), model: z.string(), location: z.string(), owner: z.string() });
export const vehiclesResult = z.object({
  ok: z.boolean(), reason: z.string().optional(), message: z.string().optional(), plate: z.string().optional(),
  vehicles: z.array(vehicleRow).optional(),
  card: vehicleRow.extend({
    garage: z.string().nullable(), locked: z.boolean(), minRank: z.number(), lastDriver: z.string().nullable(),
    coOwners: z.array(z.object({ characterId: z.number(), name: z.string(), registeredName: z.string(), origin: z.string(), trace: z.string() })),
    chips: z.array(z.object({ serial: z.string(), issuedTo: z.string().nullable(), origin: z.string(), valid: z.boolean() })),
  }).optional(),
  garages: z.array(z.object({
    id: z.number(), name: z.string(), kind: z.enum(['public', 'private']), owner: ownerRef.nullable(), ownerName: z.string().nullable(),
    capacity: z.number(), stored: z.number(), terminals: z.number(), distance: z.number().nullable(),
  })).optional(),
});
