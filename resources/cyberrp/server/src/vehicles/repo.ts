import type { Chip, CoOwner, Garage, OwnedVehicle, Pose, VehicleLocation, VehicleOwner } from '../../../shared/vehicles';
import type { Db } from '../db/db';
import type { Stmt } from '../money/repo';

export const sql = (statement: string, ...params: unknown[]): Stmt => ({ sql: statement, params });
type Row = Record<string, unknown>;
const nullableNumber = (value: unknown) => value == null ? null : Number(value);
const timestamp = (value: unknown) => value instanceof Date ? value.getTime() : new Date(String(value)).getTime();
const json = (value: unknown): unknown => typeof value === 'string' ? JSON.parse(value) : value ?? null;
const pose = (r: Row): Pose => ({ x: Number(r.x), y: Number(r.y), z: Number(r.z), yaw: Number(r.yaw), dimension: Number(r.dimension) });
const owner = (r: Row): VehicleOwner => ({ kind: r.owner_kind as VehicleOwner['kind'], id: Number(r.owner_id) });

export async function loadVehicles(db: Db) {
  const [rows, coOwners, chips, garages, characters] = await Promise.all([
    db.query<Row>('SELECT * FROM vehicles ORDER BY id'),
    db.query<Row>('SELECT * FROM vehicle_co_owners ORDER BY vehicle_id, character_id'),
    db.query<Row>('SELECT * FROM vehicle_chips ORDER BY serial'),
    db.query<Row>('SELECT * FROM garages ORDER BY id'),
    db.query<Row>('SELECT id, firstname, lastname FROM characters WHERE deleted_at IS NULL'),
  ]);
  return {
    vehicles: rows.map((r): OwnedVehicle => ({ id: Number(r.id), plate: String(r.plate), model: String(r.model), appearance: String(r.appearance),
      owner: owner(r), location: r.location as VehicleLocation, garageId: nullableNumber(r.garage_id), pose: pose(r),
      locked: !!r.locked, lockVersion: Number(r.lock_version), minRank: Number(r.min_rank), customization: json(r.customization),
      lastDriver: r.last_driver_character_id == null ? null : { characterId: Number(r.last_driver_character_id), chip: r.last_driver_chip == null ? null : String(r.last_driver_chip) },
      createdAt: timestamp(r.created_at) })),
    coOwners: coOwners.map((r): CoOwner & { vehicleId: number } => ({ vehicleId: Number(r.vehicle_id), characterId: Number(r.character_id),
      registeredName: String(r.registered_name), origin: r.origin as CoOwner['origin'], trace: json(r.trace), addedAt: timestamp(r.added_at) })),
    chips: chips.map((r): Chip => ({ serial: String(r.serial), vehicleId: Number(r.vehicle_id), lockVersion: Number(r.lock_version),
      issuedTo: nullableNumber(r.issued_to_character_id), origin: r.origin as Chip['origin'], issuedAt: timestamp(r.issued_at),
      revokedAt: r.revoked_at == null ? null : timestamp(r.revoked_at) })),
    garages: garages.map((r): Garage => ({ id: Number(r.id), name: String(r.name), kind: r.kind as Garage['kind'],
      owner: r.owner_id == null ? null : owner(r), capacity: Number(r.capacity), machineId: nullableNumber(r.machine_id), spawn: pose(r) })),
    names: new Map(characters.map(r => [Number(r.id), `${r.firstname ?? ''} ${r.lastname ?? ''}`.trim()])),
  };
}

export function vehicleSql(v: OwnedVehicle): Stmt {
  return sql(`INSERT INTO vehicles (id, plate, model, appearance, owner_kind, owner_id, location, garage_id,
    x, y, z, yaw, dimension, locked, lock_version, min_rank, customization, last_driver_character_id, last_driver_chip, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE owner_kind = VALUES(owner_kind), owner_id = VALUES(owner_id), location = VALUES(location),
    garage_id = VALUES(garage_id), x = VALUES(x), y = VALUES(y), z = VALUES(z), yaw = VALUES(yaw), dimension = VALUES(dimension),
    locked = VALUES(locked), lock_version = VALUES(lock_version), min_rank = VALUES(min_rank), customization = VALUES(customization),
    last_driver_character_id = VALUES(last_driver_character_id), last_driver_chip = VALUES(last_driver_chip)`,
  v.id, v.plate, v.model, v.appearance, v.owner.kind, v.owner.id, v.location, v.garageId,
  v.pose.x, v.pose.y, v.pose.z, v.pose.yaw, v.pose.dimension, Number(v.locked), v.lockVersion, v.minRank,
  v.customization === null ? null : JSON.stringify(v.customization), v.lastDriver?.characterId ?? null, v.lastDriver?.chip ?? null, new Date(v.createdAt));
}
export function garageSql(g: Garage): Stmt {
  return sql(`INSERT INTO garages (id, name, kind, owner_kind, owner_id, capacity, machine_id, x, y, z, yaw, dimension)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), kind = VALUES(kind),
    owner_kind = VALUES(owner_kind), owner_id = VALUES(owner_id), capacity = VALUES(capacity), machine_id = VALUES(machine_id),
    x = VALUES(x), y = VALUES(y), z = VALUES(z), yaw = VALUES(yaw), dimension = VALUES(dimension)`,
  g.id, g.name, g.kind, g.owner?.kind ?? null, g.owner?.id ?? null, g.capacity, g.machineId,
  g.spawn.x, g.spawn.y, g.spawn.z, g.spawn.yaw, g.spawn.dimension);
}
