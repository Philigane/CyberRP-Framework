import type { CharacterInfo, Vector3 } from '@cyberrp/sdk/types';
import type { Db } from '../db/db';

export type CharacterRow = CharacterInfo & {
  accountId: number;
  position: Vector3;
  yaw: number;
  metadata: Record<string, unknown>;
};

type Raw = {
  id: number;
  account_id: number;
  firstname: string;
  lastname: string;
  birthdate: string;
  sex: 'male' | 'female';
  description: string;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  yaw: number;
  metadata: unknown;
};

const COLUMNS = `id, account_id, firstname, lastname,
  DATE_FORMAT(birthdate, '%Y-%m-%d') AS birthdate, sex, description,
  pos_x, pos_y, pos_z, yaw, metadata`;

function parseJson(v: unknown): Record<string, unknown> {
  if (typeof v === 'string') return JSON.parse(v) as Record<string, unknown>;
  return (v ?? {}) as Record<string, unknown>;
}

function toRow(r: Raw): CharacterRow {
  return {
    id: r.id,
    accountId: r.account_id,
    firstname: r.firstname,
    lastname: r.lastname,
    birthdate: r.birthdate,
    sex: r.sex,
    description: r.description,
    position: { x: r.pos_x, y: r.pos_y, z: r.pos_z },
    yaw: r.yaw,
    metadata: parseJson(r.metadata),
  };
}

export async function listCharacters(
  db: Db,
  accountId: number,
): Promise<CharacterRow[]> {
  const rows = await db.query<Raw>(
    `SELECT ${COLUMNS} FROM characters
      WHERE account_id = ? AND deleted_at IS NULL
      ORDER BY last_played_at IS NULL, last_played_at DESC, id`,
    [accountId],
  );
  return rows.map(toRow);
}

export async function countCharacters(
  db: Db,
  accountId: number,
): Promise<number> {
  const rows = await db.query<{ n: number }>(
    'SELECT COUNT(*) AS n FROM characters WHERE account_id = ? AND deleted_at IS NULL',
    [accountId],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function insertCharacter(
  tx: Db,
  accountId: number,
  identity: Pick<CharacterInfo, 'firstname' | 'lastname' | 'birthdate' | 'sex'>,
  description: string,
  spawn: Vector3 & { yaw?: number },
): Promise<number> {
  const res = await tx.execute(
    `INSERT INTO characters
       (account_id, firstname, lastname, birthdate, sex, description, pos_x, pos_y, pos_z, yaw)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      accountId,
      identity.firstname,
      identity.lastname,
      identity.birthdate,
      identity.sex,
      description,
      spawn.x,
      spawn.y,
      spawn.z,
      spawn.yaw ?? 0,
    ],
  );
  return res.insertId;
}

export async function loadCharacter(
  db: Db,
  accountId: number,
  characterId: number,
): Promise<CharacterRow | undefined> {
  const rows = await db.query<Raw>(
    `SELECT ${COLUMNS} FROM characters
      WHERE id = ? AND account_id = ? AND deleted_at IS NULL`,
    [characterId, accountId],
  );
  return rows[0] ? toRow(rows[0]) : undefined;
}

export async function saveCharacterState(
  tx: Db,
  characterId: number,
  pos: Vector3,
  yaw: number,
  metadata: Record<string, unknown>,
): Promise<void> {
  await tx.execute(
    `UPDATE characters
        SET pos_x = ?, pos_y = ?, pos_z = ?, yaw = ?, metadata = ?, last_played_at = NOW()
      WHERE id = ?`,
    [pos.x, pos.y, pos.z, yaw, JSON.stringify(metadata), characterId],
  );
}

export async function softDeleteCharacter(
  db: Db,
  accountId: number,
  characterId: number,
): Promise<boolean> {
  const res = await db.execute(
    `UPDATE characters SET deleted_at = NOW()
      WHERE id = ? AND account_id = ? AND deleted_at IS NULL`,
    [characterId, accountId],
  );
  return res.affectedRows > 0;
}
