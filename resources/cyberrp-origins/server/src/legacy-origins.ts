import type { Db } from '@cyberrp/sdk/types';

const formerOrigins: Readonly<Record<string, string>> = {
  arasaka: 'corpo',
  militech: 'corpo',
  ncpd: 'corpo',
  aldecaldos: 'nomad',
  wraiths: 'nomad',
  maelstrom: 'streetkid',
  valentinos: 'streetkid',
  tyger_claws: 'streetkid',
  voodoo_boys: 'streetkid',
  sixth_street: 'streetkid',
  animals: 'streetkid',
  mox: 'streetkid',
  scavengers: 'streetkid',
};

function originId(legacy: string): string {
  return Object.hasOwn(formerOrigins, legacy) ? formerOrigins[legacy]! : legacy;
}

/** Keep existing characters and in-progress creations readable after the step rename. */
export async function migrateLegacyOrigins(db: Db): Promise<void> {
  const legacyTable = await db.query(
    "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'character_factions'",
  );
  if (legacyTable.length) {
    const caseClauses = Object.keys(formerOrigins).map(() => 'WHEN ? THEN ?').join(' ');
    await db.execute(
      'INSERT IGNORE INTO character_origins (character_id, origin_id) ' +
      'SELECT character_id, CASE faction_id ' + caseClauses + ' ELSE faction_id END FROM character_factions',
      Object.entries(formerOrigins).flat(),
    );
  }

  const drafts = await db.query<{
    account_id: number;
    current_step: string;
    data: string | { current?: unknown; completed?: Record<string, unknown> };
  }>(
    "SELECT account_id, current_step, data FROM character_drafts WHERE current_step = 'faction' OR JSON_CONTAINS_PATH(data, 'one', '$.completed.faction')",
  );
  const migrateChoice = (value: unknown): unknown => {
    if (!value || typeof value !== 'object' || !('factionId' in value)) return value;
    const { factionId, ...other } = value;
    return typeof factionId === 'string' ? { ...other, originId: originId(factionId) } : other;
  };
  for (const row of drafts) {
    const raw = typeof row.data === 'string' ? row.data : JSON.stringify(row.data);
    const draft = JSON.parse(raw) as Exclude<typeof row.data, string>;
    const completed = draft.completed ?? {};
    if (completed.faction) {
      completed.origin ??= migrateChoice(completed.faction);
      delete completed.faction;
    }
    for (const id of ['appearance', 'outfit']) {
      if (completed[id]) completed[id] = migrateChoice(completed[id]);
    }
    const step = row.current_step === 'faction' ? 'origin' : row.current_step;
    if (step === 'origin') draft.current = migrateChoice(draft.current);
    draft.completed = completed;
    await db.execute(
      'UPDATE character_drafts SET current_step = ?, data = ?, updated_at = updated_at WHERE account_id = ? AND current_step = ? AND data = ?',
      [step, JSON.stringify(draft), row.account_id, row.current_step, raw],
    );
  }
}
