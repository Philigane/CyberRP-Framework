import { describe, expect, it } from 'vitest';
import type { Pose } from '../../../shared/vehicles';
import type { Machine } from '../../src/money/machines';
import { createGarageSessions } from '../../src/vehicles/garage-session';
import { harness, pose } from './harness';

const MID = 'device:g';
async function setup(kind: 'public' | 'private' = 'public', owner: { kind: 'character' | 'organization'; id: number } | null = null, fees = { storeFee: 0, retrieveFee: 0 }) {
  const h = await harness();
  h.money.adopt({ id: 21, number: 'personal-1', kind: 'personal', label: null, balance: 1000, holders: [1], closed: false });
  const garage = await h.vehicles.saveGarage({ name: 'Garage Kabuki', kind, owner, capacity: 4, machineId: null, spawn: { ...pose, x: 3 } });
  const machine: Machine = { id: MID, source: 'device', role: 'garage', garageId: garage.id, enabled: true, model: '', x: 0, y: 0, z: 1, yaw: 0, dimension: 0 };
  let now = 1000;
  const located: Pose[] = [];
  const blocked = { spawn: false };
  const sessions = createGarageSessions({
    vehicles: h.vehicles,
    world: {
      poseOf: plate => { const v = h.vehicles.get(plate); return v?.location === 'world' ? v.pose ?? undefined : undefined; },
      occupied: () => false, nearest: () => (blocked.spawn ? h.vehicles.all()[0] : undefined),
    },
    jobs: h.jobs, money: h.money, machines: { get: id => (id === MID ? machine : undefined) },
    i18n: { t: (_l, key, vars) => (vars ? `${key}:${JSON.stringify(vars)}` : key) },
    config: { useRange: 3, idleSeconds: 60, scanMs: 500, storeRange: 15, chipFee: 100, relockFee: 500, ...fees, orgAutoChip: true },
    now: () => now,
    playerInfo: id => ({ characterId: id, name: `P${id}`, locale: 'fr', position: { x: 0, y: 0, z: 1 }, dimension: 0, cash: 0 }),
    locate: (_id, p) => located.push(p),
    log: h.log,
  });
  let seq = 0;
  const settle = async () => { for (let i = 0; i < 50 && sessions.busy(MID); i++) await new Promise(r => setTimeout(r, 0)); };
  const press = async (button: string, player = 1) => { sessions.press(player, MID, button as never, ++seq); await settle(); };
  const open = async (player = 1) => { await press('start', player); now += 600; sessions.tick(); await settle(); };
  const screen = () => sessions.view(MID).view as { terminal: Record<string, unknown> & { rows?: { text: string; sub: string; actions: { id: string }[] }[] } };
  const back = () => { now += 4000; sessions.tick(); };
  return { ...h, garage, sessions, press, open, screen, back, located, blocked };
}

describe('garage terminal', () => {
  it('stores a nearby vehicle, then takes it out on the spawn point', async () => {
    const h = await setup(); const v = await h.give();
    await h.open();
    await h.press('ttab:store');
    expect(h.screen().terminal.rows).toEqual([expect.objectContaining({ text: `car · ${v.plate}`, actions: [expect.objectContaining({ id: 'in' })] })]);
    await h.press('trow:0:in');
    expect(h.screen().terminal).toMatchObject({ kind: 'result', ok: true });
    expect(h.vehicles.get(v.plate)).toMatchObject({ location: 'garage', garageId: h.garage.id });
    h.back();
    await h.press('ttab:retrieve');
    await h.press('trow:0:out');
    expect(h.vehicles.get(v.plate)).toMatchObject({ location: 'world', pose: expect.objectContaining({ x: 3 }) });
  });

  it('refuses a private garage to someone else', async () => {
    const h = await setup('private', { kind: 'character', id: 2 });
    await h.open();
    expect(h.screen().terminal).toMatchObject({ kind: 'result', ok: false, text: 'vehicles.terminal.denied' });
  });

  it('tells an off-duty company member to go on duty before using the company garage', async () => {
    const h = await setup('private', { kind: 'organization', id: 2 });
    await h.jobs.join(2, 1);
    await h.open();
    expect(h.screen().terminal).toMatchObject({ kind: 'result', ok: false, text: 'vehicles.terminal.denied', detail: 'vehicles.terminal.offDuty' });
    h.back(); h.jobs.setDuty(1, 2, true);
    await h.open();
    expect(h.screen().terminal).not.toMatchObject({ kind: 'result' });
  });

  it('charges the lock change, refuses a second chip, and locates a vehicle outside', async () => {
    const h = await setup(); const v = await h.give();
    await h.open();
    await h.press('ttab:chips');
    await h.press('trow:0:chip');
    expect(h.screen().terminal).toMatchObject({ kind: 'confirm', detail: 'vehicles.terminal.fee:{"amount":"100"}' });
    await h.press('confirm');
    expect(h.screen().terminal).toMatchObject({ kind: 'result', ok: false, text: 'vehicles.refusal.duplicate' });
    expect(h.money.byNumber('personal-1')!.balance).toBe(1000);
    h.back();
    await h.press('trow:0:relock'); await h.press('confirm');
    expect(h.screen().terminal).toMatchObject({ kind: 'result', ok: true });
    expect(h.money.byNumber('personal-1')!.balance).toBe(500);
    h.back();
    await h.press('ttab:mine'); await h.press('trow:0:locate');
    expect(h.located).toEqual([expect.objectContaining({ x: pose.x, y: pose.y })]);
  });

  it('ignores a second player while the terminal is in use', async () => {
    const h = await setup(); await h.give();
    await h.open();
    await h.press('ttab:store', 2);
    expect(h.screen().terminal).toMatchObject({ kind: 'list', heading: 'vehicles.terminal.tab.retrieve' });
  });

  it('lists only vehicles near the spawn point for storing', async () => {
    const h = await setup();
    await h.vehicles.give({ owner: { kind: 'character', id: 1 }, model: 'car', appearance: '', pose: { ...pose, x: 30 } });
    await h.open(); await h.press('ttab:store');
    expect(h.screen().terminal).toMatchObject({ kind: 'list', rows: [] });
  });

  it('takes a vehicle out once on a double press, and refuses an occupied spawn point', async () => {
    const h = await setup(); const v = await h.give();
    await h.vehicles.setLocation(v.plate, { location: 'garage', garageId: h.garage.id, pose });
    await h.open();
    h.blocked.spawn = true;
    await h.press('trow:0:out');
    expect(h.screen().terminal).toMatchObject({ kind: 'result', ok: false, text: 'vehicles.refusal.busy' });
    h.blocked.spawn = false; h.back();
    h.sessions.press(1, MID, 'trow:0:out', 900); h.sessions.press(1, MID, 'trow:0:out', 901);
    await h.press('noop');
    expect(h.vehicles.all().filter(x => x.location === 'world')).toHaveLength(1);
  });

  it('refuses a fee from an empty account and moves nothing', async () => {
    const h = await setup('public', null, { storeFee: 5000, retrieveFee: 0 }); const v = await h.give();
    await h.open(); await h.press('ttab:store'); await h.press('trow:0:in');
    expect(h.screen().terminal).toMatchObject({ kind: 'result', ok: false, text: 'vehicles.refusal.funds' });
    expect(h.vehicles.get(v.plate)!.location).toBe('world');
    expect(h.money.byNumber('personal-1')!.balance).toBe(1000);
  });
});
