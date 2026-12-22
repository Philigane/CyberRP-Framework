import { vi } from 'vitest';
import type { Db } from '../../src/db/db';
import type { Org } from '../../../shared/jobs';
import { createMoneyService } from '../../src/money/service';
import { createJobsService } from '../../src/jobs/service';
import { setup } from '../inventory/harness';
import { makeConfig } from '../session/harness';

export const examples: Org[] = [
  { id: 1, name: 'NCPD', kind: 'company', authority: true, accountNumber: null, closed: false,
    grades: [400, 600, 800, 1000, 1300].map((salary, rank) => ({ rank, name: String(rank), salary, rights: rank === 3 ? ['promote', 'fire', 'account', 'salaries', 'announce'] : [] })) },
  { id: 2, name: 'Trauma Team', kind: 'company', authority: false, accountNumber: null, closed: false,
    grades: [500, 800, 1100].map((salary, rank) => ({ rank, name: String(rank), salary, rights: [] })) },
  { id: 3, name: 'Taxi Delamain', kind: 'free', authority: false, accountNumber: null, closed: false,
    grades: [{ rank: 0, name: 'Chauffeur', salary: 250, rights: [] }] },
  { id: 4, name: 'Tyger Claws', kind: 'faction', authority: false, accountNumber: null, closed: false,
    grades: [0, 1, 2, 3].map(rank => ({ rank, name: String(rank), salary: 0, rights: [] })) },
];

export async function harness() {
  const h = await setup();
  const seeds = structuredClone(examples);
  const config = { ...makeConfig().jobs, maxJobs: 4 };
  const log = vi.fn();
  const db: Db = {
    ...h.db,
    async query<T>(sql: string, params: unknown[] = []) {
      if (sql.includes('FROM characters')) return [1, 2, 3, 4].filter(id => !params.length || params.includes(id)).map(id => ({ id })) as T[];
      if (sql.includes('FROM organizations')) return seeds.map(o => ({ id: o.id, kind: o.kind, name: o.name, authority: Number(o.authority), account_number: o.accountNumber, closed_at: null })) as T[];
      if (sql.includes('FROM organization_grades')) return seeds.flatMap(o => o.grades.map(g => ({ organization_id: o.id, ...g, rights: g.rights.join(',') }))) as T[];
      if (/FROM (organization_members|organization_announcements|bills|bank_)/.test(sql)) return [] as T[];
      return h.db.query<T>(sql, params);
    },
  };
  const money = createMoneyService({ db, inventory: h.service, players: h.players, emitter: h.emitter,
    config: makeConfig().money, inventoryConfig: h.config, log });
  const jobs = createJobsService({ db, money, config, log });
  await jobs.load();
  return { ...h, db, money, jobs, config, log, seeds };
}
