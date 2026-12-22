import type { Db } from '../db/db';

export type RestartRow = {
  mpPlayerId: number;
  ip: string;
  nickname: string;
  accountId: number;
  characterId: number | null;
  state: 'playing' | 'creating' | 'selecting';
};

/** Replaces the whole table content; rows expire `ttlSeconds` from now. */
export async function writeRestartSessions(
  db: Db,
  rows: RestartRow[],
  ttlSeconds = 120,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute('DELETE FROM restart_sessions');
    for (const r of rows) {
      await tx.execute(
        `INSERT INTO restart_sessions
           (mp_player_id, ip, nickname, account_id, character_id, state, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW() + INTERVAL ? SECOND)`,
        [
          r.mpPlayerId,
          r.ip,
          r.nickname,
          r.accountId,
          r.characterId,
          r.state,
          ttlSeconds,
        ],
      );
    }
  });
}

/** Reads the unexpired rows and empties the table, in one transaction. */
export async function takeRestartSessions(db: Db): Promise<RestartRow[]> {
  return db.transaction(async (tx) => {
    const rows = await tx.query<{
      mp_player_id: number;
      ip: string;
      nickname: string;
      account_id: number;
      character_id: number | null;
      state: RestartRow['state'];
    }>(
      `SELECT mp_player_id, ip, nickname, account_id, character_id, state
         FROM restart_sessions WHERE expires_at > NOW() FOR UPDATE`,
    );
    await tx.execute('DELETE FROM restart_sessions');
    return rows.map((r) => ({
      mpPlayerId: r.mp_player_id,
      ip: r.ip,
      nickname: r.nickname,
      accountId: r.account_id,
      characterId: r.character_id,
      state: r.state,
    }));
  });
}

export async function deleteRestartSession(
  db: Db,
  mpPlayerId: number,
): Promise<void> {
  await db.execute('DELETE FROM restart_sessions WHERE mp_player_id = ?', [
    mpPlayerId,
  ]);
}
