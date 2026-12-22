import type { MachineRole } from '../../../shared/money';
import type { Db } from '../db/db';
import dropPoints from './drop-points.json';

export type Machine = {
  id: string;
  source: 'drop_point' | 'placed' | 'device';
  role: MachineRole;
  organizationId?: number | null;
  garageId?: number | null;
  enabled: boolean;
  model: string;
  x: number; y: number; z: number; yaw: number;
  dimension: number;
  /** Server object of a placed machine; drop points and devices are native world objects and have none. */
  objectId?: number;
};

export type Pos = { x: number; y: number; z: number };

export interface MachineDeps {
  db: Db;
  spawn(model: string, pos: Pos, yaw: number, dimension: number): number | undefined;
  despawn(objectId: number): void;
  log: (message: string, error?: unknown) => void;
}

export const DROP_POINT_MODEL = 'base\\gameplay\\devices\\drop_points\\drop_point.ent';

type Row = {
  id: number; source: string; drop_point_key: string | null; role: string; enabled: number | boolean;
  organization_id: number | null;
  garage_id: number | null;
  model: string | null; x: number | string; y: number | string; z: number | string; yaw: number | string; dimension: number;
};

/** A drop point is identified by its known position, so the list may grow without shifting rows. */
function dropPointKey(p: { x: number; y: number; z: number }): string {
  return `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
}

const isRole = (r: unknown): r is MachineRole => r === 'atm' || r === 'counter' || r === 'org' || r === 'agency' || r === 'garage';

export function createMachineRegistry(d: MachineDeps) {
  const machines = new Map<string, Machine>();
  const dropKeys = new Map<string, string>(); // machine id -> drop_point_key

  function reset(): void {
    machines.clear();
    dropKeys.clear();
    dropPoints.forEach((p, i) => {
      const id = `dp:${i}`;
      machines.set(id, { id, source: 'drop_point', role: 'atm', enabled: true, model: DROP_POINT_MODEL,
        x: p.x, y: p.y, z: p.z, yaw: p.yaw, dimension: 0 });
      dropKeys.set(id, dropPointKey(p));
    });
  }

  /** Dormant until the placing lot: placed rows are not loaded (see `load`), so nothing calls this yet. */
  function spawnFor(m: Machine): void {
    const objectId = d.spawn(m.model, { x: m.x, y: m.y, z: m.z }, m.yaw, m.dimension);
    if (objectId === undefined) d.log(`CyberRP: [money] machine ${m.id} could not be spawned`);
    else m.objectId = objectId;
  }

  function despawnOf(m: Machine): void {
    if (m.objectId === undefined) return;
    try { d.despawn(m.objectId); } catch (error) { d.log(`CyberRP: [money] despawn of ${m.id} failed`, error); }
    delete m.objectId;
  }

  function placed(id: string): Machine {
    const m = machines.get(id);
    if (!m) throw new Error(`Unknown machine ${id}`);
    if (m.source !== 'placed') throw new Error(`Machine ${id} is a drop point`);
    return m;
  }

  function checkModel(model: string): string {
    const trimmed = model.trim();
    if (!trimmed) throw new Error('Machine model is required');
    return trimmed;
  }

  return {
    async load(): Promise<void> {
      for (const m of machines.values()) despawnOf(m);
      reset();
      const rows = await d.db.query<Row>(
        'SELECT id, source, drop_point_key, role, organization_id, garage_id, enabled, model, x, y, z, yaw, dimension FROM bank_machines ORDER BY id');
      const byKey = new Map([...dropKeys].map(([id, key]) => [key, id]));
      let skippedPlaced = 0;
      for (const r of rows) {
        const role: MachineRole = isRole(r.role) ? r.role : 'atm';
        if (role === 'org' && (!Number.isSafeInteger(r.organization_id) || Number(r.organization_id) <= 0)) {
          d.log(`CyberRP: [money] bank_machines row ${r.id} has no valid organization_id`);
          continue;
        }
        if (r.source === 'drop_point') {
          const id = r.drop_point_key ? byKey.get(r.drop_point_key) : undefined;
          const m = id ? machines.get(id) : undefined;
          if (!m) { d.log(`CyberRP: [money] bank_machines row ${r.id} matches no known drop point`); continue; }
          m.role = role;
          m.enabled = Boolean(r.enabled);
          m.organizationId = role === 'org' ? r.organization_id : null;
          m.garageId = role === 'garage' ? r.garage_id : null;
        } else if (r.source === 'device') {
          const pos = { x: Number(r.x), y: Number(r.y), z: Number(r.z) };
          const id = `device:${dropPointKey(pos)}`;
          machines.set(id, { id, source: 'device', role, organizationId: role === 'org' ? r.organization_id : null,
            garageId: role === 'garage' ? r.garage_id : null,
            enabled: Boolean(r.enabled), model: r.model ?? '', ...pos, yaw: Number(r.yaw), dimension: r.dimension });
        } else if (r.source === 'placed') {
          // Dormant: placing machines from F7 is deferred to a later lot (nothing spawns on the client yet).
          skippedPlaced++;
        }
      }
      if (skippedPlaced > 0) d.log(`CyberRP: [money] ${skippedPlaced} placed machine row(s) skipped (placing is deferred to a later lot)`);
    },

    all: (): Machine[] => [...machines.values()],
    get: (id: string): Machine | undefined => machines.get(id),

    /** Register an existing world computer by position; never spawn an object. */
    async setDevice(pos: Pos, change: { role: 'org' | 'agency' | 'garage'; organizationId?: number; garageId?: number }, by: number): Promise<Machine> {
      if (change.role !== 'org' && change.role !== 'agency' && change.role !== 'garage') throw new Error('Invalid device role');
      if (change.role === 'garage' && (!Number.isSafeInteger(change.garageId) || Number(change.garageId) <= 0)) throw new Error('Device garage is required');
      if (!Object.values(pos).every(Number.isFinite)) throw new Error('Invalid device position');
      if (change.role === 'org' && (!Number.isSafeInteger(change.organizationId) || Number(change.organizationId) <= 0)) {
        throw new Error('Device organization is required');
      }
      const key = dropPointKey(pos);
      const organizationId = change.role === 'org' ? change.organizationId! : null;
      const garageId = change.role === 'garage' ? change.garageId! : null;
      await d.db.execute(
        `INSERT INTO bank_machines (source, drop_point_key, role, organization_id, garage_id, enabled, x, y, z, created_by)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE source = VALUES(source), role = VALUES(role), organization_id = VALUES(organization_id),
           garage_id = VALUES(garage_id), enabled = 1, x = VALUES(x), y = VALUES(y), z = VALUES(z), created_by = VALUES(created_by)`,
        ['device', key, change.role, organizationId, garageId, pos.x, pos.y, pos.z, by]);
      const m: Machine = { id: `device:${key}`, source: 'device', role: change.role, organizationId, garageId,
        enabled: true, model: '', ...pos, yaw: 0, dimension: 0 };
      machines.set(m.id, m);
      return m;
    },

    near(pos: Pos, radius: number, dimension: number): Machine[] {
      const r2 = radius * radius;
      return [...machines.values()].filter(m => m.enabled && m.dimension === dimension
        && (m.x - pos.x) ** 2 + (m.y - pos.y) ** 2 + (m.z - pos.z) ** 2 <= r2);
    },

    /** Disable a drop point (it keeps its native screen) or turn it into a counter. */
    async setDropPoint(id: string, change: { enabled?: boolean; role?: MachineRole }, by: number): Promise<void> {
      if (change.role === 'org' || change.role === 'agency' || change.role === 'garage') throw new Error('Terminal roles require a world device');
      const m = machines.get(id);
      const key = dropKeys.get(id);
      if (!m || m.source !== 'drop_point' || !key) throw new Error(`Unknown drop point ${id}`);
      if (change.role !== undefined && !isRole(change.role)) throw new Error(`Unknown role ${String(change.role)}`);
      const enabled = change.enabled ?? m.enabled;
      const role = change.role ?? m.role;
      if (enabled && role === 'atm') {
        await d.db.execute('DELETE FROM bank_machines WHERE source = ? AND drop_point_key = ?', ['drop_point', key]);
      } else {
        await d.db.execute(
          `INSERT INTO bank_machines (source, drop_point_key, role, enabled, x, y, z, yaw, dimension, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE role = VALUES(role), enabled = VALUES(enabled), created_by = VALUES(created_by)`,
          ['drop_point', key, role, enabled ? 1 : 0, m.x, m.y, m.z, m.yaw, m.dimension, by]);
      }
      m.enabled = enabled;
      m.role = role;
    },

    /** Dormant until the placing lot: placed rows are not loaded (see `load`), so nothing calls this yet. */
    async place(role: MachineRole, model: string, pos: Pos, yaw: number, dimension: number, by: number): Promise<Machine> {
      if (role === 'org' || role === 'agency' || role === 'garage') throw new Error('Terminal roles require a world device');
      if (!isRole(role)) throw new Error(`Unknown role ${String(role)}`);
      const path = checkModel(model);
      const res = await d.db.execute(
        `INSERT INTO bank_machines (source, role, enabled, model, x, y, z, yaw, dimension, created_by)
         VALUES ('placed', ?, 1, ?, ?, ?, ?, ?, ?, ?)`,
        [role, path, pos.x, pos.y, pos.z, yaw, dimension, by]);
      const m: Machine = { id: `pl:${res.insertId}`, source: 'placed', role, enabled: true, model: path,
        x: pos.x, y: pos.y, z: pos.z, yaw, dimension };
      machines.set(m.id, m);
      spawnFor(m);
      return m;
    },

    /** Dormant until the placing lot: placed rows are not loaded (see `load`), so nothing calls this yet. */
    async setModel(id: string, model: string): Promise<void> {
      const m = placed(id);
      const path = checkModel(model);
      await d.db.execute('UPDATE bank_machines SET model = ? WHERE id = ?', [path, Number(id.slice(3))]);
      despawnOf(m);
      m.model = path;
      if (m.enabled) spawnFor(m);
    },

    /** Dormant until the placing lot: placed rows are not loaded (see `load`), so nothing calls this yet. */
    async remove(id: string): Promise<void> {
      const m = placed(id);
      await d.db.execute('DELETE FROM bank_machines WHERE id = ?', [Number(id.slice(3))]);
      despawnOf(m);
      machines.delete(id);
    },

    /** Takes back a world computer made into a terminal; it shows its own screen again. */
    async removeDevice(id: string): Promise<void> {
      const m = machines.get(id);
      if (!m || m.source !== 'device') throw new Error(`Unknown terminal ${id}`);
      await d.db.execute("DELETE FROM bank_machines WHERE source = 'device' AND drop_point_key = ?", [id.slice('device:'.length)]);
      machines.delete(id);
    },

    /** Despawn every placed machine (resource stop). */
    clear(): void {
      for (const m of machines.values()) despawnOf(m);
    },
  };
}

export type MachineRegistry = ReturnType<typeof createMachineRegistry>;
