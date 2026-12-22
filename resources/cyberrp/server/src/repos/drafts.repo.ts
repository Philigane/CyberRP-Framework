import type { Db } from '../db/db';

export type DraftRow = {
  currentStep: string;
  data: { completed: Record<string, unknown>; current?: unknown; parked?: Record<string, unknown> };
  updatedAt: Date;
};

export async function getDraft(
  db: Db,
  accountId: number,
): Promise<DraftRow | undefined> {
  const rows = await db.query<{
    current_step: string;
    data: unknown;
    updated_at: Date;
  }>(
    'SELECT current_step, data, updated_at FROM character_drafts WHERE account_id = ?',
    [accountId],
  );
  const r = rows[0];
  if (!r) return undefined;
  const data = (
    typeof r.data === 'string' ? JSON.parse(r.data) : r.data
  ) as DraftRow['data'];
  return { currentStep: r.current_step, data, updatedAt: r.updated_at };
}

export async function upsertDraft(
  db: Db,
  accountId: number,
  currentStep: string,
  data: DraftRow['data'],
): Promise<void> {
  await db.execute(
    `INSERT INTO character_drafts (account_id, current_step, data) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE current_step = VALUES(current_step), data = VALUES(data), updated_at = NOW()`,
    [accountId, currentStep, JSON.stringify(data)],
  );
}

export async function deleteDraft(db: Db, accountId: number): Promise<void> {
  await db.execute('DELETE FROM character_drafts WHERE account_id = ?', [
    accountId,
  ]);
}

export async function purgeDrafts(
  db: Db,
  olderThanDays: number,
): Promise<number> {
  const res = await db.execute(
    'DELETE FROM character_drafts WHERE updated_at < NOW() - INTERVAL ? DAY',
    [olderThanDays],
  );
  return res.affectedRows;
}
