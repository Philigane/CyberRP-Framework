import { describe, expect, it } from 'vitest';
import { coreMigrations } from '../../src/db/migrations';

const v8 = coreMigrations.find((m) => m.version === 8);
const sql = v8?.sql ?? '';
const table = (name: string): string => {
  const start = sql.indexOf(`CREATE TABLE IF NOT EXISTS ${name} (`);
  const end = sql.indexOf('\n) ', start);
  return start < 0 ? '' : sql.slice(start, end);
};

describe('migration 8 (bank)', () => {
  it('is registered under the name bank', () => {
    expect(v8?.name).toBe('bank');
    expect(v8?.version).toBe(8);
  });

  it('creates bank_accounts', () => {
    const t = table('bank_accounts');
    expect(t).toMatch(/number VARCHAR\(\d+\) NOT NULL/);
    expect(t).toMatch(/UNIQUE KEY \w+ \(number\)/);
    expect(t).toMatch(/balance BIGINT NOT NULL DEFAULT 0/);
    expect(t).toMatch(/closed_at DATETIME(\(3\))? NULL/);
    expect(t).toMatch(/kind VARCHAR\(16\) NOT NULL/);
  });

  it('creates bank_account_holders', () => {
    const t = table('bank_account_holders');
    expect(t).toMatch(/PRIMARY KEY \(account_id, character_id\)/);
    expect(t).toMatch(/FOREIGN KEY \(character_id\) REFERENCES characters \(id\)/);
    expect(t).toMatch(/FOREIGN KEY \(account_id\) REFERENCES bank_accounts \(id\)/);
  });

  it('creates bank_transactions', () => {
    const t = table('bank_transactions');
    expect(t).toMatch(/KEY \w+ \(account_id, id\)/);
    expect(t).toMatch(/amount BIGINT NOT NULL/);
    expect(t).toMatch(/balance_after BIGINT NOT NULL/);
    expect(t).toMatch(/at DATETIME\(3\) NOT NULL/);
    expect(t).toMatch(/kind VARCHAR\(16\) NOT NULL/);
    expect(t).toMatch(/machine_id VARCHAR\(32\) NULL/);
    expect(t).toMatch(/reason VARCHAR\(120\) NULL/);
  });

  it('creates bank_machines', () => {
    const t = table('bank_machines');
    expect(t).toMatch(/drop_point_key VARCHAR\(\d+\) NULL/);
    expect(t).toMatch(/UNIQUE KEY \w+ \(drop_point_key\)/);
  });
});
