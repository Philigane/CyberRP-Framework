import type { Locale } from '@cyberrp/sdk/types';
import models from '../../../shared/admin-catalog.json';
import type { Member, Org } from '../../../shared/jobs';
import type { Button, MachineView } from '../../../shared/money';
import { TERMINAL_ROWS, type TerminalRole, type TerminalRow, type TerminalView } from '../../../shared/terminal';
import type { OwnedVehicle } from '../../../shared/vehicles';
import type { I18n } from '../i18n/i18n';
import type { Machine } from '../money/machines';
import type { MoneyService } from '../money/service';
import type { PlayerInfo } from '../money/session';
import { formatAmount, formatAt } from '../money/views';
import type { Bills } from './bills';
import { canSetRank, canSetSalary, hasRight, topRank, type JobsResult } from './rules';
import type { JobsService } from './service';

export interface TerminalDeps {
  jobs: Pick<JobsService, 'org' | 'orgs' | 'members' | 'membershipsOf' | 'isOnDuty' | 'setDuty' | 'can' | 'setRank' | 'remove' | 'setSalary' | 'join'>;
  bills: Pick<Bills, 'ofOrg' | 'cancel'> & Partial<Pick<Bills, 'dueOfOrg' | 'payFromOrg'>>;
  /** Lot 8 fleet: the boss sets the minimum grade of each organisation vehicle. */
  vehicles?: { ofOrg(orgId: number): OwnedVehicle[]; setMinRank(plate: string, rank: number): Promise<{ ok: true } | { ok: false; reason: string }> };
  money: Pick<MoneyService, 'byNumber' | 'history'>;
  machines: { get(id: string): Machine | undefined };
  i18n: Pick<I18n, 't'>;
  config: { useRange: number; idleSeconds: number; scanMs: number; salaryMax: number };
  now(): number;
  playerInfo(id: number): PlayerInfo | undefined;
  /** Character names, online or not. */
  names(ids: number[]): Promise<Map<number, string>>;
  online(characterId: number): boolean;
  log?(message: string, error?: unknown): void;
}

const modelName = (id: string) => models.vehicles.find(x => x.id === id)?.name ?? id;
export const TERMINAL_RESULT_MS = 3000;
const SEEN_SEQS = 64;
const MAX_DIGITS = 6;
type Tab = 'members' | 'grades' | 'account' | 'bills' | 'vehicles' | 'dues' | 'agency';
type Screen =
  | { kind: 'scan'; endsAt: number }
  | { kind: 'duty' }
  | { kind: 'list' }
  | { kind: 'amount'; rank: number; digits: string }
  | { kind: 'confirm'; target: number }
  | { kind: 'result'; ok: boolean; text: string; detail: string; until: number; end: boolean };
type Session = {
  machineId: string; user: number; characterId: number; name: string; locale: Locale;
  tab: Tab; first: number; screen: Screen; lastActive: number; busy: boolean;
  rows: TerminalRow[]; targets: number[]; plates?: string[];
};

/**
 * Sessions of the organisation and agency terminals, driven by the server like
 * the bank machines: one user per terminal, the client only sends presses.
 */
export function createTerminalSessions(d: TerminalDeps) {
  const sessions = new Map<string, Session>();
  const seen = new Map<number, number[]>();
  const shown = new Map<string, string>();
  const log = d.log ?? (() => {});
  const t = (s: Pick<Session, 'locale'>, key: string, vars?: Record<string, string | number>) => d.i18n.t(s.locale, key, vars);

  function fresh(playerId: number, seq: number): boolean {
    const list = seen.get(playerId) ?? [];
    if (list.includes(seq)) return false;
    list.push(seq);
    if (list.length > SEEN_SEQS) list.shift();
    seen.set(playerId, list);
    return true;
  }
  const inRange = (info: PlayerInfo, m: Machine) => info.dimension === m.dimension
    && Math.hypot(info.position.x - m.x, info.position.y - m.y, info.position.z - m.z) <= d.config.useRange;
  const roleOf = (m: Machine | undefined): TerminalRole | undefined => (m?.role === 'org' || m?.role === 'agency' ? m.role : undefined);
  const orgOf = (m: Machine): Org | undefined => (m.organizationId ? d.jobs.org(m.organizationId) : undefined);
  const memberOf = (org: Org, characterId: number): Member | undefined => d.jobs.members(org.id).find(m => m.characterId === characterId);
  const title = (m: Machine, locale: Locale | undefined) => (m.role === 'agency' ? d.i18n.t(locale, 'jobs.terminal.agency') : orgOf(m)?.name ?? '');
  const refusal = (s: Session, r: { ok: false; reason: string }) => t(s, `jobs.refusal.${r.reason}`);

  function result(s: Session, ok: boolean, text: string, detail = '', end = false) {
    s.screen = { kind: 'result', ok, text, detail, until: d.now() + TERMINAL_RESULT_MS, end };
  }
  function tabsOf(s: Session, m: Machine): Tab[] {
    if (m.role === 'agency') return ['agency'];
    const org = orgOf(m);
    if (!org) return [];
    const me = memberOf(org, s.characterId);
    if (!me) return [];
    const has = (r: Parameters<typeof hasRight>[2]) => hasRight(org, me.rank, r);
    const tabs: Tab[] = ['members'];
    if (org.kind === 'company' && has('salaries')) tabs.push('grades');
    if (org.accountNumber && has('account')) tabs.push('account');
    if (org.accountNumber && (has('invoice') || has('fine'))) tabs.push('bills');
    if (d.vehicles && org.kind !== 'free' && me.rank === topRank(org)) tabs.push('vehicles');
    if (d.bills.dueOfOrg && org.accountNumber && has('account')) tabs.push('dues');
    return tabs;
  }

  /** Builds the rows of the current tab; asynchronous parts (names, history) mark the session busy. */
  async function load(s: Session, m: Machine): Promise<void> {
    s.busy = true;
    try {
      const word = (k: string, vars?: Record<string, string | number>) => t(s, `jobs.terminal.${k}`, vars);
      if (s.tab === 'agency') {
        const mine = new Set(d.jobs.membershipsOf(s.characterId).map(x => x.orgId));
        const free = d.jobs.orgs().filter(o => o.kind === 'free' && !o.closed);
        s.targets = free.map(o => o.id);
        s.rows = free.map(o => {
          const held = mine.has(o.id), onDuty = d.jobs.isOnDuty(s.characterId, o.id);
          const salary = `${word('salary')} ${formatAmount(o.grades[0]?.salary ?? 0, s.locale)} €$`;
          return {
            text: o.name, sub: held ? `${salary} · ${word(onDuty ? 'onDuty' : 'offDutyState')}` : salary,
            actions: held ? [
              { id: onDuty ? 'dutyoff' : 'dutyon', label: word(onDuty ? 'dutyOffBtn' : 'dutyOn') },
              { id: 'leave', label: word('leave') },
            ] : [{ id: 'take', label: word('take') }],
          };
        });
        return;
      }
      const org = orgOf(m)!;
      const me = memberOf(org, s.characterId)!;
      if (s.tab === 'members') {
        const list = d.jobs.members(org.id).sort((a, b) => b.rank - a.rank || a.characterId - b.characterId);
        const names = await d.names(list.map(x => x.characterId));
        s.targets = list.map(x => x.characterId);
        s.rows = list.map(x => {
          const grade = org.grades.find(g => g.rank === x.rank)?.name ?? String(x.rank);
          const state = d.online(x.characterId) ? (d.jobs.isOnDuty(x.characterId, org.id) ? word('onDuty') : word('online')) : word('offline');
          const actions: TerminalRow['actions'] = [];
          if (x.characterId !== s.characterId) {
            if (hasRight(org, me.rank, 'promote') && canSetRank(org, me, x, x.rank + 1).ok) actions.push({ id: 'up', label: word('up') });
            if (hasRight(org, me.rank, 'promote') && x.rank > 0 && canSetRank(org, me, x, x.rank - 1).ok) actions.push({ id: 'down', label: word('down') });
            if (hasRight(org, me.rank, 'fire') && x.rank < me.rank) actions.push({ id: 'fire', label: word('fire') });
          }
          return { text: names.get(x.characterId) ?? `#${x.characterId}`, sub: `${grade} · ${state}`, actions };
        });
      } else if (s.tab === 'grades') {
        const grades = [...org.grades].sort((a, b) => b.rank - a.rank);
        s.targets = grades.map(g => g.rank);
        s.rows = grades.map(g => ({
          text: g.name, sub: `${formatAmount(g.salary, s.locale)} €$`,
          actions: canSetSalary(org, me, g.rank, 0, d.config.salaryMax).ok ? [{ id: 'salary', label: word('salaryBtn') }] : [],
        }));
      } else if (s.tab === 'account') {
        const acc = d.money.byNumber(org.accountNumber!);
        const history = await d.money.history(org.accountNumber!, 0, TERMINAL_ROWS - 1);
        s.targets = [];
        s.rows = [
          { text: `${word('balance')} ${formatAmount(acc?.balance ?? 0, s.locale)} €$`, sub: org.accountNumber!, actions: [] },
          ...history.map(h => ({ text: `${h.amount > 0 ? '+' : ''}${formatAmount(h.amount, s.locale)} €$`, sub: `${formatAt(h.at)} · ${h.reason ?? ''}`, actions: [] })),
        ];
      } else if (s.tab === 'vehicles') {
        const list = d.vehicles?.ofOrg(org.id) ?? [];
        const ranks = org.grades.map(g => g.rank);
        const low = Math.min(...ranks); const high = Math.max(...ranks);
        s.targets = list.map((_, i) => i); s.plates = list.map(v => v.plate);
        s.rows = list.map(v => {
          const min = Math.max(low, Math.min(high, v.minRank));
          const grade = org.grades.find(g => g.rank === min)?.name ?? String(min);
          const actions: TerminalRow['actions'] = [];
          if (min < high) actions.push({ id: 'raise', label: word('up') });
          if (min > low) actions.push({ id: 'lower', label: word('down') });
          return { text: `${modelName(v.model)} · ${v.plate}`, sub: `${word(`loc.${v.location}`)} · ${word('minGrade', { grade })}`, actions };
        });
      } else if (s.tab === 'dues') {
        const list = d.bills.dueOfOrg?.(org.id) ?? [];
        s.targets = list.map(b => b.id);
        s.rows = list.map(b => ({
          text: `${word(b.kind)} · ${formatAmount(b.amount, s.locale)} €$`,
          sub: [d.jobs.org(b.orgId)?.name ?? '', b.plate ?? '', b.chipSerial ?? '', b.reason].filter(Boolean).join(' · '),
          actions: [{ id: 'pay', label: word('pay') }],
        }));
      } else {
        const due = d.jobs.can(s.characterId, org.id, 'invoice').ok || d.jobs.can(s.characterId, org.id, 'fine').ok;
        const list = d.bills.ofOrg(org.id, 'due');
        s.targets = list.map(b => b.id);
        s.rows = list.map(b => ({
          text: `${word(b.kind)} · ${formatAmount(b.amount, s.locale)} €$`, sub: `${formatAt(b.createdAt)} · ${b.reason}`,
          actions: due && d.jobs.can(s.characterId, org.id, b.kind).ok ? [{ id: 'cancel', label: word('cancelBill') }] : [],
        }));
      }
      s.first = Math.min(s.first, Math.max(0, Math.floor((s.rows.length - 1) / TERMINAL_ROWS) * TERMINAL_ROWS));
    } catch (error) {
      log('CyberRP: [jobs] terminal load failed', error);
      s.rows = []; s.targets = [];
    } finally { s.busy = false; }
  }

  /** After the scan: access check, then the first tab. */
  function enter(s: Session, m: Machine) {
    if (m.role === 'org') {
      const org = orgOf(m);
      if (!org || org.closed) return result(s, false, t(s, 'jobs.terminal.denied'), '', true);
      const me = memberOf(org, s.characterId);
      if (!me) return result(s, false, t(s, 'jobs.terminal.denied'), '', true);
      if (org.kind !== 'faction' && !d.jobs.isOnDuty(s.characterId, org.id)) { s.screen = { kind: 'duty' }; return; }
    }
    openTabs(s, m);
  }
  function openTabs(s: Session, m: Machine) {
    s.tab = tabsOf(s, m)[0]!;
    s.first = 0;
    s.screen = { kind: 'list' };
    void load(s, m);
  }
  function onDuty(s: Session, m: Machine, b: Button) {
    if (b === 'cancel' || b === 'back') { sessions.delete(s.machineId); return; }
    if (b !== 'duty:on' || m.role !== 'org' || m.organizationId == null) return;
    const org = orgOf(m);
    if (org?.kind === 'faction') return;
    const r = d.jobs.setDuty(s.characterId, m.organizationId, true);
    if (r.ok) openTabs(s, m); else result(s, false, refusal(s, r), '', true);
  }
  function canEndDuty(s: Session, m: Machine): boolean {
    const org = orgOf(m);
    return m.role === 'org' && !!org && !org.closed && org.kind !== 'faction'
      && !!memberOf(org, s.characterId) && d.jobs.isOnDuty(s.characterId, org.id);
  }
  async function run(s: Session, m: Machine, op: Promise<JobsResult>, okText: string) {
    s.busy = true;
    let r: JobsResult;
    try { r = await op; } catch (error) { log('CyberRP: [jobs] terminal action failed', error); r = { ok: false, reason: 'closed' }; }
    s.busy = false;
    if (r.ok) result(s, true, okText); else result(s, false, refusal(s, r));
  }

  function onList(s: Session, m: Machine, b: Button) {
    if (b === 'duty:off') {
      if (!canEndDuty(s, m) || m.organizationId == null) return;
      const r = d.jobs.setDuty(s.characterId, m.organizationId, false);
      result(s, r.ok, r.ok ? t(s, 'jobs.terminal.dutyEnded') : refusal(s, r), '', true);
      return;
    }
    if (b === 'up') { s.first = Math.max(0, s.first - TERMINAL_ROWS); return; }
    if (b === 'down') { if (s.first + TERMINAL_ROWS < s.rows.length) s.first += TERMINAL_ROWS; return; }
    const tab = /^ttab:([a-z]+)$/.exec(b)?.[1] as Tab | undefined;
    if (tab) { if (tabsOf(s, m).includes(tab) && tab !== s.tab) { s.tab = tab; s.first = 0; void load(s, m); } return; }
    const row = /^trow:(\d+):([a-z]+)$/.exec(b);
    if (!row) return;
    const index = s.first + Number(row[1]);
    const action = row[2]!;
    if (!s.rows[index]?.actions.some(a => a.id === action)) return;
    const target = s.targets[index]!;
    const by = { characterId: s.characterId };
    const org = orgOf(m);
    switch (action) {
      case 'dutyon': case 'dutyoff': return void run(s, m, Promise.resolve(d.jobs.setDuty(s.characterId, target, action === 'dutyon')), t(s, action === 'dutyon' ? 'jobs.terminal.dutyStarted' : 'jobs.terminal.dutyEnded'));
      case 'take': return void run(s, m, d.jobs.join(target, s.characterId), t(s, 'jobs.terminal.taken'));
      case 'leave': return void run(s, m, d.jobs.remove(target, s.characterId, 'self'), t(s, 'jobs.terminal.left'));
      case 'up': case 'down': {
        const x = d.jobs.members(org!.id).find(y => y.characterId === target);
        if (!x) return;
        return void run(s, m, d.jobs.setRank(org!.id, target, x.rank + (action === 'up' ? 1 : -1), by), t(s, 'jobs.terminal.rankChanged'));
      }
      case 'fire': s.screen = { kind: 'confirm', target }; return;
      case 'salary': s.screen = { kind: 'amount', rank: target, digits: '' }; return;
      case 'raise': case 'lower': {
        const v = d.vehicles?.ofOrg(org!.id).find(x => x.plate === s.plates?.[index]);
        const ranks = org!.grades.map(g => g.rank).sort((a, b) => a - b);
        if (!v || !d.vehicles) return;
        const at = ranks.findIndex(r => r >= v.minRank);
        const next = ranks[Math.max(0, Math.min(ranks.length - 1, (at < 0 ? ranks.length - 1 : at) + (action === 'raise' ? 1 : -1)))]!;
        return void run(s, m, d.vehicles.setMinRank(v.plate, next) as Promise<JobsResult>, t(s, 'jobs.terminal.minGradeSet'));
      }
      case 'pay': {
        if (!d.bills.payFromOrg) return;
        return void run(s, m, d.bills.payFromOrg(target, { characterId: s.characterId, can: (o, r) => d.jobs.can(s.characterId, o, r).ok }) as Promise<JobsResult>,
          t(s, 'jobs.terminal.billPaid'));
      }
      case 'cancel': return void run(s, m, d.bills.cancel(target, { characterId: s.characterId, can: (o, r) => d.jobs.can(s.characterId, o, r).ok }), t(s, 'jobs.terminal.billCancelled'));
    }
  }
  function onAmount(s: Session, m: Machine, sc: Extract<Screen, { kind: 'amount' }>, b: Button) {
    if (/^key:\d$/.test(b)) { if (sc.digits.length < MAX_DIGITS) sc.digits = (sc.digits + b.slice(4)).replace(/^0+(?=\d)/, ''); return; }
    if (b === 'key:clear') { sc.digits = ''; return; }
    if (b === 'key:back') { sc.digits = sc.digits.slice(0, -1); return; }
    if (b === 'cancel' || b === 'back') { s.screen = { kind: 'list' }; return; }
    if (b !== 'validate' || sc.digits === '') return;
    void run(s, m, d.jobs.setSalary(orgOf(m)!.id, sc.rank, Number(sc.digits), { characterId: s.characterId }), t(s, 'jobs.terminal.salarySet'));
  }
  function onConfirm(s: Session, m: Machine, sc: Extract<Screen, { kind: 'confirm' }>, b: Button) {
    if (b === 'cancel' || b === 'back') { s.screen = { kind: 'list' }; return; }
    if (b !== 'confirm') return;
    void run(s, m, d.jobs.remove(orgOf(m)!.id, sc.target, { characterId: s.characterId }), t(s, 'jobs.terminal.fired'));
  }

  function render(s: Session, m: Machine): TerminalView {
    const head = title(m, s.locale);
    const sc = s.screen;
    switch (sc.kind) {
      case 'scan': return { kind: 'scan', title: head, name: s.name, endsAt: sc.endsAt };
      case 'duty': return {
        kind: 'duty', title: head, heading: t(s, 'jobs.terminal.offDutyTitle'), detail: t(s, 'jobs.terminal.offDutyDetail'),
        take: t(s, 'jobs.terminal.takeDuty'), cancel: t(s, 'jobs.terminal.cancel'),
      };
      case 'list': return {
        kind: 'list', title: head, heading: t(s, `jobs.terminal.tab.${s.tab}`),
        tabs: tabsOf(s, m).map(id => ({ id, label: t(s, `jobs.terminal.tab.${id}`), active: id === s.tab })),
        rows: s.rows.slice(s.first, s.first + TERMINAL_ROWS), first: s.first, more: s.first + TERMINAL_ROWS < s.rows.length,
        empty: t(s, 'jobs.terminal.empty'),
        ...(canEndDuty(s, m) ? { dutyOff: t(s, 'jobs.terminal.endDuty') } : {}),
      };
      case 'amount': {
        const g = orgOf(m)?.grades.find(x => x.rank === sc.rank);
        return { kind: 'amount', title: head, heading: t(s, 'jobs.terminal.salaryOf', { grade: g?.name ?? '' }), digits: sc.digits };
      }
      case 'confirm': return { kind: 'confirm', title: head, heading: t(s, 'jobs.terminal.confirmFire'), detail: s.rows[s.targets.indexOf(sc.target)]?.text ?? '' };
      case 'result': return { kind: 'result', title: head, ok: sc.ok, text: sc.text, detail: sc.detail };
    }
  }
  function view(machineId: string): { view: MachineView; user: number | null } {
    const m = d.machines.get(machineId);
    const role = roleOf(m) ?? 'agency';
    const s = sessions.get(machineId);
    if (m && s) return { view: { screen: 'terminal', role, terminal: render(s, m) }, user: s.user };
    // Nobody uses the terminal: its idle screen is in the server's default language.
    const head = m ? title(m, undefined) : '';
    return { view: { screen: 'terminal', role, terminal: { kind: 'idle', title: head, start: d.i18n.t(undefined, 'jobs.terminal.start'), ...(m?.role === 'agency' ? { agency: true as const } : {}) } }, user: null };
  }

  return {
    handles: (machineId: string) => roleOf(d.machines.get(machineId)) !== undefined,
    press(playerId: number, machineId: string, button: Button, seq: number): void {
      if (!fresh(playerId, seq)) return;
      const m = d.machines.get(machineId);
      const info = d.playerInfo(playerId);
      if (!m || !roleOf(m) || !m.enabled || !info || !inRange(info, m)) return;
      const s = sessions.get(machineId);
      const now = d.now();
      if (!s) {
        if (button !== 'start') return;
        for (const other of sessions.values()) if (other.user === playerId) sessions.delete(other.machineId);
        sessions.set(machineId, {
          machineId, user: playerId, characterId: info.characterId, name: info.name, locale: info.locale,
          tab: 'members', first: 0, screen: { kind: 'scan', endsAt: now + d.config.scanMs }, lastActive: now, busy: false, rows: [], targets: [],
        });
        return;
      }
      if (s.user !== playerId || s.characterId !== info.characterId) return;
      s.lastActive = now;
      if (button === 'quit') { sessions.delete(machineId); return; }
      if (s.busy) return;
      const sc = s.screen;
      switch (sc.kind) {
        case 'duty': return void onDuty(s, m, button);
        case 'list': onList(s, m, button); return;
        case 'amount': onAmount(s, m, sc, button); return;
        case 'confirm': onConfirm(s, m, sc, button); return;
        case 'scan': case 'result': return;
      }
    },
    tick(): string[] {
      const now = d.now();
      for (const s of [...sessions.values()]) {
        const m = d.machines.get(s.machineId);
        const info = d.playerInfo(s.user);
        if (!m || !m.enabled || !info || info.characterId !== s.characterId || !inRange(info, m) || now - s.lastActive > d.config.idleSeconds * 1000) {
          sessions.delete(s.machineId); continue;
        }
        if (s.screen.kind === 'scan' && now >= s.screen.endsAt) enter(s, m);
        else if (s.screen.kind === 'result' && now >= s.screen.until) {
          if (s.screen.end) sessions.delete(s.machineId);
          else { s.screen = { kind: 'list' }; void load(s, m); }
        }
      }
      const changed: string[] = [];
      for (const id of sessions.keys()) {
        const json = JSON.stringify(view(id).view);
        if (shown.get(id) !== json) { shown.set(id, json); changed.push(id); }
      }
      for (const id of [...shown.keys()]) if (!sessions.has(id)) { shown.delete(id); changed.push(id); }
      return changed;
    },
    drop(playerId: number): void {
      seen.delete(playerId);
      for (const s of [...sessions.values()]) if (s.user === playerId) sessions.delete(s.machineId);
    },
    view,
    /** Test hook: wait for pending loads and actions. */
    busy: (machineId: string) => sessions.get(machineId)?.busy ?? false,
  };
}
export type TerminalSessions = ReturnType<typeof createTerminalSessions>;
