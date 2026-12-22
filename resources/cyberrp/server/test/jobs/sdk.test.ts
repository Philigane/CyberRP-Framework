import type { CyberRPEvents } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import { Emitter } from '../../src/core/emitter';
import { createBills } from '../../src/jobs/bills';
import { createPayroll } from '../../src/jobs/payroll';
import { createJobsSdk } from '../../src/jobs/sdk';
import { harness } from './harness';

async function setup() {
  const h = await harness();
  const bills = createBills({ db: h.db, jobs: h.jobs, money: h.money, config: h.config, now: () => new Date(0), log: h.log });
  const players = { get: () => undefined, byCharacterId: (id: number) => (id === 1 ? { id: 10 } as never : undefined) };
  const sdk = createJobsSdk({ jobs: h.jobs, bills, players }).forOwner('res');
  const emitter = new Emitter<CyberRPEvents>(h.log);
  let now = 0;
  const payroll = createPayroll({
    jobs: h.jobs, money: h.money, config: h.config, now: () => now, online: () => [1], notify: vi.fn(), log: h.log,
    paid: ({ ok, ...e }) => emitter.emit(ok ? 'jobPaid' : 'jobPayMissed', e),
  });
  h.money.adopt({ id: 11, number: 'personal-1', kind: 'personal', label: null, balance: 0, holders: [1], closed: false });
  return { ...h, sdk, emitter, payroll, advance: (min: number) => { now += min * 60_000; payroll.tick(); } };
}

describe('jobs SDK', () => {
  it('can is false off duty and true on duty with the right', async () => {
    const h = await setup();
    await h.sdk.join(1, 1); await h.sdk.setBoss(1, 1);
    expect(h.sdk.can(1, 1, 'recruit')).toBe(false);
    h.sdk.setDuty(1, 1, true);
    expect(h.sdk.can(1, 1, 'recruit')).toBe(true);
    expect(h.sdk.onlineMembers(1)).toEqual([{ characterId: 1, playerId: 10, rank: 4, onDuty: true }]);
  });

  it('a faction membership is never on duty and has no job index', async () => {
    const h = await setup();
    await h.sdk.join(3, 1); await h.sdk.join(4, 1);
    expect(h.sdk.setDuty(1, 4, true)).toEqual({ ok: false, reason: 'noRight' });
    expect(h.sdk.memberships(1)).toEqual([
      { orgId: 3, kind: 'free', rank: 0, gradeName: 'Chauffeur', jobIndex: 0, onDuty: false },
      { orgId: 4, kind: 'faction', rank: 0, gradeName: '0', jobIndex: null, onDuty: false },
    ]);
  });

  it('a resource gets jobPaid after a pay; its listeners go with releaseOwner', async () => {
    const h = await setup();
    const paid = vi.fn();
    h.emitter.on('jobPaid', paid, 'res');
    await h.sdk.join(3, 1); h.sdk.setDuty(1, 3, true);
    h.advance(30);
    expect(paid).toHaveBeenCalledWith({ characterId: 1, orgId: 3, amount: 250 });
    h.emitter.offOwner('res');
    h.advance(30);
    expect(paid).toHaveBeenCalledTimes(1);
  });
});
