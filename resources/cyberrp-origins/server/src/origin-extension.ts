import type { Db, ExtensionDef } from '@cyberrp/sdk/types';
import type { OriginConfig, Starter } from './config';

export const originMigrations = [
  {
    version: 1,
    name: 'character_origins',
    sql: `
CREATE TABLE IF NOT EXISTS character_origins (
  character_id INT PRIMARY KEY,
  origin_id VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`,
  },
  {
    version: 2,
    name: 'character_origin_starters',
    sql: `
CREATE TABLE IF NOT EXISTS character_origin_starters (
  character_id INT PRIMARY KEY,
  money INT UNSIGNED NOT NULL,
  items JSON NOT NULL,
  vehicles JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`,
  },
  {
    version: 3,
    name: 'starter_delivery',
    sql: 'ALTER TABLE character_origin_starters ADD COLUMN IF NOT EXISTS delivered_at DATETIME NULL',
  },
];

/** Written inside the creation transaction, once, when the character is created. */
export async function persistOrigin(
  characterId: number,
  data: { originId: string },
  tx: Db,
  starter?: Starter,
): Promise<void> {
  await tx.execute('INSERT INTO character_origins (character_id, origin_id) VALUES (?, ?)', [
    characterId,
    data.originId,
  ]);
  if (starter) {
    await tx.execute(
      'INSERT INTO character_origin_starters (character_id, money, items, vehicles) VALUES (?, ?, ?, ?)',
      [
        characterId,
        starter.money ?? 0,
        JSON.stringify(starter.items?.map(({ record, quantity }) => ({ record, quantity })) ?? []),
        JSON.stringify(starter.vehicles?.map(({ record, appearance }) => ({ record, appearance })) ?? []),
      ],
    );
  }
}

export interface StarterGrant {
  money: number;
  items: { record: string; quantity: number }[];
  vehicles: { record: string; appearance: string }[];
}

export async function claimStarter(characterId: number, db: Db): Promise<boolean> {
  const result = await db.execute(
    'UPDATE character_origin_starters SET delivered_at = NOW() WHERE character_id = ? AND delivered_at IS NULL',
    [characterId],
  );
  return result.affectedRows === 1;
}

export function createStarterExtension(): ExtensionDef<StarterGrant | null> {
  return {
    name: 'originStarter',
    async load(characterId, db) {
      const [row] = await db.query<{
        money: number;
        items: string | StarterGrant['items'];
        vehicles: string | StarterGrant['vehicles'];
      }>('SELECT money, items, vehicles FROM character_origin_starters WHERE character_id = ?', [characterId]);
      if (!row) return null;
      return {
        money: row.money,
        items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
        vehicles: typeof row.vehicles === 'string' ? JSON.parse(row.vehicles) : row.vehicles,
      };
    },
    async save() {},
  };
}

export interface OriginExtensionDeps {
  config: OriginConfig;
  log: (message: string) => void;
}

/**
 * The origin of a character, `null` for a character created before origins
 * existed. A origin later removed from the configuration is still returned:
 * the player keeps it, and a warning tells the admin.
 */
export function createOriginExtension({
  config,
  log,
}: OriginExtensionDeps): ExtensionDef<string | null> {
  const known = new Set(config.origins.map((f) => f.id));
  return {
    name: 'origin',
    migrations: originMigrations,
    async load(characterId, db) {
      const rows = await db.query<{ origin_id: string }>(
        'SELECT origin_id FROM character_origins WHERE character_id = ?',
        [characterId],
      );
      const id = rows[0]?.origin_id ?? null;
      if (id !== null && !known.has(id)) {
        log(
          `CyberRP origins: character ${characterId} has origin "${id}", which is no longer in the configuration`,
        );
      }
      return id;
    },
    // Changing origin is out of scope for this sub-project.
    async save() {},
  };
}
