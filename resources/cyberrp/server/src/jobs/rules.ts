import type { Member, Org, OrgKind, Right } from '../../../shared/jobs';

export type JobsRefusal = { ok: false; reason: 'noRight' | 'offDuty' | 'rankTooHigh' | 'notMember' | 'alreadyMember'
  | 'tooManyJobs' | 'tooManyFactions' | 'salaryTooHigh' | 'amount' | 'reason' | 'closed' | 'boss' | 'notAuthority' | 'notFound' | 'invalid' };
export type JobsResult = { ok: true } | JobsRefusal;
const no = (reason: JobsRefusal['reason']): JobsRefusal => ({ ok: false, reason });

export function topRank(org: Org): number {
  return Math.max(-1, ...org.grades.map(g => g.rank));
}
export function hasRight(org: Org, rank: number, right: Right): boolean {
  if (right === 'fine' && (org.kind !== 'company' || !org.authority)) return false;
  const grade = org.grades.find(g => g.rank === rank);
  return !!grade && (rank === topRank(org) || grade.rights.includes(right));
}
export function canAct(org: Org, member: Member | undefined, onDuty: boolean, right: Right): JobsResult {
  if (org.closed) return no('closed');
  if (!member || member.orgId !== org.id) return no('notMember');
  if (org.kind !== 'faction' && !onDuty) return no('offDuty');
  if (right === 'fine' && (org.kind !== 'company' || !org.authority)) return no('notAuthority');
  return hasRight(org, member.rank, right) ? { ok: true } : no('noRight');
}
export function canSetRank(org: Org, actor: Member, target: Member, newRank: number): JobsResult {
  if (org.closed) return no('closed');
  if (actor.orgId !== org.id || target.orgId !== org.id) return no('notMember');
  if (!hasRight(org, actor.rank, 'promote')) return no('noRight');
  if (target.rank >= actor.rank || newRank >= actor.rank || newRank === topRank(org)
    || !org.grades.some(g => g.rank === newRank)) return no('rankTooHigh');
  return { ok: true };
}
export function canSetSalary(org: Org, actor: Member, rank: number, salary: number, salaryMax: number): JobsResult {
  if (org.closed) return no('closed');
  if (actor.orgId !== org.id) return no('notMember');
  if (org.kind !== 'company' || !hasRight(org, actor.rank, 'salaries')) return no('noRight');
  if (!org.grades.some(g => g.rank === rank) || (actor.rank !== topRank(org) && rank >= actor.rank)) return no('rankTooHigh');
  if (!Number.isSafeInteger(salary) || salary < 0) return no('amount');
  return salary > salaryMax ? no('salaryTooHigh') : { ok: true };
}
export function canJoin(kind: OrgKind, memberships: { kind: OrgKind }[], cfg: { maxJobs: number; maxFactions: number }): JobsResult {
  if (kind === 'faction') return memberships.filter(m => m.kind === 'faction').length >= cfg.maxFactions ? no('tooManyFactions') : { ok: true };
  return memberships.filter(m => m.kind !== 'faction').length >= cfg.maxJobs ? no('tooManyJobs') : { ok: true };
}
export function payRate(jobIndex: number, rates: number[]): number {
  return rates[Math.min(jobIndex, rates.length - 1)] ?? 0;
}
export function payAmount(salary: number, jobIndex: number, rates: number[]): number {
  return Math.floor(salary * payRate(jobIndex, rates) / 100);
}
export function validBill(amount: number, reason: string, billMax: number): JobsResult {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > billMax) return no('amount');
  return !reason.trim() || reason.length > 120 ? no('reason') : { ok: true };
}
