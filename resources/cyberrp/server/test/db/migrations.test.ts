import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMariaDb } from '../../src/db/mariadb-db';
import { coreMigrations } from '../../src/db/migrations';
import { runMigrations, splitStatements } from '../../src/db/migrator';

const migration = coreMigrations.find(m => m.version === 9);
const tables = ['organizations', 'organization_grades', 'organization_members', 'organization_announcements', 'bills'];
const allRights = 'recruit,promote,fire,announce,invoice,fine,account,salaries';
const examples = [
  { name: 'NCPD', kind: 'company', authority: 1, grades: [
    ['Recrue', 400, ''], ['Agent', 600, 'invoice,fine'], ['Sergent', 800, 'recruit,invoice,fine'],
    ['Lieutenant', 1000, 'recruit,promote,fire,invoice,fine'], ['Capitaine', 1300, allRights],
  ] },
  { name: 'Trauma Team', kind: 'company', authority: 0, grades: [
    ['Ambulancier', 500, 'invoice'], ['Médecin', 800, 'recruit,invoice'], ["Chef d'équipe", 1100, allRights],
  ] },
  { name: 'Taxi Delamain', kind: 'free', authority: 0, grades: [['Chauffeur', 250, allRights]] },
  { name: 'Tyger Claws', kind: 'faction', authority: 0, grades: [
    ['Recrue', 0, ''], ['Membre', 0, ''], ['Lieutenant', 0, 'recruit,invoice'], ['Chef', 0, allRights],
  ] },
];

describe('migration 9 (jobs)', () => {
  it('registers the jobs tables and machine organization column', () => {
    expect(migration?.name).toBe('jobs');
    for (const table of tables) expect(migration?.sql).toContain(`CREATE TABLE IF NOT EXISTS ${table} (`);
    expect(migration?.sql).toMatch(/ALTER TABLE bank_machines ADD COLUMN IF NOT EXISTS organization_id INT UNSIGNED NULL/);
    expect(migration?.sql).toMatch(/PRIMARY KEY \(organization_id, `rank`\)/);
    expect(migration?.sql).toMatch(/FOREIGN KEY \(character_id\) REFERENCES characters \(id\) ON DELETE CASCADE/);
    expect(migration?.sql).not.toContain('INSERT INTO bank_accounts');
  });
});

const url = process.env.CYBERRP_TEST_DB;
describe.skipIf(!url)('jobs migration on an empty database (integration)', () => {
  let db: Awaited<ReturnType<typeof createMariaDb>>;
  beforeAll(async () => {
    const u = new URL(url!);
    const database = u.pathname.slice(1);
    if (!database.includes('test')) throw new Error('CYBERRP_TEST_DB database name must contain "test"');
    db = await createMariaDb({ host: u.hostname, port: Number(u.port || 3306), database,
      user: decodeURIComponent(u.username), password: decodeURIComponent(u.password) });
    await db.execute('SET FOREIGN_KEY_CHECKS = 0');
    const existing = await db.query<{ name: string }>(
      'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()');
    for (const { name } of existing) await db.execute(`DROP TABLE IF EXISTS \`${name.replaceAll('`', '``')}\``);
    await db.execute('SET FOREIGN_KEY_CHECKS = 1');
  });
  afterAll(async () => { await db?.close(); });

  async function checkExamples() {
    const orgs = await db.query<{ id: number; name: string; kind: string; authority: number; account_number: string | null }>(
      'SELECT id, name, kind, authority, account_number FROM organizations ORDER BY id');
    expect(orgs).toHaveLength(4);
    for (const example of examples) {
      const org = orgs.find(o => o.name === example.name)!;
      expect(org).toMatchObject({ name: example.name, kind: example.kind, authority: example.authority, account_number: null });
      const grades = await db.query<{ rank: number; name: string; salary: number; rights: string }>(
        'SELECT `rank`, name, salary, rights FROM organization_grades WHERE organization_id = ? ORDER BY `rank`', [org.id]);
      expect(grades.map(g => [g.rank, g.name, Number(g.salary), g.rights.split(',').filter(Boolean).sort()]))
        .toEqual(example.grades.map(([name, salary, rights], rank) => [rank, name, salary, String(rights).split(',').filter(Boolean).sort()]));
    }
    expect(await db.query('SELECT * FROM bank_accounts')).toEqual([]);
    expect(await db.query('SELECT * FROM bank_machines')).toEqual([]);
  }

  it('creates every table and all exact example grades, salaries and rights once', async () => {
    expect(await runMigrations(db, 'cyberrp', coreMigrations.filter(m => m.version <= 9))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const table of tables) expect(await db.query(`SELECT * FROM ${table} LIMIT 0`)).toEqual([]);
    await checkExamples();
    expect(await runMigrations(db, 'cyberrp', coreMigrations.filter(m => m.version <= 9))).toEqual([]);
    await checkExamples();
    // DDL commits implicitly: retrying a partially recorded migration must also be safe.
    for (const sql of splitStatements(migration!.sql)) await db.execute(sql);
    await checkExamples();
  });
  it('upgrades v9 to v10 and safely repeats the migration and its DDL', async () => {
    expect(await runMigrations(db, 'cyberrp', coreMigrations)).toEqual([10]);
    for (const table of vehicleTables) expect(await db.query(`SELECT * FROM ${table} LIMIT 0`)).toEqual([]);
    expect(await runMigrations(db, 'cyberrp', coreMigrations)).toEqual([]);
    for (const sql of splitStatements(vehiclesMigration!.sql)) await db.execute(sql);
    const columns = await db.query<{ name: string; nullable: string }>(
      "SELECT COLUMN_NAME AS name, IS_NULLABLE AS nullable FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'bills'");
    for (const name of ['debtor_character_id', 'debtor_org_id', 'plate', 'chip_serial']) {
      expect(columns).toContainEqual({ name, nullable: 'YES' });
    }
    await checkExamples();
  });

});

const vehiclesMigration = coreMigrations.find(m => m.version === 10);
const vehicleTables = ['vehicles', 'vehicle_co_owners', 'vehicle_chips', 'vehicle_items', 'garages'];
it('registers migration 10 with vehicle storage and nullable bill references', () => {
  expect(vehiclesMigration?.name).toBe('vehicles');
  for (const table of vehicleTables) expect(vehiclesMigration?.sql).toContain(`CREATE TABLE IF NOT EXISTS ${table} (`);
  expect(vehiclesMigration?.sql).toContain('customization JSON NULL');
  expect(vehiclesMigration?.sql).not.toContain('health');
  expect(vehiclesMigration?.sql).toContain('MODIFY COLUMN debtor_character_id INT UNSIGNED NULL');
  for (const column of ['debtor_org_id', 'plate', 'chip_serial', 'garage_id']) {
    expect(vehiclesMigration?.sql).toContain(`ADD COLUMN IF NOT EXISTS ${column}`);
  }
});

it('registers migration 11 with textual door identifiers', () => {
  const doors = coreMigrations.find(m => m.version === 11);
  expect(doors?.name).toBe('doors');
  expect(doors?.sql).toContain('CREATE TABLE IF NOT EXISTS doors');
  expect(doors?.sql).toContain('hash VARCHAR(20) NOT NULL PRIMARY KEY');
});
