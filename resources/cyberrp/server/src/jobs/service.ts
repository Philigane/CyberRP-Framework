import type { Announcement, Grade, Member, Org, OrgKind, Right } from '../../../shared/jobs';
import { RIGHTS } from '../../../shared/jobs';
import type { CyberRPConfig } from '../config/config';
import { Emitter } from '../core/emitter';
import type { Db } from '../db/db';
import type { MoneyService } from '../money/service';
import type { Stmt } from '../money/repo';
import { canAct, canJoin, canSetRank, canSetSalary, hasRight, topRank, type JobsRefusal, type JobsResult } from './rules';
import { gradesSql, loadJobs, memberSql, statement as sql } from './repo';

type By = { characterId: number };
export interface JobsEvents {
  closed(e: { orgId: number }): void;
  memberChanged(e: { orgId: number; characterId: number }): void;
  dutyChanged(e: { orgId: number; characterId: number; onDuty: boolean }): void;
  announced(a: Announcement): void;
}
interface Deps {
  db: Db;
  money: MoneyService;
  config: CyberRPConfig['jobs'];
  log(message: string, error?: unknown): void;
}
const no = (reason: JobsRefusal['reason']): JobsRefusal => ({ ok: false, reason });
const ok: JobsResult = { ok: true };
const key = (orgId: number, characterId: number) => `${orgId}:${characterId}`;

export function createJobsService(d: Deps) {
  const orgs = new Map<number, Org>();
  const members = new Map<string, Member>();
  const news = new Map<number, Announcement[]>();
  const duty = new Set<string>();
  const events = new Emitter<JobsEvents>(d.log);
  let nextOrgId = 1, nextAnnouncementId = 1;
  let loaded = false;
  let tail: Promise<unknown> = Promise.resolve();
  const actor = { source: 'jobs' };
  // Validate and commit each asynchronous mutation in order, including holder recomputation.
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = tail.then(fn);
    tail = result.catch(() => {});
    return result;
  }
  async function persist(statements: Stmt[]): Promise<void> {
    let refused = false;
    d.money.writeQueue.enqueue(statements, () => { refused = true; });
    await d.money.writeQueue.drain();
    if (refused) throw new Error('Organisation write refused by database');
  }
  const orgMembers = (id: number) => [...members.values()].filter(m => m.orgId === id);
  function membershipsOf(characterId: number): Member[] {
    return structuredClone([...members.values()].filter(m => m.characterId === characterId && !orgs.get(m.orgId)?.closed)
      .sort((a, b) => Number(orgs.get(a.orgId)?.kind === 'faction') - Number(orgs.get(b.orgId)?.kind === 'faction') || a.jobOrder - b.jobOrder || a.orgId - b.orgId));
  }
  async function holders(org: Org) {
    if (!org.accountNumber || org.closed) return;
    const result = await d.money.setHolders(org.accountNumber,
      orgMembers(org.id).filter(m => hasRight(org, m.rank, 'account')).map(m => m.characterId), actor);
    if (!result.ok) throw new Error(`Organisation holders refused: ${result.reason}`);
    await d.money.drain();
  }
  async function openAccount(org: Org) {
    if (org.closed || org.kind === 'free' || org.accountNumber) return;
    const result = await d.money.openCompany(org.name, [], actor);
    if (!result.ok || !result.number) throw new Error('Organisation account opening refused');
    await persist([sql('UPDATE organizations SET account_number = ? WHERE id = ?', result.number, org.id)]);
    org.accountNumber = result.number;
  }
  function changed(orgId: number, characterId: number) {
    d.log(`CyberRP: [jobs] member ${characterId} changed in organisation ${orgId}`);
    events.emit('memberChanged', { orgId, characterId });
  }
  function setDuty(characterId: number, orgId: number, on: boolean): JobsResult {
    const org = orgs.get(orgId);
    if (!org || org.closed) return no('closed');
    if (!members.has(key(orgId, characterId))) return no('notMember');
    if (org.kind === 'faction') return no('noRight');
    const k = key(orgId, characterId);
    if (duty.has(k) !== on) {
      if (on) duty.add(k); else duty.delete(k);
      events.emit('dutyChanged', { orgId, characterId, onDuty: on });
    }
    return ok;
  }
  function resetDuty(characterId: number) {
    for (const m of members.values()) if (m.characterId === characterId) setDuty(characterId, m.orgId, false);
  }
  function can(characterId: number, orgId: number, right: Right): JobsResult {
    const org = orgs.get(orgId);
    return org ? canAct(org, members.get(key(orgId, characterId)), duty.has(key(orgId, characterId)), right) : no('closed');
  }
  function validateGrades(kind: OrgKind, grades: Grade[]): JobsResult {
    const sorted = [...grades].sort((a, b) => a.rank - b.rank);
    // Contiguous ranks make "the grade just below" unambiguous. Free jobs have no boss.
    if (sorted.length < (kind === 'free' ? 1 : 2) || sorted.some((g, i) => g.rank !== i)) return no('rankTooHigh');
    if (grades.some(g => !g.name.trim() || g.name.length > 64 || g.rights.some(r => !RIGHTS.includes(r)))) return no('reason');
    if (grades.some(g => !Number.isSafeInteger(g.salary) || g.salary < 0 || (kind === 'faction' && g.salary !== 0))) return no('amount');
    if (grades.some(g => g.salary > d.config.salaryMax)) return no('salaryTooHigh');
    return ok;
  }
  async function updateMembers(org: Org, updates: Member[]) {
    await persist(updates.map(memberSql));
    for (const m of updates) members.set(key(m.orgId, m.characterId), m);
    await holders(org);
    for (const m of updates) changed(m.orgId, m.characterId);
  }
  async function setGrades(orgId: number, grades: Grade[]): Promise<JobsResult> {
    const org = orgs.get(orgId);
    if (!org || org.closed) return no('closed');
    const valid = validateGrades(org.kind, grades);
    if (!valid.ok) return valid;
    if (orgMembers(orgId).some(m => !grades.some(g => g.rank === m.rank))) return no('rankTooHigh');
    const top = Math.max(...grades.map(g => g.rank));
    if (org.kind !== 'free' && orgMembers(orgId).filter(m => m.rank === top).length > 1) return no('boss');
    await persist(gradesSql(orgId, grades));
    org.grades = structuredClone(grades);
    await holders(org);
    d.log(`CyberRP: [jobs] grades changed in organisation ${orgId}`);
    for (const m of orgMembers(orgId)) changed(orgId, m.characterId);
    return ok;
  }
  return {
    events,
    load: () => serial(async () => {
      if (loaded) return;
      const state = await loadJobs(d.db);
      orgs.clear(); members.clear(); news.clear(); duty.clear();
      for (const o of state.orgs) { orgs.set(o.id, o); nextOrgId = Math.max(nextOrgId, o.id + 1); }
      for (const m of state.members) if (orgs.has(m.orgId) && !orgs.get(m.orgId)!.closed) members.set(key(m.orgId, m.characterId), m);
      for (const a of state.announcements) {
        nextAnnouncementId = Math.max(nextAnnouncementId, a.id + 1);
        const list = news.get(a.orgId) ?? [];
        if (list.length < 100) list.push(a);
        news.set(a.orgId, list);
      }
      for (const org of orgs.values()) { await openAccount(org); await holders(org); }
      loaded = true;
    }),
    org(id: number): Org | undefined { const org = orgs.get(id); return org && structuredClone(org); },
    orgs(): Org[] { return structuredClone([...orgs.values()]); },
    membershipsOf,
    members(orgId: number): Member[] { return structuredClone(orgMembers(orgId)); },
    isOnDuty: (characterId: number, orgId: number) => duty.has(key(orgId, characterId)),
    setDuty, can,
    playerLoaded: resetDuty,
    playerDropped: resetDuty,
    createOrg: (input: { kind: OrgKind; name: string; authority: boolean; grades: Grade[] }): Promise<Org> => serial(async () => {
      const valid = validateGrades(input.kind, input.grades);
      if (!valid.ok) throw new Error(`Invalid grades: ${valid.reason}`);
      if (!input.name.trim() || input.name.length > 64 || [...orgs.values()].some(o => o.name.toLowerCase() === input.name.trim().toLowerCase())) throw new Error('Invalid organisation name');
      if (!['company', 'free', 'faction'].includes(input.kind) || (input.authority && input.kind !== 'company')) throw new Error('Invalid organisation kind or authority');
      const org: Org = { ...structuredClone(input), name: input.name.trim(), id: nextOrgId++, accountNumber: null, closed: false };
      await persist([sql('INSERT INTO organizations (id, kind, name, authority) VALUES (?, ?, ?, ?)', org.id, org.kind, org.name, Number(org.authority)), ...gradesSql(org.id, org.grades)]);
      orgs.set(org.id, org);
      await openAccount(org);
      return structuredClone(org);
    }),
    closeOrg: (orgId: number): Promise<JobsResult> => serial(async () => {
      const org = orgs.get(orgId);
      if (!org || org.closed) return no('closed');
      if (org.accountNumber) {
        const result = d.money.closeAccount(org.accountNumber, actor);
        if (!result.ok) return no('amount');
        await d.money.drain();
        if (!d.money.byNumber(org.accountNumber)?.closed) throw new Error('Account closure write refused');
      }
      // Its account is gone: nobody can pay what it issued, and it can no longer pay what it owes.
      await persist([sql('UPDATE organizations SET closed_at = NOW() WHERE id = ?', orgId),
        sql("UPDATE bills SET state = 'cancelled', settled_at = NOW() WHERE (organization_id = ? OR debtor_org_id = ?) AND state = 'due'", orgId, orgId)]);
      for (const m of orgMembers(orgId)) setDuty(m.characterId, orgId, false);
      org.closed = true;
      events.emit('closed', { orgId });
      return ok;
    }),
    setGrades: (orgId: number, grades: Grade[]) => serial(() => setGrades(orgId, structuredClone(grades))),
    join: (orgId: number, characterId: number): Promise<JobsResult> => serial(async () => {
      const org = orgs.get(orgId);
      if (!org || org.closed) return no('closed');
      if (members.has(key(orgId, characterId))) return no('alreadyMember');
      const current = membershipsOf(characterId);
      const allowed = canJoin(org.kind, current.map(m => orgs.get(m.orgId)!), d.config);
      if (!allowed.ok) return allowed;
      const jobOrder = Math.max(-1, ...current.filter(m => orgs.get(m.orgId)!.kind !== 'faction').map(m => m.jobOrder)) + 1;
      await updateMembers(org, [{ orgId, characterId, rank: 0, jobOrder, joinedAt: new Date() }]);
      return ok;
    }),
    setRank: (orgId: number, characterId: number, rank: number, by: By | 'admin'): Promise<JobsResult> => serial(async () => {
      const org = orgs.get(orgId), target = members.get(key(orgId, characterId));
      if (!org || org.closed) return no('closed');
      if (!target) return no('notMember');
      if (!org.grades.some(g => g.rank === rank) || (org.kind !== 'free' && rank === topRank(org))) return no('rankTooHigh');
      if (by !== 'admin') {
        const allowed = can(by.characterId, orgId, 'promote'); if (!allowed.ok) return allowed;
        const rankAllowed = canSetRank(org, members.get(key(orgId, by.characterId))!, target, rank);
        if (!rankAllowed.ok) return rankAllowed;
      }
      await updateMembers(org, [{ ...target, rank }]);
      return ok;
    }),
    setBoss: (orgId: number, characterId: number): Promise<JobsResult> => serial(async () => {
      const org = orgs.get(orgId), target = members.get(key(orgId, characterId));
      if (!org || org.closed) return no('closed');
      if (org.kind === 'free') return no('noRight');
      if (!target) return no('notMember');
      const top = topRank(org);
      const updates = orgMembers(orgId).filter(m => m.rank === top && m.characterId !== characterId).map(m => ({ ...m, rank: top - 1 }));
      await updateMembers(org, [...updates, { ...target, rank: top }]);
      return ok;
    }),
    remove: (orgId: number, characterId: number, by: By | 'admin' | 'self'): Promise<JobsResult> => serial(async () => {
      const org = orgs.get(orgId), target = members.get(key(orgId, characterId));
      if (!org || org.closed) return no('closed');
      if (!target) return no('notMember');
      if (by === 'self' && org.kind !== 'free' && target.rank === topRank(org)) return no('boss');
      if (typeof by === 'object') {
        const allowed = can(by.characterId, orgId, 'fire'); if (!allowed.ok) return allowed;
        if (target.rank >= members.get(key(orgId, by.characterId))!.rank) return no('rankTooHigh');
      }
      await persist([sql('DELETE FROM organization_members WHERE organization_id = ? AND character_id = ?', orgId, characterId),
        sql("UPDATE bills SET state = 'cancelled', settled_at = NOW() WHERE debtor_character_id = ? AND organization_id = ? AND state = 'due'", characterId, orgId)]);
      setDuty(characterId, orgId, false); members.delete(key(orgId, characterId));
      await holders(org); changed(orgId, characterId);
      return ok;
    }),
    reorderJobs(characterId: number, orgIds: number[]): JobsResult {
      const current = membershipsOf(characterId).filter(m => orgs.get(m.orgId)!.kind !== 'faction');
      if (orgIds.length !== current.length || new Set(orgIds).size !== current.length || current.some(m => !orgIds.includes(m.orgId))) return no('notMember');
      const updates = current.map(m => ({ ...m, jobOrder: orgIds.indexOf(m.orgId) }));
      for (const m of updates) members.set(key(m.orgId, characterId), m);
      d.money.writeQueue.enqueue(updates.map(m => sql('UPDATE organization_members SET job_order = ? WHERE organization_id = ? AND character_id = ?', m.jobOrder, m.orgId, characterId)), () => {
        for (const m of current) if (members.get(key(m.orgId, characterId)) === updates.find(u => u.orgId === m.orgId)) members.set(key(m.orgId, characterId), m);
      });
      for (const m of updates) changed(m.orgId, characterId);
      return ok;
    },
    setSalary: (orgId: number, rank: number, salary: number, by: By): Promise<JobsResult> => serial(async () => {
      const allowed = can(by.characterId, orgId, 'salaries'); if (!allowed.ok) return allowed;
      const org = orgs.get(orgId)!;
      const valid = canSetSalary(org, members.get(key(orgId, by.characterId))!, rank, salary, d.config.salaryMax);
      if (!valid.ok) return valid;
      return setGrades(orgId, org.grades.map(g => g.rank === rank ? { ...g, salary } : g));
    }),
    announce: (orgId: number, characterId: number | 'admin', text: string): Promise<JobsResult> => serial(async () => {
      const org = orgs.get(orgId);
      if (!org || org.closed) return no('closed');
      if (!text.trim() || text.length > 280) return no('reason');
      if (characterId !== 'admin') { const allowed = can(characterId, orgId, 'announce'); if (!allowed.ok) return allowed; }
      // The schema has a non-null author without an FK: zero denotes the admin.
      const a: Announcement = { id: nextAnnouncementId++, orgId, authorCharacterId: characterId === 'admin' ? 0 : characterId, text: text.trim(), at: new Date() };
      const list = [a, ...(news.get(orgId) ?? [])].slice(0, 100);
      await persist([sql('INSERT INTO organization_announcements (id, organization_id, author_character_id, text, at) VALUES (?, ?, ?, ?, ?)', a.id, orgId, a.authorCharacterId, a.text, a.at),
        sql('DELETE FROM organization_announcements WHERE organization_id = ? AND id < ?', orgId, list.at(-1)!.id)]);
      news.set(orgId, list); events.emit('announced', structuredClone(a));
      return ok;
    }),
    announcements(orgId: number, limit: number): Announcement[] { return structuredClone((news.get(orgId) ?? []).slice(0, Math.max(0, Math.min(100, Math.floor(limit))))); },
    characterDeleted: (characterId: number): Promise<void> => serial(async () => {
      await persist([sql('DELETE FROM organization_members WHERE character_id = ?', characterId),
        sql("UPDATE bills SET state = 'cancelled', settled_at = NOW() WHERE debtor_character_id = ? AND state = 'due'", characterId)]);
      resetDuty(characterId);
      const affected = [...members.values()].filter(m => m.characterId === characterId);
      for (const m of affected) members.delete(key(m.orgId, characterId));
      for (const m of affected) { await holders(orgs.get(m.orgId)!); changed(m.orgId, characterId); }
    }),
    async drain(): Promise<void> { await tail; await d.money.drain(); },
  };
}
export type JobsService = ReturnType<typeof createJobsService>;
