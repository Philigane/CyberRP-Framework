import type { Db, Migration } from '@cyberrp/sdk/types';

/**
 * A migration's `sql` may hold several statements: they are split on a `;`
 * that ends a line and executed one by one (the driver has no
 * multipleStatements). Do not put a `;` at a line end inside a string literal.
 * Note: MariaDB commits DDL implicitly, so a failing migration that already
 * ran CREATE/ALTER statements is not fully rolled back; keep migrations small
 * and idempotent-friendly (`IF NOT EXISTS`).
 */
export function splitStatements(sql: string): string[] {
  return sql
    .split(/;[ \t]*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Applies the missing migrations of `resource` in version order, each in its
 * own transaction. Returns the versions applied.
 */
export async function runMigrations(
  db: Db,
  resource: string,
  migrations: Migration[],
): Promise<number[]> {
  const seen = new Set<number>();
  for (const m of migrations) {
    if (seen.has(m.version)) {
      throw new Error(
        `Duplicate migration version ${m.version} for resource "${resource}"`,
      );
    }
    seen.add(m.version);
  }

  await db.execute(
    `CREATE TABLE IF NOT EXISTS cyberrp_migrations (
       resource VARCHAR(64) NOT NULL,
       version INT NOT NULL,
       name VARCHAR(128) NOT NULL,
       applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       PRIMARY KEY (resource, version)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  );

  const rows = await db.query<{ version: number }>(
    'SELECT version FROM cyberrp_migrations WHERE resource = ?',
    [resource],
  );
  const done = new Set(rows.map((r) => Number(r.version)));

  const applied: number[] = [];
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (done.has(m.version)) continue;
    try {
      await db.transaction(async (tx) => {
        for (const stmt of splitStatements(m.sql)) await tx.execute(stmt);
        await tx.execute(
          'INSERT INTO cyberrp_migrations (resource, version, name, applied_at) VALUES (?, ?, ?, NOW())',
          [resource, m.version, m.name],
        );
      });
    } catch (err) {
      throw new Error(
        `Migration ${m.version} "${m.name}" of "${resource}" failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
        { cause: err },
      );
    }
    applied.push(m.version);
  }
  return applied;
}
