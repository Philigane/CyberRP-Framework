import { describe, expect, it, vi } from 'vitest';
import type { Db } from '../../src/db/db';
import dropPoints from '../../src/money/drop-points.json';
import { createMachineRegistry } from '../../src/money/machines';
import { machineFeedItemSchema } from '../../src/money/schemas';
import { bankResult } from '../../src/rpc/admin-schemas';

type Row = Record<string, unknown>;

function setup(rows: Row[] = [], log = vi.fn()) {
  const executed: { sql: string; params: unknown[] }[] = [];
  const db: Db = {
    async query<T>() { return rows as T[]; },
    async execute(sql, params = []) { executed.push({ sql, params }); return { affectedRows: 1, insertId: 42 }; },
    async transaction(fn) { return fn(db); },
  };
  let next = 100;
  const spawn = vi.fn((_m: string, _p: unknown, _y: number, _d: number): number | undefined => next++);
  const despawn = vi.fn();
  const reg = createMachineRegistry({ db, spawn, despawn, log });
  return { reg, spawn, despawn, executed };
}

const key = (p: { x: number; y: number; z: number }) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;

describe('machine registry', () => {
  it('registers an existing computer as a device row with its organization and rounded key', async () => {
    const { reg, executed, spawn } = setup();
    await reg.load();
    const machine = await reg.setDevice({ x: 1.234, y: 2, z: 3 }, { role: 'org', organizationId: 2 }, 9);
    expect(machine).toMatchObject({ id: 'device:1.23,2.00,3.00', source: 'device', role: 'org', organizationId: 2 });
    expect(executed[0].sql).toContain('organization_id');
    expect(executed[0].params).toEqual(['device', '1.23,2.00,3.00', 'org', 2, null, 1.234, 2, 3, 9]);
    await reg.setDevice({ x: 1.234, y: 2, z: 3 }, { role: 'agency' }, 9);
    expect(reg.all().filter(m => m.source === 'device')).toHaveLength(1);
    expect(reg.get(machine.id)?.organizationId).toBeNull();
    await expect(reg.setDevice({ x: 4, y: 5, z: 6 }, { role: 'org' }, 9)).rejects.toThrow(/organization/);
    await expect(reg.setDevice({ x: 4, y: 5, z: 6 }, { role: 'garage' }, 9)).rejects.toThrow(/garage/);
    expect(executed).toHaveLength(2);
    const garage = await reg.setDevice({ x: 7, y: 8, z: 9 }, { role: 'garage', garageId: 4 }, 9);
    expect(garage).toMatchObject({ role: 'garage', garageId: 4, organizationId: null });
    expect(executed[2].params).toEqual(['device', '7.00,8.00,9.00', 'garage', null, 4, 7, 8, 9, 9]);
    expect(spawn).not.toHaveBeenCalled();
  });
  it('loads org and agency world devices by rounded position without spawning', async () => {
    const { reg, spawn, despawn } = setup([
      { id: 7, source: 'device', role: 'org', organization_id: 2, enabled: 1, model: null,
        x: '1.234', y: '2.345', z: '3.456', yaw: '90', dimension: 0 },
      { id: 8, source: 'device', role: 'agency', organization_id: null, enabled: 0, model: null,
        x: 4, y: 5, z: 6, yaw: 0, dimension: 1 },
    ]);
    await reg.load();
    expect(reg.get('device:1.23,2.35,3.46')).toMatchObject({ source: 'device', role: 'org', organizationId: 2, x: 1.234 });
    expect(reg.get('device:4.00,5.00,6.00')).toMatchObject({ source: 'device', role: 'agency', enabled: false, dimension: 1 });
    expect(reg.near({ x: 1, y: 2, z: 3 }, 2, 0).map(m => m.id)).toContain('device:1.23,2.35,3.46');
    await reg.load();
    reg.clear();
    expect(reg.all().filter(m => m.source === 'device')).toHaveLength(2);
    expect(spawn).not.toHaveBeenCalled();
    expect(despawn).not.toHaveBeenCalled();
  });

  it('ignores and logs an org machine with no organization', async () => {
    const log = vi.fn();
    const { reg } = setup([{ id: 9, source: 'device', role: 'org', organization_id: null,
      enabled: 1, model: null, x: 1, y: 2, z: 3, yaw: 0, dimension: 0 }], log);
    await reg.load();
    expect(reg.all().filter(m => m.role === 'org')).toEqual([]);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/row 9.*organization/));
  });

  it.each(['org', 'agency', 'garage'])('accepts a device %s in the shared feed contract', role => {
    expect(machineFeedItemSchema.safeParse({ id: 'device:1.00,2.00,3.00', source: 'device',
      x: 1, y: 2, z: 3, yaw: 0, model: '', mine: false, view: { screen: 'idle', role } }).success).toBe(true);
    expect(bankResult.safeParse({ ok: true, machines: [{ id: 'device:1.00,2.00,3.00', source: 'device',
      role, enabled: true, model: '', x: 1, y: 2, z: 3, dimension: 0, distance: null }] }).success).toBe(true);
  });

  it('requires terminal roles to use existing devices, never placed objects', async () => {
    const { reg, executed, spawn } = setup();
    await reg.load();
    for (const role of ['org', 'agency', 'garage'] as const) {
      await expect(reg.place(role, 'computer.ent', { x: 1, y: 2, z: 3 }, 0, 0, 9)).rejects.toThrow(/device/);
      await expect(reg.setDropPoint('dp:0', { role }, 9)).rejects.toThrow(/device/);
    }
    expect(executed).toEqual([]);
    expect(spawn).not.toHaveBeenCalled();
  });
  it('has 103 enabled ATM drop points by default and spawns nothing', async () => {
    const { reg, spawn } = setup();
    await reg.load();
    const dp = reg.all().filter(m => m.id.startsWith('dp:'));
    expect(dp).toHaveLength(103);
    expect(dp.every(m => m.enabled && m.role === 'atm' && m.source === 'drop_point')).toBe(true);
    expect(reg.get('dp:0')).toMatchObject({ x: dropPoints[0].x, y: dropPoints[0].y, yaw: dropPoints[0].yaw });
    expect(spawn).not.toHaveBeenCalled();
  });

  it('a row with enabled=0 disables a drop point and role=counter transforms another', async () => {
    const { reg } = setup([
      { id: 1, source: 'drop_point', drop_point_key: key(dropPoints[3]), role: 'atm', enabled: 0, model: null, x: 0, y: 0, z: 0, yaw: 0, dimension: 0 },
      { id: 2, source: 'drop_point', drop_point_key: key(dropPoints[5]), role: 'counter', enabled: 1, model: null, x: 0, y: 0, z: 0, yaw: 0, dimension: 0 },
    ]);
    await reg.load();
    expect(reg.get('dp:3')?.enabled).toBe(false);
    expect(reg.get('dp:5')).toMatchObject({ role: 'counter', enabled: true });
    expect(reg.get('dp:4')).toMatchObject({ role: 'atm', enabled: true });
  });

  it('placed rows are neither spawned nor listed at load, and are logged once', async () => {
    const log = vi.fn();
    const { reg, spawn } = setup([
      { id: 7, source: 'placed', drop_point_key: null, role: 'counter', enabled: 1, model: 'a.ent', x: 1, y: 2, z: 3, yaw: 90, dimension: 0 },
      { id: 8, source: 'placed', drop_point_key: null, role: 'atm', enabled: 1, model: 'a.ent', x: 1, y: 2, z: 3, yaw: 90, dimension: 0 },
    ], log);
    await reg.load();
    expect(spawn).not.toHaveBeenCalled();
    expect(reg.get('pl:7')).toBeUndefined();
    expect(reg.all().some(m => m.source === 'placed')).toBe(false);
    expect(reg.near({ x: 1, y: 2, z: 3 }, 5, 0).some(m => m.source === 'placed')).toBe(false);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('2 placed'));
  });

  it('setDropPoint persists a disabled point and drops the row when back to default', async () => {
    const { reg, executed } = setup();
    await reg.load();
    await reg.setDropPoint('dp:2', { enabled: false }, 9);
    expect(reg.get('dp:2')?.enabled).toBe(false);
    expect(executed[0].sql).toContain('INSERT INTO bank_machines');
    expect(executed[0].params).toContain(9);
    await reg.setDropPoint('dp:2', { enabled: true }, 9);
    expect(executed[1].sql).toContain('DELETE FROM bank_machines');
    await expect(reg.setDropPoint('nope', { enabled: false }, 9)).rejects.toThrow();
  });

  it('place inserts, spawns and returns pl:<id>', async () => {
    const { reg, spawn, executed } = setup();
    await reg.load();
    const m = await reg.place('counter', 'x.ent', { x: 5, y: 6, z: 7 }, 10, 0, 3);
    expect(m).toMatchObject({ id: 'pl:42', source: 'placed', role: 'counter', objectId: 100 });
    expect(executed[0].sql).toContain('INSERT INTO bank_machines');
    expect(spawn).toHaveBeenCalledWith('x.ent', { x: 5, y: 6, z: 7 }, 10, 0);
    expect(reg.get('pl:42')).toBe(m);
  });

  it('setModel respawns and remove despawns', async () => {
    const { reg, spawn, despawn } = setup();
    await reg.load();
    await reg.place('atm', 'x.ent', { x: 0, y: 0, z: 0 }, 0, 0, 3);
    await reg.setModel('pl:42', 'y.ent');
    expect(despawn).toHaveBeenCalledWith(100);
    expect(spawn).toHaveBeenLastCalledWith('y.ent', { x: 0, y: 0, z: 0 }, 0, 0);
    expect(reg.get('pl:42')).toMatchObject({ model: 'y.ent', objectId: 101 });
    await reg.remove('pl:42');
    expect(despawn).toHaveBeenLastCalledWith(101);
    expect(reg.get('pl:42')).toBeUndefined();
    await expect(reg.remove('dp:1')).rejects.toThrow();
  });

  it('near filters by radius, dimension and enabled', async () => {
    const { reg } = setup();
    await reg.load();
    const p = dropPoints[0];
    expect(reg.near(p, 1, 0).map(m => m.id)).toContain('dp:0');
    expect(reg.near(p, 1, 1)).toEqual([]);
    expect(reg.near({ x: p.x + 500, y: p.y, z: p.z }, 1, 0).map(m => m.id)).not.toContain('dp:0');
    await reg.setDropPoint('dp:0', { enabled: false }, 1);
    expect(reg.near(p, 1, 0).map(m => m.id)).not.toContain('dp:0');
  });
});

it('loads a garage device with its garageId without spawning', async () => {
  const { reg, spawn } = setup([{ id: 10, source: 'device', role: 'garage', garage_id: 3,
    organization_id: null, enabled: 1, model: null, x: 1, y: 2, z: 3, yaw: 0, dimension: 0 }]);
  await reg.load();
  expect(reg.get('device:1.00,2.00,3.00')).toMatchObject({ role: 'garage', garageId: 3 });
  expect(spawn).not.toHaveBeenCalled();
});
