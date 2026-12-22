import { describe, expect, it, vi } from 'vitest';
import type { Button, MachineView } from '../../../shared/money';
import type { Db } from '../../src/db/db';
import { I18n } from '../../src/i18n/i18n';
import { en } from '../../src/i18n/locales/en';
import { fr } from '../../src/i18n/locales/fr';
import type { Machine } from '../../src/money/machines';
import type { Account } from '../../src/money/rules';
import { createMoneyService } from '../../src/money/service';
import { createSessions, type Hooks, type PlayerInfo } from '../../src/money/session';
import type { Bill } from '../../../shared/jobs';
import { setup } from '../inventory/harness';
import { makeConfig } from '../session/harness';

const ATM = 'dp:0';
const COUNTER = 'pl:1';
const A = 'MB-1111-1111';
const B = 'MB-2222-2222';
const C = 'MB-3333-3333';

const account = (id: number, number: string, holders: number[], balance: number, over: Partial<Account> = {}): Account =>
  ({ id, number, kind: 'personal', label: null, balance, holders, closed: false, ...over });
const machine = (id: string, role: Machine['role']): Machine =>
  ({ id, source: id.startsWith('dp:') ? 'drop_point' : 'placed', role, enabled: true, model: 'm', x: 0, y: 0, z: 0, yaw: 0, dimension: 0 });

async function harness(opts: { hooks?: Hooks; withdrawScan?: boolean } = {}) {
  const h = await setup();
  const db: Db = {
    ...h.db,
    async query<T>(sql: string, params: unknown[] = []) {
      if (sql.includes('bank_transactions')) {
        return [
          { id: 2, at: new Date(2026, 11, 5, 19, 42), kind: 'transfer_out', amount: -500, balance_after: 750, counterpart_number: B, reason: null },
          { id: 1, at: new Date(2026, 11, 5, 18, 10), kind: 'deposit', amount: 300, balance_after: 1250, counterpart_number: null, reason: null },
        ] as T[];
      }
      return h.db.query<T>(sql, params);
    },
  };
  const config = { ...makeConfig().money, ...(opts.withdrawScan === undefined ? {} : { withdrawScan: opts.withdrawScan }) };
  const money = createMoneyService({ db, inventory: h.service, players: h.players, emitter: h.emitter,
    config, inventoryConfig: h.config, log: vi.fn() });
  money.adopt(account(1, A, [1], 1250));
  money.adopt(account(2, B, [2], 10));
  const machines = new Map([[ATM, machine(ATM, 'atm')], [COUNTER, machine(COUNTER, 'counter')]]);
  const i18n = new I18n('fr');
  i18n.register('', { fr, en }, 'cyberrp');
  let clock = 1_000_000;
  const infos = new Map<number, PlayerInfo>([
    [1, { characterId: 1, name: 'Jackie Welles', locale: 'fr', position: { x: 1, y: 0, z: 0 }, dimension: 0, cash: 40 }],
    [2, { characterId: 2, name: 'Bob Secret', locale: 'fr', position: { x: 0, y: 1, z: 0 }, dimension: 0, cash: 0 }],
  ]);
  const log = vi.fn();
  const sessions = createSessions({
    money, machines: { get: id => machines.get(id) }, hooks: opts.hooks, i18n, config,
    now: () => clock, playerInfo: id => infos.get(id), log,
  });
  let seq = 0;
  const press = (button: Button, player = 1, id = ATM) => sessions.press(player, id, button, ++seq);
  const view = (id = ATM): MachineView => sessions.view(id).view;
  const advance = (ms: number) => { clock += ms; return sessions.tick(); };
  /** start, scan, accounts */
  const login = (id = ATM, player = 1) => { press('start', player, id); advance(config.scanMs); };
  const type = (digits: string, id = ATM, player = 1) => { for (const c of digits) press(`key:${c}` as Button, player, id); };
  return { ...h, money, sessions, press, view, advance, login, type, infos, machines, config, log, seqNext: () => ++seq };
}

describe('machine sessions', () => {
  it('start scans the face, then shows the accounts with a greeting', async () => {
    const h = await harness();
    expect(h.view()).toEqual({ screen: 'idle', role: 'atm' });
    h.press('start');
    expect(h.view()).toMatchObject({ screen: 'scan', name: 'Jackie Welles' });
    expect(h.sessions.view(ATM).user).toBe(1);
    h.advance(h.config.scanMs - 1);
    expect(h.view().screen).toBe('scan');
    expect(h.advance(1)).toEqual([ATM]);
    expect(h.view()).toEqual({
      screen: 'accounts', role: 'atm', greeting: 'Bonjour, Jackie Welles', tab: null,
      rows: [{ number: A, label: null, balance: 1250, canClose: false }], first: 0, more: false,
    });
  });

  it('a second player cannot take a busy machine', async () => {
    const h = await harness();
    h.login();
    h.press('start', 2);
    h.press('row:0:withdraw', 2);
    expect(h.sessions.view(ATM).user).toBe(1);
    expect(h.view().screen).toBe('accounts');
  });

  it('a repeated seq is applied once', async () => {
    const h = await harness();
    h.login();
    h.press('row:0:withdraw');
    const seq = h.seqNext();
    h.sessions.press(1, ATM, 'key:5', seq);
    h.sessions.press(1, ATM, 'key:5', seq);
    expect(h.view()).toMatchObject({ screen: 'amount', op: 'withdraw', number: A, balance: 1250, cash: 40, digits: '5' });
  });

  it('ignores digits past nine and keeps the amount screen for zero', async () => {
    const h = await harness();
    h.login();
    h.press('row:0:withdraw');
    h.type('1234567890');
    expect(h.view()).toMatchObject({ digits: '123456789' });
    h.press('key:clear');
    h.type('0');
    h.press('validate');
    expect(h.view()).toMatchObject({ screen: 'amount', digits: '0' });
    h.press('key:back');
    expect(h.view()).toMatchObject({ digits: '' });
  });

  it('a withdrawal scans the presser, shows its result, then the accounts after 3 s', async () => {
    const h = await harness();
    h.login();
    h.press('row:0:withdraw');
    h.type('350');
    h.press('validate');
    expect(h.view()).toMatchObject({ screen: 'scan', name: 'Jackie Welles' });
    expect(h.api.of(1).count('cash')).toBe(0);
    expect(h.advance(h.config.scanMs)).toEqual([ATM]);
    expect(h.view()).toMatchObject({ screen: 'result', ok: true, title: 'Retrait effectué' });
    expect((h.view() as { detail: string }).detail).toContain('900');
    expect(h.api.of(1).count('cash')).toBe(350);
    h.advance(2999);
    expect(h.view().screen).toBe('result');
    expect(h.advance(1)).toEqual([ATM]);
    expect(h.view()).toMatchObject({ screen: 'accounts', rows: [{ number: A, balance: 900 }] });
  });

  it('a refused deposit shows the reason', async () => {
    const h = await harness();
    h.login();
    h.press('row:0:deposit');
    h.type('10');
    h.press('validate');
    expect(h.view()).toMatchObject({ screen: 'result', ok: false, detail: 'Liquide insuffisant' });
  });

  it('an ATM ignores counter operations', async () => {
    const h = await harness();
    h.login();
    for (const b of ['row:0:transfer', 'row:0:history', 'row:0:close', 'open'] as Button[]) h.press(b);
    expect(h.view().screen).toBe('accounts');
  });

  it('a counter transfer goes recipient, amount, confirm, result without any holder name', async () => {
    const h = await harness();
    h.login(COUNTER);
    h.press('row:0:transfer', 1, COUNTER);
    expect(h.view(COUNTER)).toEqual({ screen: 'recipient', role: 'counter', from: A, digits: '' });
    h.type('2222222', COUNTER);
    h.press('validate', 1, COUNTER);
    expect(h.view(COUNTER).screen).toBe('recipient');
    h.type('2', COUNTER);
    h.press('validate', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ screen: 'amount', op: 'transfer', number: A, digits: '' });
    h.type('500', COUNTER);
    h.press('validate', 1, COUNTER);
    const confirm = h.view(COUNTER);
    expect(confirm).toEqual({ screen: 'confirm', role: 'counter', op: 'transfer', amount: 500, from: A, to: B, fee: 0 });
    expect(JSON.stringify(h.sessions.view(COUNTER))).not.toContain('Bob');
    h.press('confirm', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ screen: 'result', ok: true, title: 'Virement effectué' });
    expect(JSON.stringify(h.view(COUNTER))).not.toContain('Bob');
    expect(h.money.byNumber(B)?.balance).toBe(510);
  });

  it('an unknown recipient number shows « Compte introuvable »', async () => {
    const h = await harness();
    h.login(COUNTER);
    h.press('row:0:transfer', 1, COUNTER);
    h.type('99999999', COUNTER);
    h.press('validate', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ screen: 'result', ok: false, detail: 'Compte introuvable' });
  });

  it('ends the session when the user walks away or leaves', async () => {
    const h = await harness();
    h.login();
    h.infos.get(1)!.position = { x: h.config.useRange + 0.5, y: 0, z: 0 };
    expect(h.advance(0)).toEqual([ATM]);
    expect(h.sessions.view(ATM)).toEqual({ view: { screen: 'idle', role: 'atm' }, user: null });
    h.infos.get(1)!.position = { x: 1, y: 0, z: 0 };
    h.login();
    h.sessions.drop(1);
    expect(h.sessions.view(ATM).user).toBeNull();
    expect(h.advance(0)).toEqual([ATM]);
  });

  it('ends the session after idleSeconds without a press', async () => {
    const h = await harness();
    h.login();
    h.advance(h.config.idleSeconds * 1000 - h.config.scanMs);
    expect(h.view().screen).toBe('accounts');
    h.press('down');
    h.advance(h.config.idleSeconds * 1000);
    expect(h.view().screen).toBe('accounts');
    h.advance(1);
    expect(h.view().screen).toBe('idle');
  });

  it('quit frees the machine for another player', async () => {
    const h = await harness();
    h.login();
    h.press('quit');
    expect(h.view().screen).toBe('idle');
    h.press('start', 2);
    expect(h.sessions.view(ATM).user).toBe(2);
  });

  it('a refusing hook shows its message and the operation does not run', async () => {
    const run = vi.fn<Hooks['run']>(() => ({ ok: false, reason: 'hook', message: 'Banque fermée la nuit' }));
    const h = await harness({ hooks: { run } });
    h.login();
    h.press('row:0:withdraw');
    h.type('50');
    h.press('validate');
    expect(h.view()).toMatchObject({ screen: 'result', ok: false, detail: 'Banque fermée la nuit' });
    expect(run).toHaveBeenCalledWith('withdraw', { characterId: 1, number: A, to: null, amount: 50, machineId: ATM });
    expect(h.money.byNumber(A)?.balance).toBe(1250);
  });

  it('a hook fee is charged and shown on the transfer confirmation', async () => {
    const h = await harness({ hooks: { run: () => ({ ok: true, fee: 5 }) } });
    h.login(COUNTER);
    h.press('row:0:transfer', 1, COUNTER);
    h.type('22222222', COUNTER);
    h.press('validate', 1, COUNTER);
    h.type('100', COUNTER);
    h.press('validate', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ screen: 'confirm', fee: 5 });
    h.press('confirm', 1, COUNTER);
    expect(h.money.byNumber(A)?.balance).toBe(1145);
  });

  it('shows tabs only with a company account and pages three rows at a time', async () => {
    const h = await harness();
    h.money.adopt(account(3, C, [1], 0));
    h.money.adopt(account(4, 'MB-4444-4444', [1], 0, { kind: 'company', label: 'El Coyote Cojo' }));
    h.login(COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ tab: 'personal', rows: [{ number: A, canClose: false }, { number: C, canClose: true }] });
    h.press('tab:company', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ tab: 'company', rows: [{ number: 'MB-4444-4444', label: 'El Coyote Cojo' }] });
    for (let i = 5; i <= 8; i++) h.money.adopt(account(i, `MB-0000-000${i}`, [1], 0, { kind: 'company', label: 'Co' + i }));
    expect(h.view(COUNTER)).toMatchObject({ first: 0, more: true });
    h.press('down', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ first: 3, more: false });
    expect((h.view(COUNTER) as { rows: unknown[] }).rows).toHaveLength(2);
    h.press('up', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ first: 0 });
  });

  it('an empty company account offers no close at the counter, and a press does nothing', async () => {
    const h = await harness();
    h.money.adopt(account(3, C, [1], 0));
    h.money.adopt(account(4, 'MB-4444-4444', [1, 2], 0, { kind: 'company', label: 'El Coyote Cojo' }));
    h.login(COUNTER);
    h.press('tab:company', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ tab: 'company', rows: [{ number: 'MB-4444-4444', canClose: false }] });
    h.press('row:0:close', 1, COUNTER);
    expect(h.view(COUNTER).screen).toBe('accounts');
    expect(h.money.byNumber('MB-4444-4444')?.closed).toBe(false);
  });

  it('closing: refused when canClose fails, confirmed otherwise', async () => {
    const h = await harness();
    h.money.adopt(account(3, C, [1], 0));
    h.login(COUNTER);
    h.press('row:0:close', 1, COUNTER);
    expect(h.view(COUNTER).screen).toBe('accounts');
    h.press('row:1:close', 1, COUNTER);
    expect(h.view(COUNTER)).toEqual({ screen: 'confirm', role: 'counter', op: 'close', amount: null, from: C, to: null, fee: 0 });
    h.press('confirm', 1, COUNTER);
    expect(h.view(COUNTER)).toMatchObject({ screen: 'result', ok: true });
    expect(h.money.accountsOf(1).map(a => a.number)).toEqual([A]);
  });

  it('opening waits for the database, ignores presses meanwhile, then shows the new number', async () => {
    const h = await harness({ hooks: { run: () => ({ ok: true, fee: 50 }) } });
    h.login(COUNTER);
    h.press('open', 1, COUNTER);
    expect(h.view(COUNTER)).toEqual({ screen: 'confirm', role: 'counter', op: 'open', amount: null, from: A, to: null, fee: 50 });
    h.press('confirm', 1, COUNTER);
    h.press('confirm', 1, COUNTER);
    await vi.waitFor(() => expect(h.view(COUNTER)).toMatchObject({ screen: 'result', ok: true }));
    await new Promise(r => setTimeout(r, 10));
    expect(h.money.accountsOf(1)).toHaveLength(2);
    expect(h.money.byNumber(A)?.balance).toBe(1200);
  });

  it('a failing opening shows a failure result and frees the session', async () => {
    const h = await harness();
    const open = vi.spyOn(h.money, 'open').mockRejectedValue(new Error('db down'));
    h.login(COUNTER);
    h.press('open', 1, COUNTER);
    h.press('confirm', 1, COUNTER);
    await vi.waitFor(() => expect(h.view(COUNTER)).toMatchObject({ screen: 'result', ok: false, title: 'Opération impossible' }));
    expect(open).toHaveBeenCalledOnce();
    expect(h.log).toHaveBeenCalled();
    h.advance(3000);
    expect(h.view(COUNTER).screen).toBe('accounts');
  });

  it('history lists the account rows, newest first', async () => {
    const h = await harness();
    h.login(COUNTER);
    h.press('row:0:history', 1, COUNTER);
    await vi.waitFor(() => expect(h.view(COUNTER).screen).toBe('history'));
    expect(h.view(COUNTER)).toEqual({
      screen: 'history', role: 'counter', number: A, balance: 1250, first: 0, more: false,
      rows: [
        { at: '05/12 19:42', text: `Virement → ${B}`, amount: -500 },
        { at: '05/12 18:10', text: 'Dépôt', amount: 300 },
      ],
    });
    h.press('back', 1, COUNTER);
    expect(h.view(COUNTER).screen).toBe('accounts');
  });

  it('tick reports a machine only when its view changes', async () => {
    const h = await harness();
    h.press('start');
    expect(h.advance(0)).toEqual([ATM]);
    expect(h.advance(0)).toEqual([]);
  });
});

describe('withdrawal by another player', () => {
  /** Player 1 logs in and types a withdrawal of 350 from A; nothing validated yet. */
  async function pending(opts: { withdrawScan?: boolean } = {}) {
    const h = await harness(opts);
    h.login();
    h.press('row:0:withdraw');
    h.type('350');
    return h;
  }

  it('scan on: the holder validates, is scanned, then gets the cash', async () => {
    const h = await pending({ withdrawScan: true });
    h.press('validate');
    expect(h.view()).toMatchObject({ screen: 'scan', name: 'Jackie Welles' });
    h.advance(h.config.scanMs - 1);
    expect(h.view().screen).toBe('scan');
    h.advance(1);
    expect(h.view()).toMatchObject({ screen: 'result', ok: true, title: 'Retrait effectué' });
    expect(h.money.byNumber(A)?.balance).toBe(900);
    expect(h.api.of(1).count('cash')).toBe(350);
    expect(h.sessions.view(ATM).user).toBe(1);
    h.advance(3000);
    expect(h.view().screen).toBe('accounts');
  });

  it('scan on: a non-holder validates, is scanned by name, then refused; nothing moves', async () => {
    const h = await pending({ withdrawScan: true });
    h.press('validate', 2);
    expect(h.view()).toMatchObject({ screen: 'scan', name: 'Bob Secret' });
    expect(h.sessions.view(ATM).user).toBe(1);
    h.advance(h.config.scanMs);
    expect(h.view()).toMatchObject({ screen: 'result', ok: false, detail: 'Identification refusée' });
    expect(h.money.byNumber(A)?.balance).toBe(1250);
    expect(h.api.of(1).count('cash')).toBe(0);
    expect(h.api.of(2).count('cash')).toBe(0);
    h.advance(3000);
    expect(h.view().screen).toBe('accounts');
  });

  it('a validate from someone else that does nothing keeps no idle session alive', async () => {
    const h = await harness({ withdrawScan: true });
    h.login();
    h.press('row:0:withdraw');
    // Nothing typed: the bystander's validate does nothing, the initiator's idle time keeps running.
    h.advance(h.config.idleSeconds * 1000 - 10);
    h.press('validate', 2);
    expect(h.view()).toMatchObject({ screen: 'amount' });
    h.advance(11);
    expect(h.view().screen).toBe('idle');
  });

  it('a validate from someone else that starts the scan keeps the session alive', async () => {
    const h = await pending({ withdrawScan: true });
    h.advance(h.config.idleSeconds * 1000 - 10);
    h.press('validate', 2);
    expect(h.view()).toMatchObject({ screen: 'scan', name: 'Bob Secret' });
    h.advance(11);
    expect(h.view().screen).toBe('scan');
  });

  it('scan on: a validate from someone else during the scan changes nothing', async () => {
    const h = await pending({ withdrawScan: true });
    h.press('validate');
    h.press('validate', 2);
    expect(h.view()).toMatchObject({ screen: 'scan', name: 'Jackie Welles' });
    h.advance(h.config.scanMs);
    expect(h.view()).toMatchObject({ screen: 'result', ok: true });
    expect(h.api.of(1).count('cash')).toBe(350);
    expect(h.api.of(2).count('cash')).toBe(0);
  });

  it('scan on: the presser leaving range before the end is refused', async () => {
    const h = await pending({ withdrawScan: true });
    h.money.adopt({ ...h.money.byNumber(A)!, holders: [1, 2] });
    h.press('validate', 2);
    h.infos.get(2)!.position = { x: h.config.useRange + 1, y: 0, z: 0 };
    h.advance(h.config.scanMs);
    expect(h.view()).toMatchObject({ screen: 'result', ok: false, detail: 'Identification refusée' });
    expect(h.money.byNumber(A)?.balance).toBe(1250);
    expect(h.api.of(2).count('cash')).toBe(0);
  });

  it('scan on: a second holder validates and gets the cash', async () => {
    const h = await pending({ withdrawScan: true });
    h.money.adopt({ ...h.money.byNumber(A)!, holders: [1, 2] });
    h.press('validate', 2);
    h.advance(h.config.scanMs);
    expect(h.view()).toMatchObject({ screen: 'result', ok: true });
    expect(h.money.byNumber(A)?.balance).toBe(900);
    expect(h.api.of(2).count('cash')).toBe(350);
    expect(h.api.of(1).count('cash')).toBe(0);
  });

  it('scan off: another player validates, the initiator is debited and the presser gets the cash', async () => {
    const h = await pending({ withdrawScan: false });
    h.press('validate', 2);
    expect(h.view()).toMatchObject({ screen: 'result', ok: true, title: 'Retrait effectué' });
    expect(h.money.byNumber(A)?.balance).toBe(900);
    expect(h.money.byNumber(B)?.balance).toBe(10);
    expect(h.api.of(2).count('cash')).toBe(350);
    expect(h.api.of(1).count('cash')).toBe(0);
    expect(h.sessions.view(ATM).user).toBe(1);
  });

  it('scan off: the initiator validating behaves as before', async () => {
    const h = await pending({ withdrawScan: false });
    h.press('validate');
    expect(h.view()).toMatchObject({ screen: 'result', ok: true });
    expect(h.api.of(1).count('cash')).toBe(350);
  });

  it('every other button from another player is still ignored', async () => {
    const h = await pending({ withdrawScan: false });
    for (const b of ['key:5', 'key:clear', 'key:back', 'back', 'quit', 'start'] as Button[]) h.press(b, 2);
    expect(h.view()).toMatchObject({ screen: 'amount', op: 'withdraw', digits: '350' });
    expect(h.sessions.view(ATM).user).toBe(1);
  });

  it('a validate from another player on a deposit is ignored', async () => {
    const h = await harness({ withdrawScan: false });
    h.api.of(1).add('cash', 20);
    h.login();
    h.press('row:0:deposit');
    h.type('10');
    h.press('validate', 2);
    expect(h.view()).toMatchObject({ screen: 'amount', op: 'deposit', digits: '10' });
    expect(h.money.byNumber(A)?.balance).toBe(1250);
  });

  it('a validate from another player out of range is ignored', async () => {
    const h = await pending({ withdrawScan: false });
    h.infos.get(2)!.position = { x: h.config.useRange + 1, y: 0, z: 0 };
    h.press('validate', 2);
    expect(h.view()).toMatchObject({ screen: 'amount', digits: '350' });
  });
});

describe('counter bills menu', () => {
  const bill = (id: number, over: Partial<Bill> = {}): Bill => ({
    id, orgId: 1, issuerCharacterId: 2, debtorCharacterId: 1, debtorOrgId: null, plate: null, chipSerial: null, kind: 'invoice', amount: 200, reason: 'Course',
    state: 'due', createdAt: new Date(2026, 11, 8, 14, 5), settledAt: null, paidFrom: null, ...over,
  });
  async function withBills(list: Bill[]) {
    const due = list.slice();
    const pay = vi.fn(async (id: number, _debtor: number, from: string) => {
      const b = due.find(x => x.id === id)!;
      if (from === A && b.amount > 1250) return { ok: false as const, reason: 'insufficient' };
      due.splice(due.indexOf(b), 1);
      return { ok: true as const };
    });
    const h = await harness();
    let clock = 0;
    const sessions = createSessions({
      money: h.money, machines: { get: id => h.machines.get(id) }, i18n: (() => { const i = new I18n('fr'); i.register('', { fr, en }, 'cyberrp'); return i; })(),
      config: h.config, now: () => clock, playerInfo: id => h.infos.get(id),
      bills: { dueOf: () => due.slice(), pay, orgName: () => 'Taxi Delamain' },
    });
    let seq = 0;
    const press = (b: Button, id = COUNTER) => sessions.press(1, id, b, ++seq);
    const view = (id = COUNTER) => sessions.view(id).view;
    const flush = () => new Promise(r => setTimeout(r, 0));
    const login = (id = COUNTER) => { press('start', id); clock += h.config.scanMs; sessions.tick(); };
    return { h, sessions, press, view, flush, login, pay, due };
  }

  it('an ATM has no bills button; a counter shows how many are due', async () => {
    const t = await withBills([bill(1)]);
    t.login(ATM);
    expect(t.view(ATM)).not.toHaveProperty('bills');
    t.login();
    expect(t.view()).toMatchObject({ screen: 'accounts', bills: 1 });
    t.press('bills', ATM);
    expect(t.view(ATM).screen).not.toBe('bills');
  });

  it('without bills the menu does not open', async () => {
    const t = await withBills([]);
    t.login();
    expect(t.view()).toMatchObject({ bills: 0 });
    t.press('bills');
    expect(t.view().screen).toBe('accounts');
  });

  it('pays a bill from a personal account, never showing the issuer', async () => {
    const t = await withBills([bill(1), bill(2, { kind: 'fine', amount: 90, reason: 'Excès' })]);
    t.login();
    t.press('bills');
    const v = t.view();
    expect(v).toMatchObject({ screen: 'bills', rows: [{ org: 'Taxi Delamain', amount: 200 }, { kind: 'fine', amount: 90 }] });
    expect(JSON.stringify(v)).not.toContain('Bob');
    t.press('bill:1:pay');
    expect(t.view()).toMatchObject({ screen: 'billPay', bill: { kind: 'fine' }, rows: [{ number: A }] });
    t.press('billfrom:0');
    expect(t.view()).toMatchObject({ screen: 'confirm', op: 'bill', amount: 90, from: A, to: 'Taxi Delamain' });
    t.press('confirm');
    await t.flush();
    expect(t.pay).toHaveBeenCalledWith(2, 1, A);
    expect(t.view()).toMatchObject({ screen: 'result', ok: true });
    expect(t.due.map(b => b.id)).toEqual([1]);
  });

  it('a refused payment shows the reason and the bill stays due', async () => {
    const t = await withBills([bill(1, { amount: 5000 })]);
    t.login();
    t.press('bills'); t.press('bill:0:pay'); t.press('billfrom:0'); t.press('confirm');
    await t.flush();
    expect(t.view()).toMatchObject({ screen: 'result', ok: false });
    expect(t.due).toHaveLength(1);
  });
});
