import type { Locale } from '@cyberrp/sdk/types';
import {
  HISTORY_PER_PAGE, MAX_DIGITS, ROWS_PER_PAGE,
  type AccountKind, type BillRow, type Button, type HistoryRow, type MachineRole, type MachineView,
} from '../../../shared/money';
import type { Bill } from '../../../shared/jobs';
import type { CyberRPConfig } from '../config/config';
import type { I18n } from '../i18n/i18n';
import type { Machine, Pos } from './machines';
import { parseAmount, type Refusal } from './rules';
import type { MoneyService, OpContext, OpResult } from './service';
import { accountPage, accountRow, formatAmount, formatAt, historyRow, personalCount, refusalText } from './views';

export type HookOp = 'open' | 'close' | 'withdraw' | 'deposit' | 'transfer';
export type HookInput = { characterId: number; number: string | null; to: string | null; amount: number | null; machineId: string };
export type HookResult = { ok: true; fee: number } | Refusal;
/** Validation hooks of the resources (Task 10): first refusal wins, fees add up. */
export interface Hooks { run(op: HookOp, input: HookInput): HookResult }
export const noHooks: Hooks = { run: () => ({ ok: true, fee: 0 }) };

export type PlayerInfo = { characterId: number; name: string; locale: Locale; position: Pos; dimension: number; cash: number };

export interface SessionDeps {
  money: Pick<MoneyService, 'accountsOf' | 'byNumber' | 'withdraw' | 'deposit' | 'transfer' | 'open' | 'close' | 'history'>;
  machines: { get(id: string): Machine | undefined };
  hooks?: Hooks;
  i18n: Pick<I18n, 't'>;
  config: Pick<CyberRPConfig['money'], 'useRange' | 'idleSeconds' | 'scanMs' | 'withdrawScan'>;
  now(): number;
  playerInfo(id: number): PlayerInfo | undefined;
  /** Bills of the organisations (lot 6), paid at counters only. */
  bills?: {
    dueOf(characterId: number): Bill[];
    pay(billId: number, debtorCharacterId: number, fromNumber: string): Promise<{ ok: true } | { ok: false; reason: string; message?: string }>;
    orgName(orgId: number): string;
  };
  log?(message: string, error?: unknown): void;
}

/** How long a result stays on screen before the accounts come back. */
export const RESULT_MS = 3000;
const RECIPIENT_DIGITS = 8;
const SEEN_SEQS = 64;
const SOURCE = 'cyberrp';

type CashOp = 'withdraw' | 'deposit' | 'transfer';
/** Who pressed a button, as seen when it was pressed. */
type Presser = { playerId: number; characterId: number; name: string };
type Screen =
  | { kind: 'scan'; endsAt: number }
  /** Face scan of whoever validated a withdrawal (`withdrawScan`); the withdrawal runs at the end if they hold the account. */
  | { kind: 'verify'; endsAt: number; presser: Presser; number: string; amount: number; fee: number }
  | { kind: 'accounts' }
  | { kind: 'amount'; op: CashOp; number: string; to: string | null; digits: string }
  | { kind: 'recipient'; from: string; digits: string }
  | { kind: 'confirm'; op: 'transfer'; from: string; to: string; amount: number; fee: number }
  | { kind: 'confirm'; op: 'open'; feeFrom: string | null; fee: number }
  | { kind: 'confirm'; op: 'close'; number: string; fee: number }
  | { kind: 'confirm'; op: 'bill'; billId: number; from: string }
  | { kind: 'bills'; first: number }
  | { kind: 'billPay'; billId: number }
  | { kind: 'history'; number: string; rows: HistoryRow[]; first: number; more: boolean }
  | { kind: 'result'; ok: boolean; title: string; detail: string; until: number };

type Session = {
  machineId: string;
  user: number;
  characterId: number;
  name: string;
  locale: Locale;
  tab: AccountKind;
  first: number;
  screen: Screen;
  lastActive: number;
  /** An asynchronous call (opening, history) is running: presses other than `quit` are ignored. */
  busy: boolean;
};

const isKey = (b: Button): b is `key:${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}` => /^key:\d$/.test(b);
const ROW = /^row:(\d+):(withdraw|deposit|transfer|history|close)$/;

/**
 * Bank machine sessions, driven by the server: one user per machine, the
 * client only sends button presses and draws the view. Pure, clock injected.
 */
export function createSessions(d: SessionDeps) {
  const sessions = new Map<string, Session>();
  const seen = new Map<number, number[]>();
  const shown = new Map<string, string>();
  const hooks = d.hooks ?? noHooks;
  const log = d.log ?? (() => {});
  const t = (s: Session, key: string, vars?: Record<string, string | number>) => d.i18n.t(s.locale, key, vars);
  const amount = (s: Session, n: number) => formatAmount(n, s.locale);

  /** False when this player already sent `seq` recently (a resent click). */
  function fresh(playerId: number, seq: number): boolean {
    const list = seen.get(playerId) ?? [];
    if (list.includes(seq)) return false;
    list.push(seq);
    if (list.length > SEEN_SEQS) list.shift();
    seen.set(playerId, list);
    return true;
  }
  function inRange(info: PlayerInfo, m: Machine): boolean {
    if (info.dimension !== m.dimension) return false;
    const dx = info.position.x - m.x, dy = info.position.y - m.y, dz = info.position.z - m.z;
    return Math.hypot(dx, dy, dz) <= d.config.useRange;
  }
  function end(machineId: string): void { sessions.delete(machineId); }

  function toAccounts(s: Session): void { s.screen = { kind: 'accounts' }; }
  function showResult(s: Session, ok: boolean, title: string, detail: string): void {
    s.screen = { kind: 'result', ok, title, detail, until: d.now() + RESULT_MS };
  }
  function showRefusal(s: Session, refusal: Refusal): void {
    showResult(s, false, t(s, 'money.result.refused'), refusalText(refusal, s.locale, d.i18n.t.bind(d.i18n)));
  }
  function showFailure(s: Session, what: string, error: unknown): void {
    log(`CyberRP: [money] ${what} failed on ${s.machineId} for character ${s.characterId}`, error);
    showResult(s, false, t(s, 'money.result.failed'), t(s, 'money.result.failedDetail'));
  }
  function showOutcome(s: Session, op: HookOp, r: OpResult & { number?: string }, sum: number | null, number: string): void {
    if (!r.ok) { showRefusal(s, r); return; }
    const detail = op === 'open' ? t(s, 'money.result.account', { number: r.number ?? '' })
      : op === 'close' ? t(s, 'money.result.account', { number })
        : t(s, 'money.result.amountBalance', { amount: amount(s, sum ?? 0), balance: amount(s, r.balance) });
    showResult(s, true, t(s, `money.result.${op}`), detail);
  }
  /** Runs the hooks; a refusal is shown and null returned. */
  function hook(s: Session, op: HookOp, input: Omit<HookInput, 'characterId' | 'machineId'>): number | null {
    let answer: HookResult;
    try {
      answer = hooks.run(op, { characterId: s.characterId, machineId: s.machineId, ...input });
    } catch (error) {
      showFailure(s, `hooks of ${op}`, error);
      return null;
    }
    if (!answer.ok) { showRefusal(s, answer); return null; }
    return answer.fee;
  }
  function attempt(s: Session, op: HookOp, run: () => OpResult, sum: number | null, number: string): void {
    let r: OpResult;
    try { r = run(); } catch (error) { showFailure(s, op, error); return; }
    showOutcome(s, op, r, sum, number);
  }
  /** Runs `work` with the session busy; the result is dropped if the session ended meanwhile. */
  function background<T>(s: Session, what: string, work: () => Promise<T>, done: (value: T) => void): void {
    s.busy = true;
    const current = () => sessions.get(s.machineId) === s;
    let promise: Promise<T>;
    try { promise = work(); } catch (error) { s.busy = false; showFailure(s, what, error); return; }
    promise.then(
      value => { if (current()) { s.busy = false; s.lastActive = d.now(); done(value); } },
      (error: unknown) => {
        if (current()) { s.busy = false; s.lastActive = d.now(); showFailure(s, what, error); }
        else log(`CyberRP: [money] ${what} failed on ${s.machineId} after the session ended`, error);
      },
    );
  }
  const ctx = (s: Session, fee: number, feeFrom?: string, cashTo?: number): OpContext => ({
    machineId: s.machineId, source: SOURCE, fee,
    ...(feeFrom === undefined ? {} : { feeFrom }),
    ...(cashTo === undefined || cashTo === s.characterId ? {} : { cashTo }),
  });
  /** The session's account is debited (holder checked on the user), the cash goes to `to`. */
  function withdrawFor(s: Session, number: string, sum: number, fee: number, to: number): void {
    attempt(s, 'withdraw', () => d.money.withdraw(s.characterId, number, sum, ctx(s, fee, undefined, to)), sum, number);
  }
  /** End of a withdrawal scan: the presser, still there as the same character, must hold the account. */
  function verified(s: Session, sc: Extract<Screen, { kind: 'verify' }>): void {
    const machine = d.machines.get(s.machineId);
    const info = d.playerInfo(sc.presser.playerId);
    const acc = d.money.byNumber(sc.number);
    if (!machine || !info || info.characterId !== sc.presser.characterId || !inRange(info, machine)
      || !acc || !acc.holders.includes(sc.presser.characterId)) {
      showRefusal(s, { ok: false, reason: 'biometric' });
      return;
    }
    withdrawFor(s, sc.number, sc.amount, sc.fee, sc.presser.characterId);
  }

  function loadHistory(s: Session, number: string, first: number): void {
    background(s, 'history', () => d.money.history(number, first, HISTORY_PER_PAGE + 1), rows => {
      s.screen = {
        kind: 'history', number, first, more: rows.length > HISTORY_PER_PAGE,
        rows: rows.slice(0, HISTORY_PER_PAGE).map(r => historyRow(r, s.locale, d.i18n.t.bind(d.i18n))),
      };
    });
  }

  const dueBills = (s: Session): Bill[] => (d.bills?.dueOf(s.characterId) ?? [])
    .slice().sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id);
  const dueBill = (s: Session, id: number) => dueBills(s).find(b => b.id === id);
  const billRow = (b: Bill): BillRow => ({ org: d.bills?.orgName(b.orgId) ?? '', kind: b.kind, amount: b.amount, reason: b.reason, at: formatAt(b.createdAt) });
  const payAccounts = (s: Session) => d.money.accountsOf(s.characterId).filter(a => a.kind === 'personal' && !a.closed).slice(0, ROWS_PER_PAGE);

  function onBills(s: Session, screen: Extract<Screen, { kind: 'bills' }>, b: Button): void {
    const list = dueBills(s);
    if (b === 'back') { toAccounts(s); return; }
    if (b === 'up') { screen.first = Math.max(0, screen.first - ROWS_PER_PAGE); return; }
    if (b === 'down') { if (screen.first + ROWS_PER_PAGE < list.length) screen.first += ROWS_PER_PAGE; return; }
    const m = /^bill:(\d+):pay$/.exec(b);
    const bill = m ? list[screen.first + Number(m[1])] : undefined;
    if (bill) s.screen = { kind: 'billPay', billId: bill.id };
  }
  function onBillPay(s: Session, screen: Extract<Screen, { kind: 'billPay' }>, b: Button): void {
    if (b === 'back') { s.screen = { kind: 'bills', first: 0 }; return; }
    const m = /^billfrom:(\d+)$/.exec(b);
    const acc = m ? payAccounts(s)[Number(m[1])] : undefined;
    if (!acc) return;
    if (!dueBill(s, screen.billId)) { showRefusal(s, { ok: false, reason: 'notFound' }); return; }
    s.screen = { kind: 'confirm', op: 'bill', billId: screen.billId, from: acc.number };
  }

  function onAccounts(s: Session, role: MachineRole, b: Button): void {
    const accounts = d.money.accountsOf(s.characterId);
    const page = accountPage(accounts, s.tab, s.first);
    const counter = role === 'counter';
    if (b === 'bills') {
      if (counter && d.bills && dueBills(s).length) s.screen = { kind: 'bills', first: 0 };
      return;
    }
    if (b === 'tab:personal' || b === 'tab:company') {
      if (page.tab === null) return;
      s.tab = b === 'tab:personal' ? 'personal' : 'company';
      s.first = 0;
    } else if (b === 'up') {
      s.first = Math.max(0, page.first - ROWS_PER_PAGE);
    } else if (b === 'down') {
      if (page.more) s.first = page.first + ROWS_PER_PAGE;
    } else if (b === 'open') {
      if (!counter) return;
      const feeFrom = accounts.find(a => a.kind === 'personal')?.number ?? null;
      const fee = hook(s, 'open', { number: null, to: null, amount: null });
      if (fee !== null) s.screen = { kind: 'confirm', op: 'open', feeFrom, fee };
    } else {
      const m = ROW.exec(b);
      const acc = m ? page.page[Number(m[1])] : undefined;
      if (!m || !acc) return;
      const action = m[2]!;
      if (action === 'withdraw' || action === 'deposit') {
        s.screen = { kind: 'amount', op: action, number: acc.number, to: null, digits: '' };
      } else if (!counter) {
        return;
      } else if (action === 'transfer') {
        s.screen = { kind: 'recipient', from: acc.number, digits: '' };
      } else if (action === 'history') {
        loadHistory(s, acc.number, 0);
      } else if (accountRow(acc, s.characterId, personalCount(accounts), true).canClose) {
        const fee = hook(s, 'close', { number: acc.number, to: null, amount: null });
        if (fee !== null) s.screen = { kind: 'confirm', op: 'close', number: acc.number, fee };
      }
    }
  }

  /** Keypad shared by the amount and recipient screens; true when the press was a key. */
  function typeKey(screen: { digits: string }, b: Button, max: number): boolean {
    if (isKey(b)) { if (screen.digits.length < max) screen.digits += b.slice(4); }
    else if (b === 'key:clear') screen.digits = '';
    else if (b === 'key:back') screen.digits = screen.digits.slice(0, -1);
    else return false;
    return true;
  }

  /** True when a withdrawal was started (verify scan) or run. */
  function onAmount(s: Session, screen: Extract<Screen, { kind: 'amount' }>, b: Button, presser: Presser): true | void {
    if (typeKey(screen, b, MAX_DIGITS)) return;
    if (b === 'back') {
      if (screen.op === 'transfer') s.screen = { kind: 'recipient', from: screen.number, digits: (screen.to ?? '').replace(/\D/g, '') };
      else toAccounts(s);
      return;
    }
    if (b !== 'validate') return;
    const sum = parseAmount(screen.digits);
    if (sum === null) return;
    const { op, number, to } = screen;
    const fee = hook(s, op, { number, to, amount: sum });
    if (fee === null) return;
    if (op === 'transfer') {
      s.screen = { kind: 'confirm', op: 'transfer', from: number, to: to!, amount: sum, fee };
    } else if (op === 'withdraw') {
      if (d.config.withdrawScan) {
        s.screen = { kind: 'verify', endsAt: d.now() + d.config.scanMs, presser, number, amount: sum, fee };
      } else {
        withdrawFor(s, number, sum, fee, presser.characterId);
      }
      return true;
    } else {
      attempt(s, op, () => d.money.deposit(s.characterId, number, sum, ctx(s, fee)), sum, number);
    }
  }

  function onRecipient(s: Session, screen: Extract<Screen, { kind: 'recipient' }>, b: Button): void {
    if (typeKey(screen, b, RECIPIENT_DIGITS)) return;
    if (b === 'back') { toAccounts(s); return; }
    if (b !== 'validate' || screen.digits.length !== RECIPIENT_DIGITS) return;
    const to = `MB-${screen.digits.slice(0, 4)}-${screen.digits.slice(4)}`;
    const target = d.money.byNumber(to);
    if (!target || target.closed) { showRefusal(s, { ok: false, reason: 'notFound' }); return; }
    if (to === screen.from) { showRefusal(s, { ok: false, reason: 'sameAccount' }); return; }
    s.screen = { kind: 'amount', op: 'transfer', number: screen.from, to, digits: '' };
  }

  function onConfirm(s: Session, screen: Extract<Screen, { kind: 'confirm' }>, b: Button): void {
    if (b === 'cancel' || b === 'back') { toAccounts(s); return; }
    if (b !== 'confirm') return;
    if (screen.op === 'transfer') {
      const { from, to, amount: sum, fee } = screen;
      attempt(s, 'transfer', () => d.money.transfer(s.characterId, from, to, sum, ctx(s, fee)), sum, from);
    } else if (screen.op === 'bill') {
      const bill = dueBill(s, screen.billId);
      if (!bill || !d.bills) { showRefusal(s, { ok: false, reason: 'notFound' }); return; }
      const org = d.bills.orgName(bill.orgId);
      const from = screen.from;
      background(s, 'bill', () => d.bills!.pay(bill.id, s.characterId, from), r => {
        if (r.ok) {
          showResult(s, true, t(s, 'money.result.bill'), t(s, 'money.result.billDetail', { amount: amount(s, bill.amount), org }));
        } else if (r.reason === 'closed') {
          showResult(s, false, t(s, 'money.result.refused'), t(s, 'jobs.refusal.closed'));
        } else {
          showRefusal(s, r as Refusal);
        }
      });
    } else if (screen.op === 'close') {
      const { number, fee } = screen;
      attempt(s, 'close', () => d.money.close(s.characterId, number, ctx(s, fee)), null, number);
    } else {
      const { fee, feeFrom } = screen;
      background(s, 'open', () => d.money.open(s.characterId, ctx(s, fee, fee > 0 ? feeFrom ?? undefined : undefined)),
        r => showOutcome(s, 'open', r, null, ''));
    }
  }

  function onHistory(s: Session, screen: Extract<Screen, { kind: 'history' }>, b: Button): void {
    if (b === 'back') { toAccounts(s); return; }
    if (b === 'up' && screen.first > 0) loadHistory(s, screen.number, Math.max(0, screen.first - HISTORY_PER_PAGE));
    else if (b === 'down' && screen.more) loadHistory(s, screen.number, screen.first + HISTORY_PER_PAGE);
  }

  function render(s: Session, role: MachineRole): MachineView {
    const sc = s.screen;
    switch (sc.kind) {
      case 'scan':
        return { screen: 'scan', role, name: s.name, endsAt: sc.endsAt };
      case 'verify':
        return { screen: 'scan', role, name: sc.presser.name, endsAt: sc.endsAt };
      case 'accounts': {
        const accounts = d.money.accountsOf(s.characterId);
        const page = accountPage(accounts, s.tab, s.first);
        const personal = personalCount(accounts);
        return {
          screen: 'accounts', role, greeting: t(s, 'money.greeting', { name: s.name }), tab: page.tab,
          rows: page.page.map(a => accountRow(a, s.characterId, personal, role === 'counter')),
          first: page.first, more: page.more,
          ...(role === 'counter' && d.bills ? { bills: dueBills(s).length } : {}),
        };
      }
      case 'amount':
        return {
          screen: 'amount', role, op: sc.op, number: sc.number, digits: sc.digits,
          balance: d.money.byNumber(sc.number)?.balance ?? 0, cash: d.playerInfo(s.user)?.cash ?? 0,
        };
      case 'recipient':
        return { screen: 'recipient', role, from: sc.from, digits: sc.digits };
      case 'confirm':
        if (sc.op === 'transfer') return { screen: 'confirm', role, op: 'transfer', amount: sc.amount, from: sc.from, to: sc.to, fee: sc.fee };
        if (sc.op === 'bill') {
          const bill = dueBill(s, sc.billId);
          return { screen: 'confirm', role, op: 'bill', amount: bill?.amount ?? 0, from: sc.from, to: bill ? d.bills!.orgName(bill.orgId) : '', fee: 0 };
        }
        if (sc.op === 'close') return { screen: 'confirm', role, op: 'close', amount: null, from: sc.number, to: null, fee: sc.fee };
        return { screen: 'confirm', role, op: 'open', amount: null, from: sc.fee > 0 ? sc.feeFrom : null, to: null, fee: sc.fee };
      case 'history':
        return {
          screen: 'history', role, number: sc.number, balance: d.money.byNumber(sc.number)?.balance ?? 0,
          rows: sc.rows, first: sc.first, more: sc.more,
        };
      case 'bills': {
        const list = dueBills(s);
        return { screen: 'bills', role, rows: list.slice(sc.first, sc.first + ROWS_PER_PAGE).map(billRow), first: sc.first, more: sc.first + ROWS_PER_PAGE < list.length };
      }
      case 'billPay': {
        const bill = dueBill(s, sc.billId);
        const accounts = d.money.accountsOf(s.characterId);
        return {
          screen: 'billPay', role,
          bill: bill ? billRow(bill) : { org: '', kind: 'invoice', amount: 0, reason: '', at: '' },
          rows: payAccounts(s).map(a => accountRow(a, s.characterId, personalCount(accounts), false)),
        };
      }
      case 'result':
        return { screen: 'result', role, ok: sc.ok, title: sc.title, detail: sc.detail };
    }
  }

  function view(machineId: string): { view: MachineView; user: number | null } {
    const role = d.machines.get(machineId)?.role ?? 'atm';
    const s = sessions.get(machineId);
    return s ? { view: render(s, role), user: s.user } : { view: { screen: 'idle', role }, user: null };
  }

  return {
    press(playerId: number, machineId: string, button: Button, seq: number): void {
      if (!fresh(playerId, seq)) return;
      const machine = d.machines.get(machineId);
      const info = d.playerInfo(playerId);
      if (!machine || !machine.enabled || !info || !inRange(info, machine)) return;
      // Organisation and agency terminals have their own sessions (jobs/terminal-session.ts).
      if (machine.role !== 'atm' && machine.role !== 'counter') return;
      const s = sessions.get(machineId);
      const now = d.now();
      if (!s) {
        if (button !== 'start') return;
        // One machine at a time per player.
        for (const other of sessions.values()) if (other.user === playerId) end(other.machineId);
        sessions.set(machineId, {
          machineId, user: playerId, characterId: info.characterId, name: info.name, locale: info.locale,
          tab: 'personal', first: 0, screen: { kind: 'scan', endsAt: now + d.config.scanMs }, lastActive: now, busy: false,
        });
        return;
      }
      const sc = s.screen;
      // Anyone in range may validate a withdrawal: the cash goes to whoever pressed (see `withdrawScan`).
      const foreign = s.user !== playerId || s.characterId !== info.characterId;
      if (foreign) {
        if (sc.kind !== 'amount' || sc.op !== 'withdraw' || button !== 'validate' || s.busy) return;
        // Only a validate that started the scan or ran the withdrawal keeps the user's session alive.
        if (onAmount(s, sc, button, { playerId, characterId: info.characterId, name: info.name })) s.lastActive = now;
        return;
      }
      s.lastActive = now;
      if (button === 'quit') { end(machineId); return; }
      if (s.busy) return;
      switch (sc.kind) {
        case 'accounts': onAccounts(s, machine.role, button); return;
        case 'amount': onAmount(s, sc, button, { playerId, characterId: info.characterId, name: info.name }); return;
        case 'recipient': onRecipient(s, sc, button); return;
        case 'confirm': onConfirm(s, sc, button); return;
        case 'history': onHistory(s, sc, button); return;
        case 'bills': onBills(s, sc, button); return;
        case 'billPay': onBillPay(s, sc, button); return;
        case 'scan': case 'verify': case 'result': return;
      }
    },

    /** Advances timed screens, ends dead sessions; returns the machines whose view changed. */
    tick(): string[] {
      const now = d.now();
      const idleMs = d.config.idleSeconds * 1000;
      for (const s of [...sessions.values()]) {
        const machine = d.machines.get(s.machineId);
        const info = d.playerInfo(s.user);
        if (!machine || !machine.enabled || !info || info.characterId !== s.characterId
          || !inRange(info, machine) || now - s.lastActive > idleMs) {
          end(s.machineId);
          continue;
        }
        if ((s.screen.kind === 'scan' && now >= s.screen.endsAt) || (s.screen.kind === 'result' && now >= s.screen.until)) {
          toAccounts(s);
        } else if (s.screen.kind === 'verify' && now >= s.screen.endsAt) {
          verified(s, s.screen);
        }
      }
      const changed: string[] = [];
      for (const id of sessions.keys()) {
        const json = JSON.stringify(view(id).view);
        if (shown.get(id) !== json) { shown.set(id, json); changed.push(id); }
      }
      for (const id of [...shown.keys()]) {
        if (!sessions.has(id)) { shown.delete(id); changed.push(id); }
      }
      return changed;
    },

    drop(playerId: number): void {
      seen.delete(playerId);
      for (const s of [...sessions.values()]) if (s.user === playerId) end(s.machineId);
    },

    view,
  };
}

export type Sessions = ReturnType<typeof createSessions>;
