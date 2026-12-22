import type { Locale } from '@cyberrp/sdk/types';
import models from '../../../shared/admin-catalog.json';
import type { Button, MachineView } from '../../../shared/money';
import { TERMINAL_ROWS, type TerminalRow, type TerminalView } from '../../../shared/terminal';
import type { Garage, OwnedVehicle, Pose } from '../../../shared/vehicles';
import type { CyberRPConfig } from '../config/config';
import type { I18n } from '../i18n/i18n';
import type { JobsService } from '../jobs/service';
import type { Machine } from '../money/machines';
import type { MoneyService } from '../money/service';
import type { PlayerInfo } from '../money/session';
import { canStoreIn, canUseGarage, type MemberInfo } from './rules';
import type { VehicleService, VehResult } from './service';
import type { VehicleWorld } from './world';

export interface GarageDeps {
  vehicles: Pick<VehicleService, 'get' | 'all' | 'garage' | 'inGarage' | 'ofCharacter' | 'coOwners' | 'access' | 'driverChip'
    | 'setLocation' | 'issueChip' | 'relock'>;
  world: Pick<VehicleWorld, 'poseOf' | 'occupied' | 'nearest'>;
  jobs: Pick<JobsService, 'org' | 'membershipsOf' | 'isOnDuty' | 'can'>;
  money: Pick<MoneyService, 'accountsOf' | 'byNumber' | 'debit' | 'credit'>;
  machines: { get(id: string): Machine | undefined };
  i18n: Pick<I18n, 't'>;
  config: { useRange: number; idleSeconds: number; scanMs: number } & Pick<CyberRPConfig['vehicles'],
    'storeRange' | 'chipFee' | 'relockFee' | 'storeFee' | 'retrieveFee' | 'orgAutoChip'>;
  now(): number;
  playerInfo(id: number): PlayerInfo | undefined;
  /** « Localiser »: puts the native GPS destination of this player on the vehicle. */
  locate(playerId: number, pose: Pose): void;
  log?(message: string, error?: unknown): void;
}

export const GARAGE_RESULT_MS = 3000;
const SEEN_SEQS = 64;
const SPAWN_CLEAR = 4;
type Tab = 'retrieve' | 'store' | 'mine' | 'chips';
type Pay = 'chip' | 'relock';
type Screen =
  | { kind: 'scan'; endsAt: number }
  | { kind: 'list' }
  | { kind: 'confirm'; plate: string; pay: Pay }
  | { kind: 'result'; ok: boolean; text: string; detail: string; until: number; end: boolean };
type Session = {
  machineId: string; user: number; characterId: number; name: string; locale: Locale;
  tab: Tab; first: number; screen: Screen; lastActive: number; busy: boolean;
  rows: TerminalRow[]; targets: string[];
};

const modelName = (id: string) => models.vehicles.find(m => m.id === id)?.name ?? id;
const formatAmount = (n: number, locale: Locale) => n.toLocaleString(locale === 'fr' ? 'fr-FR' : locale === 'en' ? 'en-US' : locale);

/**
 * Garage terminals: world computers made into garages by the admin. Same
 * machinery as the organisation terminals (scan, one user, server-driven
 * screens); the views are the lot 6 `TerminalView`s, which the client draws.
 */
export function createGarageSessions(d: GarageDeps) {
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
  const garageOf = (m: Machine | undefined): Garage | undefined =>
    (m?.role === 'garage' && m.garageId ? d.vehicles.garage(m.garageId) : undefined);
  const title = (m: Machine) => garageOf(m)?.name ?? '';
  function members(characterId: number): MemberInfo[] {
    return d.jobs.membershipsOf(characterId).flatMap(x => {
      const org = d.jobs.org(x.orgId);
      return !org || org.closed ? [] : [{ orgId: x.orgId, rank: x.rank, kind: org.kind, onDuty: d.jobs.isOnDuty(characterId, x.orgId) }];
    });
  }
  /** Owner, co-owner, or anyone with garage access (valid chip, fleet member at the minimum grade). */
  function canHandle(v: OwnedVehicle, characterId: number): boolean {
    if (v.owner.kind === 'character' && v.owner.id === characterId) return true;
    if (d.vehicles.coOwners(v.plate).some(c => c.characterId === characterId)) return true;
    return d.vehicles.access(characterId, v.plate, 'garage', d.now());
  }
  /** Chips and locks: the registered owner, or an account holder of the owning organisation. */
  function payerOf(v: OwnedVehicle, characterId: number): string | undefined {
    if (v.owner.kind === 'character') {
      if (v.owner.id !== characterId) return undefined;
      return d.money.accountsOf(characterId).filter(a => a.kind === 'personal' && !a.closed).sort((a, b) => a.id - b.id)[0]?.number;
    }
    if (!d.jobs.can(characterId, v.owner.id, 'account').ok) return undefined;
    return d.jobs.org(v.owner.id)?.accountNumber ?? undefined;
  }
  function charge(s: Session, number: string | undefined, fee: number, reason: string): VehResult {
    if (fee <= 0) return { ok: true };
    if (!number) return { ok: false, reason: 'funds' };
    const r = d.money.debit(number, fee, { characterId: s.characterId, source: 'vehicles' }, reason);
    return r.ok ? { ok: true } : { ok: false, reason: 'funds' };
  }
  /** Charges, runs, and gives the fee back when the action itself is refused. */
  async function paid(s: Session, number: string | undefined, fee: number, reason: string, act: () => Promise<VehResult>): Promise<VehResult> {
    const c = charge(s, number, fee, reason);
    if (!c.ok) return c;
    const r = await act();
    if (!r.ok && fee > 0 && number) d.money.credit(number, fee, { characterId: s.characterId, source: 'vehicles' }, reason);
    return r;
  }
  const personal = (s: Session) =>
    d.money.accountsOf(s.characterId).filter(a => a.kind === 'personal' && !a.closed).sort((a, b) => a.id - b.id)[0]?.number;
  const where = (s: Session, v: OwnedVehicle) => {
    if (v.location === 'garage') return d.vehicles.garage(v.garageId ?? -1)?.name ?? t(s, 'vehicles.terminal.loc.garage');
    return t(s, `vehicles.terminal.loc.${v.location}`);
  };
  function result(s: Session, ok: boolean, text: string, detail = '', end = false) {
    s.screen = { kind: 'result', ok, text, detail, until: d.now() + GARAGE_RESULT_MS, end };
  }
  function tabs(s: Session): Tab[] {
    const list: Tab[] = ['retrieve', 'store', 'mine'];
    if (d.vehicles.all().some(v => payerOf(v, s.characterId) !== undefined || (v.owner.kind === 'character' && v.owner.id === s.characterId))) list.push('chips');
    return list;
  }

  function load(s: Session, m: Machine): void {
    const g = garageOf(m);
    if (!g) { s.rows = []; s.targets = []; return; }
    const word = (k: string, vars?: Record<string, string | number>) => t(s, `vehicles.terminal.${k}`, vars);
    let list: OwnedVehicle[] = [];
    const rowOf = (v: OwnedVehicle, sub: string, actions: TerminalRow['actions']): TerminalRow =>
      ({ text: `${modelName(v.model)} · ${v.plate}`, sub, actions });
    if (s.tab === 'retrieve') {
      list = d.vehicles.inGarage(g.id).filter(v => canHandle(v, s.characterId));
      s.rows = list.map(v => rowOf(v, v.locked ? word('locked') : word('unlocked'), [{ id: 'out', label: word('out') }]));
    } else if (s.tab === 'store') {
      const occupied = d.vehicles.inGarage(g.id).length;
      list = d.vehicles.all().filter(v => {
        if (v.location !== 'world' || d.world.occupied(v.plate) || !canHandle(v, s.characterId)) return false;
        const p = d.world.poseOf(v.plate);
        return !!p && p.dimension === g.spawn.dimension
          && Math.hypot(p.x - g.spawn.x, p.y - g.spawn.y, p.z - g.spawn.z) <= d.config.storeRange;
      });
      s.rows = list.map(v => {
        const fit = canStoreIn(g, v, occupied);
        return rowOf(v, fit === 'ok' ? word('nearby') : word(fit), fit === 'ok' ? [{ id: 'in', label: word('in') }] : []);
      });
    } else if (s.tab === 'mine') {
      list = d.vehicles.ofCharacter(s.characterId);
      s.rows = list.map(v => rowOf(v, where(s, v), v.location === 'world' ? [{ id: 'locate', label: word('locate') }] : []));
    } else {
      list = d.vehicles.all().filter(v => payerOf(v, s.characterId) !== undefined);
      s.rows = list.map(v => rowOf(v, where(s, v), [{ id: 'chip', label: word('chip') }, { id: 'relock', label: word('relock') }]));
    }
    s.targets = list.map(v => v.plate);
    s.first = Math.min(s.first, Math.max(0, Math.floor((s.rows.length - 1) / TERMINAL_ROWS) * TERMINAL_ROWS));
  }

  function enter(s: Session, m: Machine) {
    const g = garageOf(m);
    const mine = members(s.characterId);
    if (!g || !canUseGarage(g, s.characterId, mine)) return result(s, false, t(s, 'vehicles.terminal.denied'), '', true);
    const owner = g.owner;
    // A company garage serves its members on duty only, like its vehicles.
    if (owner?.kind === 'organization' && mine.some(x => x.orgId === owner.id && x.kind === 'company' && !x.onDuty))
      return result(s, false, t(s, 'vehicles.terminal.denied'), t(s, 'vehicles.terminal.offDuty'), true);
    s.tab = 'retrieve'; s.first = 0; s.screen = { kind: 'list' };
    load(s, m);
  }
  async function run(s: Session, op: () => Promise<VehResult>, okText: string) {
    s.busy = true;
    let r: VehResult;
    try { r = await op(); } catch (error) { log('CyberRP: [vehicles] garage action failed', error); r = { ok: false, reason: 'busy' }; }
    s.busy = false;
    if (r.ok) result(s, true, okText); else result(s, false, t(s, `vehicles.refusal.${r.reason}`));
  }

  function onList(s: Session, m: Machine, b: Button) {
    if (b === 'up') { s.first = Math.max(0, s.first - TERMINAL_ROWS); return; }
    if (b === 'down') { if (s.first + TERMINAL_ROWS < s.rows.length) s.first += TERMINAL_ROWS; return; }
    const tab = /^ttab:([a-z]+)$/.exec(b)?.[1] as Tab | undefined;
    if (tab) { if (tabs(s).includes(tab) && tab !== s.tab) { s.tab = tab; s.first = 0; load(s, m); } return; }
    const row = /^trow:(\d+):([a-z]+)$/.exec(b);
    if (!row) return;
    const index = s.first + Number(row[1]);
    const action = row[2]!;
    if (!s.rows[index]?.actions.some(a => a.id === action)) return;
    const plate = s.targets[index]!;
    const g = garageOf(m)!;
    switch (action) {
      case 'out': return void run(s, async () => {
        const v = d.vehicles.get(plate);
        if (!v || v.location !== 'garage' || v.garageId !== g.id || !canHandle(v, s.characterId)) return { ok: false, reason: 'notFound' };
        if (d.world.nearest(g.spawn, SPAWN_CLEAR)) return { ok: false, reason: 'busy' };
        const moved = await paid(s, personal(s), d.config.retrieveFee, t(s, 'vehicles.terminal.feeRetrieve', { plate }),
          () => d.vehicles.setLocation(plate, { location: 'world', pose: { ...g.spawn } }));
        if (moved.ok && d.config.orgAutoChip && v.owner.kind === 'organization' && d.vehicles.driverChip(s.characterId, plate) === null
          && d.vehicles.access(s.characterId, plate, 'lock', d.now())) {
          const chip = await d.vehicles.issueChip(plate, s.characterId, 'org');
          if (!chip.ok && chip.reason !== 'duplicate') log(`CyberRP: [vehicles] org chip for ${plate} refused: ${chip.reason}`);
        }
        return moved;
      }, t(s, 'vehicles.terminal.retrieved'));
      case 'in': return void run(s, async () => {
        const v = d.vehicles.get(plate);
        if (!v || v.location !== 'world' || d.world.occupied(plate) || !canHandle(v, s.characterId)) return { ok: false, reason: 'notFound' };
        const fit = canStoreIn(g, v, d.vehicles.inGarage(g.id).length);
        if (fit !== 'ok') return { ok: false, reason: fit };
        return paid(s, personal(s), d.config.storeFee, t(s, 'vehicles.terminal.feeStore', { plate }),
          () => d.vehicles.setLocation(plate, { location: 'garage', garageId: g.id, pose: d.world.poseOf(plate) ?? v.pose }));
      }, t(s, 'vehicles.terminal.stored'));
      case 'locate': {
        const pose = d.world.poseOf(plate);
        if (pose) { d.locate(s.user, pose); result(s, true, t(s, 'vehicles.terminal.located')); }
        return;
      }
      case 'chip': case 'relock': s.screen = { kind: 'confirm', plate, pay: action }; return;
    }
  }
  function onConfirm(s: Session, sc: Extract<Screen, { kind: 'confirm' }>, b: Button) {
    if (b === 'cancel' || b === 'back') { s.screen = { kind: 'list' }; return; }
    if (b !== 'confirm') return;
    const { plate, pay } = sc;
    void run(s, async () => {
      const v = d.vehicles.get(plate);
      const number = v && payerOf(v, s.characterId);
      if (!v || number === undefined) return { ok: false, reason: 'notOwner' };
      if (pay === 'chip' && d.vehicles.driverChip(s.characterId, plate) !== null) return { ok: false, reason: 'duplicate' };
      const fee = pay === 'chip' ? d.config.chipFee : d.config.relockFee;
      return paid(s, number, fee, t(s, pay === 'chip' ? 'vehicles.terminal.feeChip' : 'vehicles.terminal.feeRelock', { plate }),
        async () => { const r = await (pay === 'chip' ? d.vehicles.issueChip(plate, s.characterId, 'copy') : d.vehicles.relock(plate, s.characterId)); return r.ok ? { ok: true } : r; });
    }, t(s, pay === 'chip' ? 'vehicles.terminal.chipDone' : 'vehicles.terminal.relockDone'));
  }

  function render(s: Session, m: Machine): TerminalView {
    const head = title(m);
    const sc = s.screen;
    switch (sc.kind) {
      case 'scan': return { kind: 'scan', title: head, name: s.name, endsAt: sc.endsAt };
      case 'list': return {
        kind: 'list', title: head, heading: t(s, `vehicles.terminal.tab.${s.tab}`),
        tabs: tabs(s).map(id => ({ id, label: t(s, `vehicles.terminal.tab.${id}`), active: id === s.tab })),
        rows: s.rows.slice(s.first, s.first + TERMINAL_ROWS), first: s.first, more: s.first + TERMINAL_ROWS < s.rows.length,
        empty: t(s, 'vehicles.terminal.empty'),
      };
      case 'confirm': {
        const fee = sc.pay === 'chip' ? d.config.chipFee : d.config.relockFee;
        return { kind: 'confirm', title: head, heading: t(s, `vehicles.terminal.confirm.${sc.pay}`, { plate: sc.plate }),
          detail: t(s, 'vehicles.terminal.fee', { amount: formatAmount(fee, s.locale) }) };
      }
      case 'result': return { kind: 'result', title: head, ok: sc.ok, text: sc.text, detail: sc.detail };
    }
  }
  function view(machineId: string): { view: MachineView; user: number | null } {
    const m = d.machines.get(machineId);
    const s = sessions.get(machineId);
    if (m && s) return { view: { screen: 'terminal', role: 'garage', terminal: render(s, m) }, user: s.user };
    return { view: { screen: 'terminal', role: 'garage', terminal: { kind: 'idle', title: m ? title(m) : '', start: d.i18n.t(undefined, 'vehicles.terminal.start') } }, user: null };
  }

  return {
    handles: (machineId: string) => d.machines.get(machineId)?.role === 'garage',
    press(playerId: number, machineId: string, button: Button, seq: number): void {
      if (!fresh(playerId, seq)) return;
      const m = d.machines.get(machineId);
      const info = d.playerInfo(playerId);
      if (!m || m.role !== 'garage' || !m.enabled || !info || !inRange(info, m)) return;
      const s = sessions.get(machineId);
      const now = d.now();
      if (!s) {
        if (button !== 'start') return;
        for (const other of sessions.values()) if (other.user === playerId) sessions.delete(other.machineId);
        sessions.set(machineId, {
          machineId, user: playerId, characterId: info.characterId, name: info.name, locale: info.locale,
          tab: 'retrieve', first: 0, screen: { kind: 'scan', endsAt: now + d.config.scanMs }, lastActive: now, busy: false, rows: [], targets: [],
        });
        return;
      }
      if (s.user !== playerId || s.characterId !== info.characterId) return;
      s.lastActive = now;
      if (button === 'quit') { sessions.delete(machineId); return; }
      if (s.busy) return;
      const sc = s.screen;
      if (sc.kind === 'list') onList(s, m, button);
      else if (sc.kind === 'confirm') onConfirm(s, sc, button);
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
          else { s.screen = { kind: 'list' }; load(s, m); }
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
    busy: (machineId: string) => sessions.get(machineId)?.busy ?? false,
  };
}
export type GarageSessions = ReturnType<typeof createGarageSessions>;
