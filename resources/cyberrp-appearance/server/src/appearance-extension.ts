import type { Db, ExtensionDef } from '@cyberrp/sdk/types';
import { checkAppearance } from './checks';
import type { AppearanceConfig, SavedOption, Sex } from './config';

/** What `player.ext.appearance` holds; `null` for a character without saved appearance. */
export type AppearanceData = {
  sex: Sex;
  options: SavedOption[];
  look: string[] | null;
} | null;

export const appearanceMigrations = [
  {
    version: 1,
    name: 'character_appearance_and_garments',
    sql: `
CREATE TABLE IF NOT EXISTS character_appearance (
  character_id INT PRIMARY KEY,
  options JSON NOT NULL,
  look JSON NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS character_garments (
  character_id INT NOT NULL,
  record VARCHAR(128) NOT NULL,
  equipped TINYINT(1) NOT NULL,
  PRIMARY KEY (character_id, record)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`,
  },
  {
    // Workstream D — the sex of the body, chosen at the appearance step. The
    // core writes `characters.sex` from the identity step, before the player
    // can choose: the choice is kept here, with the appearance of V.
    version: 2,
    name: 'character_appearance_sex',
    sql: `
ALTER TABLE character_appearance ADD COLUMN sex VARCHAR(8) NULL AFTER character_id;
`,
  },
  {
    version: 3,
    name: 'garments_to_core_inventory',
    sql: `INSERT INTO character_items (character_id, container, item, quantity, worn)
SELECT character_id, 'main', record, 1, equipped FROM character_garments;`,
  },
];

/** The origin row was written by the origin step, earlier in the same transaction. */
async function originOf(characterId: number, tx: Db): Promise<string> {
  const rows = await tx.query<{ origin_id: string }>(
    'SELECT origin_id FROM character_origins WHERE character_id = ?',
    [characterId],
  );
  const id = rows[0]?.origin_id;
  if (!id) throw new Error(`character ${characterId} has no origin, appearance not saved`);
  return id;
}

/**
 * Written inside the creation transaction. The origin is read back from the
 * database and the data validated again: a refusal throws, so the whole
 * creation rolls back instead of saving something the origin may not have.
 */
export async function persistAppearance(
  config: AppearanceConfig,
  characterId: number,
  data: { sex: Sex; options: SavedOption[]; look: string[] | null },
  tx: Db,
): Promise<void> {
  const originId = await originOf(characterId, tx);
  const verdict = checkAppearance(config, data.sex, originId, data.options);
  if (!verdict.ok) {
    throw new Error(`appearance refused for origin "${originId}": ${verdict.key}`);
  }
  await tx.execute(
    'INSERT INTO character_appearance (character_id, sex, options, look, updated_at) VALUES (?, ?, ?, ?, NOW())',
    [
      characterId,
      data.sex,
      JSON.stringify(data.options),
      data.look === null ? null : JSON.stringify(data.look),
    ],
  );
  // The sex of the **body** lives in `character_appearance.sex`; it may differ
  // from the sex of the identity (`characters.sex`, owned by the core, used
  // for the identity card), so the character row is never rewritten here.
}

const parseJson = <T>(value: unknown): T =>
  (typeof value === 'string' ? JSON.parse(value) : value) as T;

export function createAppearanceExtension(): ExtensionDef<AppearanceData> {
  return {
    name: 'appearance',
    migrations: appearanceMigrations,
    async load(characterId, db) {
      // The sex of the body lives here when the player chose it at the
      // appearance step; otherwise it is the one of the character row, which
      // the core owns.
      const rows = await db.query<{
        options: unknown;
        look: unknown;
        appearance_sex: Sex | null;
        character_sex: Sex;
      }>(
        `SELECT a.options, a.look, a.sex AS appearance_sex, c.sex AS character_sex
         FROM character_appearance a
         JOIN characters c ON c.id = a.character_id WHERE a.character_id = ?`,
        [characterId],
      );
      const row = rows[0];
      if (!row) return null;
      return {
        sex: row.appearance_sex ?? row.character_sex,
        options: parseJson<SavedOption[]>(row.options),
        look: row.look === null || row.look === undefined ? null : parseJson<string[]>(row.look),
      };
    },
    async save() {
      // Body persistence belongs to explicit confirmation flows.
    },
  };
}
