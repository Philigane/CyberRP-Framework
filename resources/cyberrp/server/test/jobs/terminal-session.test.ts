import { describe, expect, it } from 'vitest';
import type { Button } from '../../../shared/money';
import type { TerminalView } from '../../../shared/terminal';
import { createBills } from '../../src/jobs/bills';
import { createTerminalSessions, TERMINAL_RESULT_MS } from '../../src/jobs/terminal-session';
import type { Machine } from '../../src/money/machines';
import { harness } from './harness';

const ORG: Machine = { id: 'device:1', source: 'device', role: 'org', organizationId: 1, enabled: true, model: '', x: 0, y: 0, z: 0, yaw: 0, dimension: 0 };
const AGENCY: Machine = { ...ORG, id: 'device:2', role: 'agency', organizationId: null, x: 10 };
const flush = () => new Promise(r => setTimeout(r, 0));

async function setup() {
  const h = await harness();
  let now = 0, seq = 0;
  const pos = new Map<number, { x: number; y: number; z: number }>([[10, { x: 0, y: 0, z: 0 }], [20, { x: 0.5, y: 0, z: 0 }]]);
  const chars = new Map<number, number>([[10, 1], [20, 2]]);
  const bills = createBills({ db: h.db, jobs: h.jobs, money: h.money, config: h.config, now: () => new Date(now), log: h.log });
  const machines = new Map([[ORG.id, ORG], [AGENCY.id, AGENCY]]);
  const fleet = [{ plate: 'NC-0001-AA', model: 'car', location: 'garage', minRank: 0 }] as unknown as import('../../../shared/vehicles').OwnedVehicle[];
  const vehicles = {
    ofOrg: (id: number) => (id === 1 ? fleet : []),
    setMinRank: async (plate: string, rank: number) => { const v = fleet.find(x => x.plate === plate); if (v) v.minRank = rank; return { ok: true as const }; },
  };
  const ts = createTerminalSessions({
    jobs: h.jobs, bills, vehicles, money: h.money, machines: { get: id => machines.get(id) },
    i18n: { t: (_l, key, vars) => (vars ? `${key}:${JSON.stringify(vars)}` : key) },
    config: { useRange: 2, idleSeconds: 60, scanMs: 2000, salaryMax: 5000 },
    now: () => now,
    playerInfo: id => (chars.has(id) ? { characterId: chars.get(id)!, name: `P${id}`, locale: 'fr', position: pos.get(id)!, dimension: 0, cash: 0 } : undefined),
    names: async ids => new Map(ids.map(i => [i, `Perso ${i}`])),
    online: () => true,
  });
  const press = async (player: number, button: Button, machine = ORG.id) => { ts.press(player, machine, button, ++seq); await flush(); await h.jobs.drain(); await flush(); };
  const view = (machine = ORG.id) => (ts.view(machine).view as { terminal: TerminalView }).terminal;
  const advance = async (ms: number) => { now += ms; ts.tick(); await flush(); };
  async function open(player = 10, machine = ORG.id) { await press(player, 'start', machine); await advance(2000); }
  return { ...h, ts, press, view, advance, open, pos, fleet, bills, machines };
}

describe('idle terminal screens', () => {
  it('mark the agency so each viewer draws its title in their own language', async () => {
    const h = await setup();
    expect(h.view(AGENCY.id)).toMatchObject({ kind: 'idle', agency: true });
    expect(h.view(ORG.id)).not.toHaveProperty('agency');
  });
});

describe('organisation terminal sessions', () => {
  it('refuses a non-member', async () => {
    const h = await setup();
    await h.open();
    expect(h.view()).toMatchObject({ kind: 'result', ok: false, text: 'jobs.terminal.denied' });
    await h.advance(TERMINAL_RESULT_MS);
    expect(h.view().kind).toBe('idle');
  });

  it('a member off duty takes service and sees the tabs; replayed presses are ignored', async () => {
    const h = await setup();
    await h.jobs.join(1, 1);
    await h.open();
    expect(h.view()).toMatchObject({ kind: 'duty', heading: 'jobs.terminal.offDutyTitle', take: 'jobs.terminal.takeDuty' });
    h.ts.press(10, ORG.id, 'duty:on', 900);
    await flush();
    expect(h.jobs.isOnDuty(1, 1)).toBe(true);
    expect(h.view()).toMatchObject({ kind: 'list', dutyOff: 'jobs.terminal.endDuty' });
    h.ts.press(10, ORG.id, 'duty:off', 900);
    await h.press(10, 'duty:on');
    expect(h.jobs.isOnDuty(1, 1)).toBe(true);
    expect(h.view().kind).toBe('list');
    await h.press(10, 'duty:off');
    expect(h.view()).toMatchObject({ kind: 'result', ok: true, text: 'jobs.terminal.dutyEnded' });
    expect(h.jobs.isOnDuty(1, 1)).toBe(false);
    await h.press(10, 'duty:on');
    await h.press(10, 'duty:off');
    expect(h.view()).toMatchObject({ kind: 'result', ok: true, text: 'jobs.terminal.dutyEnded' });
    expect(h.jobs.isOnDuty(1, 1)).toBe(false);
    await h.advance(TERMINAL_RESULT_MS);
    expect(h.view().kind).toBe('idle');
    await h.open();
    h.ts.press(10, ORG.id, 'duty:on', 900);
    expect(h.view().kind).toBe('duty');
    expect(h.jobs.isOnDuty(1, 1)).toBe(false);
  });

  it.each(['cancel', 'back'] as const)('%s ends the duty screen without duty', async button => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.open();
    await h.press(10, 'duty:off');
    expect(h.view().kind).toBe('duty');
    await h.press(10, button);
    expect(h.view().kind).toBe('idle');
    expect(h.jobs.isOnDuty(1, 1)).toBe(false);
  });

  it('a faction has no duty screen or buttons', async () => {
    const h = await setup();
    h.machines.set(ORG.id, { ...ORG, organizationId: 4 });
    await h.jobs.join(4, 1); await h.open();
    expect(h.view().kind).toBe('list');
    expect(h.view()).not.toHaveProperty('dutyOff');
    await h.press(10, 'duty:on'); await h.press(10, 'duty:off');
    expect(h.view().kind).toBe('list');
    expect(h.jobs.isOnDuty(1, 4)).toBe(false);
  });

  it.each(['removed', 'closed'] as const)('taking duty fails if the member is %s meanwhile', async change => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.open();
    expect(h.view().kind).toBe('duty');
    if (change === 'removed') await h.jobs.remove(1, 1, 'admin');
    else expect(await h.jobs.closeOrg(1)).toEqual({ ok: true });
    await h.press(10, 'duty:on');
    expect(h.view()).toMatchObject({ kind: 'result', ok: false, text: `jobs.refusal.${change === 'removed' ? 'notMember' : 'closed'}` });
    expect(h.jobs.isOnDuty(1, 1)).toBe(false);
    await h.advance(TERMINAL_RESULT_MS);
    expect(h.view().kind).toBe('idle');
  });

  it('a sergeant without salaries does not see the grades tab', async () => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.jobs.setRank(1, 1, 2, 'admin'); h.jobs.setDuty(1, 1, true);
    await h.open();
    const v = h.view();
    expect(v.kind).toBe('list');
    if (v.kind === 'list') expect(v.tabs.map(t => t.id)).toEqual(['members']);
  });

  it('the boss promotes, refuses a salary over the cap, fires after confirmation', async () => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.jobs.setBoss(1, 1); h.jobs.setDuty(1, 1, true);
    await h.jobs.join(1, 2);
    await h.open();
    let v = h.view();
    if (v.kind !== 'list') throw new Error(v.kind);
    const row = v.rows.findIndex(r => r.text === 'Perso 2');
    expect(v.rows[row]!.actions.map(a => a.id)).toEqual(['up', 'fire']);
    await h.press(10, `trow:${row}:up`);
    expect(h.view()).toMatchObject({ kind: 'result', ok: true });
    expect(h.jobs.members(1).find(m => m.characterId === 2)!.rank).toBe(1);
    await h.advance(TERMINAL_RESULT_MS);
    await h.press(10, 'ttab:grades');
    v = h.view(); if (v.kind !== 'list') throw new Error(v.kind);
    await h.press(10, 'trow:1:salary');
    for (const k of '6000') await h.press(10, `key:${k}` as Button);
    await h.press(10, 'validate');
    expect(h.view()).toMatchObject({ kind: 'result', ok: false, text: 'jobs.refusal.salaryTooHigh' });
    await h.advance(TERMINAL_RESULT_MS);
    await h.press(10, 'ttab:members');
    await h.press(10, `trow:${row}:fire`);
    expect(h.view().kind).toBe('confirm');
    await h.press(10, 'confirm');
    expect(h.jobs.members(1).some(m => m.characterId === 2)).toBe(false);
  });

  it('only the user presses; a replayed seq is ignored; leaving range ends the session', async () => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.jobs.setBoss(1, 1); h.jobs.setDuty(1, 1, true);
    await h.open();
    h.ts.press(20, ORG.id, 'ttab:members', 999);
    expect(h.ts.view(ORG.id).user).toBe(10);
    h.pos.set(10, { x: 5, y: 0, z: 0 });
    await h.advance(100);
    expect(h.view().kind).toBe('idle');
  });
});

describe('job agency terminal', () => {
  it('the agency toggles duty only for a free job the player holds', async () => {
    const h = await setup();
    h.pos.set(10, { x: 10, y: 0, z: 0 });
    await h.open(10, AGENCY.id);
    expect(h.view(AGENCY.id)).toMatchObject({ kind: 'list', rows: [{ actions: [{ id: 'take' }] }] });
    await h.press(10, 'trow:0:dutyon', AGENCY.id);
    expect(h.jobs.isOnDuty(1, 3)).toBe(false);
    expect(h.view(AGENCY.id).kind).toBe('list');
    await h.press(10, 'trow:0:take', AGENCY.id);
    await h.advance(TERMINAL_RESULT_MS);
    const v = h.view(AGENCY.id);
    if (v.kind !== 'list') throw new Error(v.kind);
    expect(v.rows[0]?.actions.map(a => a.id)).toEqual(['dutyon', 'leave']);
    expect(v.rows[0]?.sub).toContain('jobs.terminal.offDutyState');
    expect(v).not.toHaveProperty('dutyOff');
    await h.press(10, 'trow:0:dutyon', AGENCY.id);
    expect(h.jobs.isOnDuty(1, 3)).toBe(true);
    expect(h.view(AGENCY.id)).toMatchObject({ kind: 'result', ok: true, text: 'jobs.terminal.dutyStarted' });
    await h.advance(TERMINAL_RESULT_MS);
    const on = h.view(AGENCY.id);
    if (on.kind !== 'list') throw new Error(on.kind);
    expect(on.rows[0]?.actions.map(a => a.id)).toEqual(['dutyoff', 'leave']);
    expect(on.rows[0]?.sub).toContain('jobs.terminal.onDuty');
    await h.press(10, 'trow:0:dutyoff', AGENCY.id);
    expect(h.jobs.isOnDuty(1, 3)).toBe(false);
    expect(h.view(AGENCY.id)).toMatchObject({ kind: 'result', ok: true, text: 'jobs.terminal.dutyEnded' });
    await h.advance(TERMINAL_RESULT_MS);
    expect(h.view(AGENCY.id).kind).toBe('list');
  });

  it('takes a free job, refuses a second job over maxJobs', async () => {
    const h = await setup();
    h.config.maxJobs = 1; h.pos.set(10, { x: 10, y: 0, z: 0 });
    await h.open(10, AGENCY.id);
    const v = h.view(AGENCY.id);
    if (v.kind !== 'list') throw new Error(v.kind);
    expect(v.rows[0]!.actions[0]!.id).toBe('take');
    await h.press(10, 'trow:0:take', AGENCY.id);
    expect(h.jobs.membershipsOf(1).map(m => m.orgId)).toEqual([3]);
    await h.jobs.remove(3, 1, 'self');
    await h.jobs.join(2, 1);
    await h.advance(TERMINAL_RESULT_MS);
    await h.press(10, 'trow:0:take', AGENCY.id);
    expect(h.view(AGENCY.id)).toMatchObject({ kind: 'result', ok: false, text: 'jobs.refusal.tooManyJobs' });
  });

  it('the boss alone sets the minimum grade of a fleet vehicle, bounded by the grades', async () => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.jobs.setRank(1, 1, 2, 'admin'); h.jobs.setDuty(1, 1, true);
    await h.open();
    const sergeant = h.view();
    if (sergeant.kind === 'list') expect(sergeant.tabs.map(t => t.id)).not.toContain('vehicles');
    await h.press(10, 'quit');
    await h.jobs.setBoss(1, 1);
    await h.open();
    await h.press(10, 'ttab:vehicles');
    const top = Math.max(...h.jobs.org(1)!.grades.map(g => g.rank));
    for (let i = 0; i < top + 3; i++) {
      await h.press(10, 'trow:0:raise' as Button);
      await h.advance(TERMINAL_RESULT_MS);
    }
    expect(h.fleet[0]!.minRank).toBe(top);
    const v = h.view();
    if (v.kind === 'list') expect(v.rows[0]!.actions.map(a => a.id)).toEqual(['lower']);
  });

  it('pays an organisation fine from the dues tab', async () => {
    const h = await setup();
    await h.jobs.join(1, 1); await h.jobs.setBoss(1, 1); h.jobs.setDuty(1, 1, true);
    const own = h.jobs.org(1)!.accountNumber!;
    h.money.credit(own, 1000, { source: 'test' }, 'Dotation');
    const { bill } = await h.bills.issue({ orgId: 2, issuerCharacterId: null, debtorOrgId: 1, plate: 'NC-0001-AA', chipSerial: 'CH-1', kind: 'invoice', amount: 300, reason: 'Fourrière' });
    await h.open();
    await h.press(10, 'ttab:dues');
    const v = h.view();
    if (v.kind === 'list') expect(v.rows[0]!.sub).toContain('NC-0001-AA · CH-1');
    await h.press(10, 'trow:0:pay' as Button);
    expect(h.view()).toMatchObject({ kind: 'result', ok: true, text: 'jobs.terminal.billPaid' });
    expect(h.bills.get(bill!.id)!.state).toBe('paid');
  });
});
