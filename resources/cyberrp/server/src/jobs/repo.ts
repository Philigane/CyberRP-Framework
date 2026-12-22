import type { Announcement, Grade, Member, Org, OrgKind, Right } from '../../../shared/jobs';
import { RIGHTS } from '../../../shared/jobs';
import type { Db } from '../db/db';
import type { Stmt } from '../money/repo';

export const statement = (sql: string, ...params: unknown[]): Stmt => ({ sql, params });

export async function loadJobs(db: Db): Promise<{ orgs: Org[]; members: Member[]; announcements: Announcement[] }> {
  const rows = await db.query<{ id: number; kind: OrgKind; name: string; authority: number; account_number: string | null; closed_at: Date | null }>(
    'SELECT id, kind, name, authority, account_number, closed_at FROM organizations ORDER BY id');
  const grades = await db.query<{ organization_id: number; rank: number; name: string; salary: number; rights: string }>(
    'SELECT organization_id, `rank`, name, salary, rights FROM organization_grades ORDER BY organization_id, `rank`');
  // Characters are soft-deleted in the core; the FK alone is not sufficient.
  const members = await db.query<{ organization_id: number; character_id: number; rank: number; job_order: number; joined_at: Date }>(
    'SELECT m.organization_id, m.character_id, m.`rank`, m.job_order, m.joined_at FROM organization_members m JOIN characters c ON c.id = m.character_id WHERE c.deleted_at IS NULL ORDER BY m.organization_id, m.character_id');
  const announcements = await db.query<{ id: number; organization_id: number; author_character_id: number; text: string; at: Date }>(
    'SELECT id, organization_id, author_character_id, text, at FROM organization_announcements ORDER BY id DESC');
  return {
    orgs: rows.map(r => ({ id: Number(r.id), kind: r.kind, name: r.name, authority: !!r.authority,
      accountNumber: r.account_number, closed: r.closed_at !== null,
      grades: grades.filter(g => Number(g.organization_id) === Number(r.id)).map(g => ({ rank: Number(g.rank), name: g.name,
        salary: Number(g.salary), rights: g.rights.split(',').filter((s): s is Right => RIGHTS.includes(s as Right)) })) })),
    members: members.map(m => ({ orgId: Number(m.organization_id), characterId: Number(m.character_id), rank: Number(m.rank), jobOrder: Number(m.job_order), joinedAt: m.joined_at })),
    announcements: announcements.map(a => ({ id: Number(a.id), orgId: Number(a.organization_id), authorCharacterId: Number(a.author_character_id), text: a.text, at: a.at })),
  };
}
export function gradesSql(orgId: number, grades: Grade[]): Stmt[] {
  return [statement('DELETE FROM organization_grades WHERE organization_id = ?', orgId), ...grades.map(g =>
    statement('INSERT INTO organization_grades (organization_id, `rank`, name, salary, rights) VALUES (?, ?, ?, ?, ?)', orgId, g.rank, g.name, g.salary, g.rights.join(',')))];
}
export function memberSql(m: Member): Stmt {
  return statement('INSERT INTO organization_members (organization_id, character_id, `rank`, job_order, joined_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE `rank` = VALUES(`rank`), job_order = VALUES(job_order)',
    m.orgId, m.characterId, m.rank, m.jobOrder, m.joinedAt);
}
