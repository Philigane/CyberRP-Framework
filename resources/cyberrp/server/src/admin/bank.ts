import type { Locale, RPPlayer } from '@cyberrp/sdk/types';
import type {
  BankAccountView, BankAction, BankMachineView, BankResult,
} from '../../../shared/admin-tools';
import type { MachineRegistry } from '../money/machines';
import type { Account, Refusal } from '../money/rules';
import type { MoneyService, OpResult } from '../money/service';
import type { Permission } from './permissions';

type Pos = { x: number; y: number; z: number };

export interface AdminBankDeps {
  allowed(id: number, permission: Permission): RPPlayer | undefined;
  money: Pick<MoneyService, 'byNumber' | 'accountsOf' | 'credit' | 'debit' | 'history' | 'openCompany' | 'setHolders' | 'closeAccount'>;
  machines: Pick<MachineRegistry, 'all' | 'get' | 'setDropPoint' | 'setModel' | 'remove'>;
  /** Where the admin stands and looks; undefined when not in the world. */
  pose(id: number): { position: Pos; yaw: number; dimension: number } | undefined;
  teleport(id: number, position: Pos, dimension: number): void | false;
  /** Character names; only ever reaches the requesting admin. */
  characters: {
    names(ids: number[]): Promise<Map<number, string>>;
    /** Ids of those that exist and are not deleted. */
    exist(ids: number[]): Promise<Set<number>>;
    /** Up to 10 existing (not deleted) characters whose name matches. */
    find(query: string): Promise<{ id: number; name: string }[]>;
    search(query: string): Promise<number[]>;
  };
  t(locale: Locale | undefined, key: string, vars?: Record<string, string | number>): string;
  log(message: string, error?: unknown): void;
}

const HISTORY_PAGE = 20;
const NUMBER = /^MB-\d{4}-\d{4}$/i;
const REASON_MAX = 120;
const LABEL_MAX = 64;

/** F7 « Banque »: machines and accounts. Every action needs the `bank` permission and is logged. */
export function createAdminBank(d: AdminBankDeps) {
  const fail = (admin: RPPlayer | undefined, reason: string, key = `money.admin.${reason}`, vars?: Record<string, string | number>): BankResult =>
    ({ ok: false, reason, message: d.t(admin?.locale, key, vars) });
  const refused = (admin: RPPlayer, refusal: Refusal): BankResult =>
    ({ ok: false, reason: refusal.reason, message: d.t(admin.locale, `money.refusal.${refusal.reason}`) });
  const result = (admin: RPPlayer, r: OpResult): BankResult =>
    r.ok ? { ok: true, balance: r.balance } : refused(admin, r);

  /** Undefined when the holders are fine, otherwise the localized refusal. */
  async function holdersRefusal(admin: RPPlayer, holders: number[]): Promise<BankResult | undefined> {
    if (holders.length === 0) return fail(admin, 'noHolder');
    const known = await d.characters.exist(holders);
    const bad = holders.find(id => !known.has(id));
    return bad === undefined ? undefined : fail(admin, 'badHolder', 'money.admin.badHolder', { id: bad });
  }

  async function accountViews(accounts: Account[]): Promise<BankAccountView[]> {
    const names = await d.characters.names([...new Set(accounts.flatMap(a => a.holders))]);
    return accounts.map(a => ({
      number: a.number, kind: a.kind, label: a.label, balance: a.balance, closed: a.closed,
      holders: a.holders.map(id => ({ id, name: names.get(id) ?? `#${id}` })),
    }));
  }

  function machineViews(admin: RPPlayer): BankMachineView[] {
    const pose = d.pose(admin.id);
    return d.machines.all().map(m => ({
      id: m.id, source: m.source, role: m.role, enabled: m.enabled, model: m.model,
      x: m.x, y: m.y, z: m.z, dimension: m.dimension,
      distance: pose && pose.dimension === m.dimension
        ? Math.round(Math.hypot(m.x - pose.position.x, m.y - pose.position.y, m.z - pose.position.z) * 10) / 10 : null,
    })).sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  }

  async function run(admin: RPPlayer, action: BankAction): Promise<BankResult> {
    const who = `CyberRP: admin ${admin.accountId} `;
    switch (action.action) {
      case 'bank.machines.list':
        return { ok: true, machines: machineViews(admin) };
      case 'bank.machines.teleport': {
        const m = d.machines.get(action.id);
        if (!m) return fail(admin, 'notFound');
        if (d.teleport(admin.id, { x: m.x, y: m.y, z: m.z }, m.dimension) === false) return fail(admin, 'travelBlocked');
        d.log(`${who}teleported to bank machine ${m.id}`);
        return { ok: true };
      }
      case 'bank.machines.dropPoint': {
        const m = d.machines.get(action.id);
        if (!m || m.source !== 'drop_point' || (action.enabled === undefined && action.role === undefined)) return fail(admin, 'notFound');
        await d.machines.setDropPoint(action.id, {
          ...(action.enabled === undefined ? {} : { enabled: action.enabled }),
          ...(action.role === undefined ? {} : { role: action.role }),
        }, admin.accountId);
        d.log(`${who}set drop point ${action.id}: enabled=${String(action.enabled)} role=${String(action.role)}`);
        return { ok: true, machines: machineViews(admin) };
      }
      // Dormant until the placing lot: placed machines are not loaded, so these two answer notFound.
      case 'bank.machines.model': {
        const model = action.model.trim();
        if (!model.toLowerCase().endsWith('.ent')) return fail(admin, 'model', 'money.admin.badModel');
        if (d.machines.get(action.id)?.source !== 'placed') return fail(admin, 'notFound');
        await d.machines.setModel(action.id, model);
        d.log(`${who}changed the model of bank machine ${action.id} to ${model}`);
        return { ok: true, machines: machineViews(admin) };
      }
      case 'bank.machines.remove':
        if (d.machines.get(action.id)?.source !== 'placed') return fail(admin, 'notFound');
        await d.machines.remove(action.id);
        d.log(`${who}removed bank machine ${action.id}`);
        return { ok: true, machines: machineViews(admin) };
      case 'bank.accounts.find': {
        const query = action.query.trim();
        let found: Account[] = [];
        if (NUMBER.test(query)) {
          const acc = d.money.byNumber(query.toUpperCase());
          if (acc) found = [acc];
        } else if (query) {
          const byNumber = new Map<string, Account>();
          for (const id of await d.characters.search(query)) {
            // Closed ones too: a deleted character's balance stays there for the admin to recover.
            for (const acc of d.money.accountsOf(id, { closed: true })) byNumber.set(acc.number, acc);
          }
          found = [...byNumber.values()];
        }
        d.log(`${who}searched bank accounts for "${query}"`);
        return { ok: true, accounts: await accountViews(found) };
      }
      case 'bank.accounts.adjust': {
        const reason = action.reason.trim();
        if (!reason || reason.length > REASON_MAX) return fail(admin, 'reason');
        if (!Number.isSafeInteger(action.amount) || action.amount === 0) return fail(admin, 'amount', 'money.refusal.amount');
        const actor = { accountId: admin.accountId, source: 'cyberrp' };
        const r = action.amount > 0
          ? d.money.credit(action.number, action.amount, actor, reason)
          : d.money.debit(action.number, -action.amount, actor, reason, { allowClosed: true });
        if (r.ok) d.log(`${who}${action.amount > 0 ? 'credited' : 'debited'} ${action.number} by ${Math.abs(action.amount)}: ${reason}`);
        return result(admin, r);
      }
      case 'bank.accounts.history': {
        if (!d.money.byNumber(action.number)) return fail(admin, 'notFound', 'money.refusal.notFound');
        const rows = await d.money.history(action.number, action.offset, HISTORY_PAGE + 1);
        d.log(`${who}read the history of ${action.number}`);
        return {
          ok: true, more: rows.length > HISTORY_PAGE,
          history: rows.slice(0, HISTORY_PAGE).map(r => ({
            id: r.id, at: r.at.toISOString(), kind: r.kind, amount: r.amount, balanceAfter: r.balanceAfter,
            counterpart: r.counterpart, reason: r.reason,
          })),
        };
      }
      case 'bank.characters.find': {
        const query = action.query.trim();
        d.log(`${who}searched characters for "${query}"`);
        return { ok: true, characters: query ? await d.characters.find(query) : [] };
      }
      case 'bank.company.open': {
        const label = action.label.trim();
        if (!label || label.length > LABEL_MAX) return fail(admin, 'label');
        const badOpen = await holdersRefusal(admin, action.holders);
        if (badOpen) return badOpen;
        const opened = await d.money.openCompany(label, action.holders, { accountId: admin.accountId, source: 'cyberrp' });
        if (opened.ok) d.log(`${who}opened company account ${String(opened.number)} "${label}" for [${action.holders.join(', ')}]`);
        return { ...result(admin, opened), number: opened.number };
      }
      case 'bank.company.holders': {
        const acc = d.money.byNumber(action.number);
        if (acc?.kind !== 'company') return fail(admin, 'notFound', 'money.refusal.notFound');
        const badSet = await holdersRefusal(admin, action.holders);
        if (badSet) return badSet;
        const r = await d.money.setHolders(action.number, action.holders, { accountId: admin.accountId, source: 'cyberrp' });
        if (r.ok) d.log(`${who}set the holders of ${action.number} to [${action.holders.join(', ')}]`);
        return result(admin, r);
      }
      case 'bank.company.close': {
        const reason = action.reason.trim();
        if (!reason || reason.length > REASON_MAX) return fail(admin, 'reason');
        const acc = d.money.byNumber(action.number);
        if (acc?.kind !== 'company') return fail(admin, 'notFound', 'money.refusal.notFound');
        if (!acc.closed && acc.balance !== 0) return fail(admin, 'notEmpty', 'money.admin.closeNotEmpty', { balance: acc.balance });
        const r = d.money.closeAccount(action.number, { accountId: admin.accountId, source: 'cyberrp' }, reason);
        if (r.ok) d.log(`${who}closed company account ${action.number}: ${reason}`);
        return result(admin, r);
      }
    }
  }

  return {
    async execute(id: number, action: BankAction): Promise<BankResult> {
      const admin = d.allowed(id, 'bank');
      if (!admin) return fail(undefined, 'forbidden');
      if (action.action === 'bank.machines.teleport' && !d.allowed(id, 'teleport')) return fail(admin, 'forbidden');
      try {
        return await run(admin, action);
      } catch (error) {
        d.log(`CyberRP: admin bank action failed (${action.action})`, error);
        return fail(admin, 'failed');
      }
    },
  };
}

export type AdminBank = ReturnType<typeof createAdminBank>;
