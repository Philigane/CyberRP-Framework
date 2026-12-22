import type { CyberRPConfig } from '../config/config';
import { I18n } from '../i18n/i18n';
import { en } from '../i18n/locales/en';
import { fr } from '../i18n/locales/fr';
import type { MoneyService } from '../money/service';
import type { JobsService } from './service';
import { payAmount } from './rules';

type Vars = Record<string, string | number>;
interface Deps {
  jobs: Pick<JobsService, 'membershipsOf' | 'isOnDuty' | 'org'> & Partial<Pick<JobsService, 'events'>>;
  money: Pick<MoneyService, 'accountsOf' | 'transferBetween' | 'credit'>;
  config: CyberRPConfig['jobs'];
  now(): number;
  online(): number[];
  notify(characterId: number, key: string, vars: Vars): void;
  /** Each interval's outcome, for the SDK events. */
  paid?(e: { characterId: number; orgId: number; amount: number; ok: boolean }): void;
  t?(characterId: number, key: string, vars: Vars): string;
  log?(message: string): void;
}
type Clock = { last: number; elapsed: number; onDuty: boolean };

export function createPayroll(d: Deps) {
  const clocks = new Map<number, Map<number, Clock>>();
  const i18n = new I18n('fr');
  i18n.register('', { fr, en });
  const t = d.t ?? ((_id: number, key: string, vars: Vars) => i18n.t(undefined, key, vars));
  const log = d.log ?? ((message: string) => console.info(message));
  const interval = d.config.payIntervalMinutes * 60_000;
  const reset = (characterId: number): void => { clocks.delete(characterId); };

  function advance(characterId: number, now: number) {
    const jobs = d.jobs.membershipsOf(characterId).filter(m => {
      const org = d.jobs.org(m.orgId);
      return org && !org.closed && org.kind !== 'faction';
    });
    const counters = clocks.get(characterId) ?? new Map<number, Clock>();
    clocks.set(characterId, counters);
    for (const id of counters.keys()) if (!jobs.some(m => m.orgId === id)) counters.delete(id);
    for (const [index, member] of jobs.entries()) {
      const org = d.jobs.org(member.orgId)!;
      const onDuty = d.jobs.isOnDuty(characterId, org.id);
      const clock = counters.get(org.id) ?? { last: now, elapsed: 0, onDuty };
      counters.set(org.id, clock);
      // Service events close duty segments at each transition. A polling-only
      // adapter counts only segments observed on duty at both ends.
      if (clock.onDuty && (d.jobs.events || onDuty)) clock.elapsed += Math.max(0, now - clock.last);
      clock.last = now;
      clock.onDuty = onDuty;
      while (clock.elapsed >= interval) {
        clock.elapsed -= interval;
        const salary = org.grades.find(g => g.rank === member.rank)?.salary ?? 0;
        const amount = payAmount(salary, index, d.config.salaryRates);
        if (amount === 0) continue;
        const vars = { org: org.name, amount };
        // Account numbers are random; the database id records opening order.
        const account = d.money.accountsOf(characterId).filter(a => a.kind === 'personal' && !a.closed).sort((a, b) => a.id - b.id)[0];
        let notice = 'jobs.pay.noAccount';
        if (account) {
          const reason = t(characterId, 'jobs.pay.reason', vars);
          const result = org.kind === 'free'
            ? d.money.credit(account.number, amount, { source: 'payroll' }, reason)
            : d.money.transferBetween(org.accountNumber ?? '', account.number, amount, { source: 'payroll' }, reason);
          notice = result.ok ? 'jobs.pay.paid' : 'jobs.pay.missed';
        }
        if (notice !== 'jobs.pay.paid') {
          // A missed interval never becomes a debt or a later catch-up payment.
          clock.elapsed = 0;
          log(`CyberRP: [jobs] ${notice} character=${characterId} organisation=${org.id} amount=${amount}`);
        }
        d.notify(characterId, notice, vars);
        d.paid?.({ characterId, orgId: org.id, amount, ok: notice === 'jobs.pay.paid' });
      }
    }
  }
  function tick(): void {
    const online = new Set(d.online());
    for (const id of clocks.keys()) if (!online.has(id)) reset(id);
    const now = d.now();
    for (const id of online) advance(id, now);
  }
  const changed = ({ characterId }: { characterId: number }) => {
    if (d.online().includes(characterId)) advance(characterId, d.now());
    else reset(characterId);
  };
  d.jobs.events?.on('dutyChanged', changed);
  d.jobs.events?.on('memberChanged', changed);
  tick();
  return { tick, reset };
}
