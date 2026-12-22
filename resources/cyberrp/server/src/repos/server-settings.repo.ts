import type { Db } from '../db/db';

/** Server-wide settings an admin changes in game (table server_settings, migration 5). */
export async function readServerSetting(db: Db, name: string): Promise<string | undefined> {
  const rows = await db.query<{ value: string }>('SELECT value FROM server_settings WHERE name = ?', [name]);
  return rows[0]?.value;
}

export async function writeServerSetting(db: Db, name: string, value: string): Promise<void> {
  await db.execute(
    `INSERT INTO server_settings (name, value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE value = VALUES(value)`,
    [name, value],
  );
}
