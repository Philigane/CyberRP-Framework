import type { Locale, RPPlayer } from '@cyberrp/sdk/types';
import type { JobsAdminAction, JobsAdminResult, JobsGradeInput } from '../../../shared/admin-tools';
import { RIGHTS, type Grade, type Right } from '../../../shared/jobs';
import type { Bills } from '../jobs/bills';
import type { Interactions } from '../jobs/interact';
import { topRank, type JobsResult } from '../jobs/rules';
import type { JobsService } from '../jobs/service';
import type { MachineRegistry } from '../money/machines';
import type { MoneyService } from '../money/service';
import type { Permission } from './permissions';

type Pos = { x: number; y: number; z: number };

export interface AdminJobsDeps {
  allowed(id: number, permission: Permission): RPPlayer | undefined;
  jobs: Pick<JobsService, 'orgs' | 'org' | 'members' | 'membershipsOf' | 'isOnDuty' | 'createOrg' | 'closeOrg' | 'setGrades' | 'join' | 'setRank' | 'setBoss' | 'remove'>;
  bills: Pick<Bills, 'ofOrg' | 'dueOf' | 'cancel'>;
  money: Pick<MoneyService, 'byNumber'>;
  machines: Pick<MachineRegistry, 'all' | 'get' | 'setDevice' | 'removeDevice'>;
  interactions: Pick<Interactions, 'act'>;
  pose(id: number): { position: Pos; dimension: number } | undefined;
  /** A loaded player: its character. */
  character(playerId: number): number | undefined;
  online(characterId: number): boolean;
  names(ids: number[]): Promise<Map<number, string>>;
  exist(ids: number[]): Promise<Set<number>>;
  t(locale: Locale | undefined, key: string, vars?: Record<string, string | number>): string;
  log(message: string, error?: unknown): void;
}

/** The admin must stand at the computer it makes into a terminal. */
export const TERMINAL_REACH = 5;
const isRight = (r: string): r is Right => (RIGHTS as readonly string[]).includes(r);
const grades = (input: JobsGradeInput[]): Grade[] | undefined =>
  input.every(g => g.rights.every(isRight)) ? input.map(g => ({ rank: g.rank, name: g.name.trim(), salary: g.salary, rights: g.rights.filter(isRight) })) : undefined;
const stamp = (d: Date) => d.toISOString().slice(0, 16).replace('T', ' ');

/** F7 « Organisations » and the `rpjob` / `rpjobtest` commands. Every action needs the `jobs` permission and is logged. */
export function createAdminJobs(d: AdminJobsDeps) {
  const fail = (admin: RPPlayer | undefined, reason: string): JobsAdminResult =>
    ({ ok: false, reason, message: d.t(admin?.locale, `jobs.admin.${reason}`) });
  const from = (admin: RPPlayer, r: JobsResult): JobsAdminResult =>
    (r.ok ? { ok: true } : { ok: false, reason: r.reason, message: d.t(admin.locale, `jobs.refusal.${r.reason}`) });

  /** Joins if needed, then sets the rank; the top rank names the boss (the old one steps down). */
  async function place(orgId: number, characterId: number, rank: number): Promise<JobsResult> {
    const org = d.jobs.org(orgId);
    if (!org || org.closed) return { ok: false, reason: 'closed' };
    if (!org.grades.some(g => g.rank === rank)) return { ok: false, reason: 'rankTooHigh' };
    if (!d.jobs.members(orgId).some(m => m.characterId === characterId)) {
      const joined = await d.jobs.join(orgId, characterId);
      if (!joined.ok) return joined;
    }
    if (rank === topRank(org) && org.kind !== 'free') return d.jobs.setBoss(orgId, characterId);
    return d.jobs.setRank(orgId, characterId, rank, 'admin');
  }

  async function run(admin: RPPlayer, a: JobsAdminAction): Promise<JobsAdminResult> {
    const who = `CyberRP: admin ${admin.accountId} `;
    switch (a.action) {
      case 'jobs.orgs.list':
        return {
          ok: true, orgs: d.jobs.orgs().sort((x, y) => x.id - y.id).map(o => ({
            id: o.id, kind: o.kind, name: o.name, authority: o.authority, accountNumber: o.accountNumber,
            balance: o.accountNumber ? d.money.byNumber(o.accountNumber)?.balance ?? null : null,
            closed: o.closed, members: d.jobs.members(o.id).length, grades: o.grades,
          })),
        };
      case 'jobs.orgs.create': {
        const g = grades(a.grades);
        if (!g) return fail(admin, 'grades');
        try {
          const org = await d.jobs.createOrg({ kind: a.kind, name: a.name, authority: a.authority, grades: g });
          d.log(`${who}created organisation ${org.id} "${org.name}" (${org.kind})`);
          return { ok: true, orgId: org.id };
        } catch (error) {
          d.log(`${who}could not create organisation "${a.name}"`, error);
          return fail(admin, 'invalid');
        }
      }
      case 'jobs.orgs.close': {
        const r = await d.jobs.closeOrg(a.orgId);
        if (r.ok) d.log(`${who}closed organisation ${a.orgId}`);
        return from(admin, r);
      }
      case 'jobs.grades.set': {
        const g = grades(a.grades);
        if (!g) return fail(admin, 'grades');
        const r = await d.jobs.setGrades(a.orgId, g);
        if (r.ok) d.log(`${who}set the grades of organisation ${a.orgId}`);
        return from(admin, r);
      }
      case 'jobs.members.list': {
        const list = d.jobs.members(a.orgId);
        const names = await d.names(list.map(m => m.characterId));
        return {
          ok: true, members: list.sort((x, y) => y.rank - x.rank || x.characterId - y.characterId).map(m => ({
            characterId: m.characterId, name: names.get(m.characterId) ?? `#${m.characterId}`, rank: m.rank,
            online: d.online(m.characterId), onDuty: d.jobs.isOnDuty(m.characterId, a.orgId),
          })),
        };
      }
      case 'jobs.members.add': {
        if (!(await d.exist([a.characterId])).has(a.characterId)) return fail(admin, 'noCharacter');
        const r = await d.jobs.join(a.orgId, a.characterId);
        if (r.ok) d.log(`${who}added character ${a.characterId} to organisation ${a.orgId}`);
        return from(admin, r);
      }
      case 'jobs.members.rank': {
        const r = await place(a.orgId, a.characterId, a.rank);
        if (r.ok) d.log(`${who}set character ${a.characterId} to rank ${a.rank} in organisation ${a.orgId}`);
        return from(admin, r);
      }
      case 'jobs.members.remove': {
        const r = await d.jobs.remove(a.orgId, a.characterId, 'admin');
        if (r.ok) d.log(`${who}removed character ${a.characterId} from organisation ${a.orgId}`);
        return from(admin, r);
      }
      case 'jobs.members.boss': {
        const r = await d.jobs.setBoss(a.orgId, a.characterId);
        if (r.ok) d.log(`${who}named character ${a.characterId} boss of organisation ${a.orgId}`);
        return from(admin, r);
      }
      case 'jobs.terminals.list': {
        const pose = d.pose(admin.id);
        return {
          ok: true, terminals: d.machines.all().filter(m => m.role === 'org' || m.role === 'agency').map(m => ({
            id: m.id, role: m.role as 'org' | 'agency', orgId: m.organizationId ?? null,
            orgName: m.organizationId ? d.jobs.org(m.organizationId)?.name ?? null : null, x: m.x, y: m.y, z: m.z,
            distance: pose && pose.dimension === m.dimension
              ? Math.round(Math.hypot(m.x - pose.position.x, m.y - pose.position.y, m.z - pose.position.z) * 10) / 10 : null,
          })).sort((x, y) => (x.distance ?? Infinity) - (y.distance ?? Infinity)),
        };
      }
      case 'jobs.terminals.make': {
        const pose = d.pose(admin.id);
        const p = a.position;
        if (!pose || pose.dimension !== 0 || Math.hypot(p.x - pose.position.x, p.y - pose.position.y, p.z - pose.position.z) > TERMINAL_REACH) {
          return fail(admin, 'tooFar');
        }
        if (a.role === 'org' && !d.jobs.org(a.orgId ?? 0)) return fail(admin, 'notFound');
        const m = await d.machines.setDevice(p, a.role === 'org' ? { role: 'org', organizationId: a.orgId! } : { role: 'agency' }, admin.accountId);
        d.log(`${who}made ${m.id} a ${a.role} terminal${a.role === 'org' ? ` of organisation ${String(a.orgId)}` : ''}`);
        return { ok: true };
      }
      case 'jobs.terminals.remove': {
        const m = d.machines.get(a.id);
        if (!m || m.source !== 'device') return fail(admin, 'notFound');
        await d.machines.removeDevice(a.id);
        d.log(`${who}removed terminal ${a.id}`);
        return { ok: true };
      }
      case 'jobs.bills.list': {
        const list = a.orgId !== undefined ? d.bills.ofOrg(a.orgId) : a.characterId !== undefined ? d.bills.dueOf(a.characterId) : [];
        const names = await d.names([...new Set(list.flatMap(b => (b.debtorCharacterId === null ? [] : [b.debtorCharacterId])))]);
        return {
          ok: true, bills: list.sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime()).slice(0, 100).map(b => ({
            id: b.id, org: d.jobs.org(b.orgId)?.name ?? '', debtor: b.debtorOrgId !== null ? (d.jobs.org(b.debtorOrgId)?.name ?? `#org ${b.debtorOrgId}`) + (b.plate ? ` · ${b.plate}` : '')
              : names.get(b.debtorCharacterId!) ?? `#${b.debtorCharacterId}`,
            kind: b.kind, amount: b.amount, reason: b.reason, state: b.state, at: stamp(b.createdAt),
          })),
        };
      }
      case 'jobs.bills.cancel': {
        const r = await d.bills.cancel(a.billId, 'admin');
        if (r.ok) d.log(`${who}cancelled bill ${a.billId}`);
        return from(admin, r);
      }
    }
  }

  return {
    async execute(id: number, action: JobsAdminAction): Promise<JobsAdminResult> {
      const admin = d.allowed(id, 'jobs');
      if (!admin) return fail(undefined, 'forbidden');
      try {
        const result = await run(admin, action);
        // A refusal is shown in the menu only: keep a trace to follow up a report.
        if (!result.ok) d.log(`CyberRP: admin ${admin.accountId} was refused ${action.action}: ${result.reason}`);
        return result;
      }
      catch (error) {
        d.log(`CyberRP: admin jobs action failed (${action.action})`, error);
        return fail(admin, 'failed');
      }
    },

    /**
     * `rpjob <player id> <organisation id> <rank>`: puts a loaded character at a rank (the top rank names the boss).
     * `rpjobtest <recruit|invoice|fine> <organisation id>`: sends the admin a proposal from itself (one client tests).
     */
    async command(id: number, name: 'rpjob' | 'rpjobtest', args: string[]): Promise<string> {
      const admin = d.allowed(id, 'jobs');
      if (!admin) return d.t(undefined, 'jobs.admin.forbidden');
      const t = (key: string, vars?: Record<string, string | number>) => d.t(admin.locale, key, vars);
      const ints = args.map(x => (/^\d+$/.test(x) ? Number(x) : NaN));
      try {
        if (name === 'rpjob') {
          if (args.length !== 3 || ints.some(Number.isNaN)) return t('jobs.admin.usageJob');
          const [playerId, orgId, rank] = ints as [number, number, number];
          const characterId = d.character(playerId);
          if (characterId === undefined) return t('jobs.admin.noCharacter');
          const r = await place(orgId, characterId, rank);
          if (!r.ok) return t(`jobs.refusal.${r.reason}`);
          d.log(`CyberRP: admin ${admin.accountId} rpjob: character ${characterId} rank ${rank} in organisation ${orgId}`);
          return t('jobs.admin.done');
        }
        const kind = args[0];
        if (args.length !== 2 || (kind !== 'recruit' && kind !== 'invoice' && kind !== 'fine') || Number.isNaN(ints[1])) return t('jobs.admin.usageTest');
        const r = await d.interactions.act(id, { targetId: id, kind, orgId: ints[1]!, amount: 100, reason: 'Test' }, true);
        return r.ok ? t('jobs.admin.done') : t(`jobs.refusal.${r.reason}`);
      } catch (error) {
        d.log(`CyberRP: admin ${name} failed`, error);
        return t('jobs.admin.failed');
      }
    },
  };
}
export type AdminJobs = ReturnType<typeof createAdminJobs>;
