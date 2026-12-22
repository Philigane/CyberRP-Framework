import type { InteractMenuView, JobsReply, PanelOrg, PanelView, PayAccount, ProposalView } from '../../../shared/jobs-ui';
import type { MoneyService } from '../money/service';
import type { Bills } from './bills';
import type { Interactions, Proposal, Vec3 } from './interact';
import { hasRight, topRank } from './rules';
import type { JobsService } from './service';

export interface JobsRpcDeps {
  jobs: Pick<JobsService, 'org' | 'members' | 'membershipsOf' | 'isOnDuty' | 'reorderJobs' | 'remove' | 'announce' | 'announcements' | 'can'>;
  bills: Pick<Bills, 'dueOf' | 'pay'>;
  money: Pick<MoneyService, 'accountsOf'>;
  interactions: Pick<Interactions, 'menu' | 'act' | 'answer'>;
  /** Character of a loaded player. */
  characterId(playerId: number): number | undefined;
  /** Online characters: their display name. */
  onlineName(characterId: number): string | undefined;
  log?(message: string, error?: unknown): void;
}

const ANNOUNCEMENTS_SHOWN = 10;
const reply = (r: { ok: boolean; reason?: string }): JobsReply => (r.ok ? { ok: true } : { ok: false, reason: r.reason ?? 'notFound' });
const noCharacter: JobsReply = { ok: false, reason: 'notFound' };

/** The browser and client calls of lot 6; every one acts as the calling player's character. */
export function createJobsRpc(d: JobsRpcDeps) {
  const payAccounts = (characterId: number): PayAccount[] => d.money.accountsOf(characterId)
    .filter(a => a.kind === 'personal' && !a.closed).map(a => ({ number: a.number, label: a.label, balance: a.balance }));
  const guard = async (playerId: number, run: (characterId: number) => Promise<{ ok: boolean; reason?: string }> | { ok: boolean; reason?: string }): Promise<JobsReply> => {
    const characterId = d.characterId(playerId);
    if (characterId === undefined) return noCharacter;
    try { return reply(await run(characterId)); }
    catch (error) { d.log?.('CyberRP: [jobs] call failed', error); return { ok: false, reason: 'closed' }; }
  };

  return {
    /** What the target sees; the bill id stays on the server. */
    proposalView(playerId: number, p: Proposal): ProposalView {
      const characterId = d.characterId(playerId);
      const { billId: _bill, ...shown } = p;
      return { ...shown, accounts: characterId === undefined ? [] : payAccounts(characterId) };
    },
    menu(playerId: number, look: { origin: Vec3; forward: Vec3 }): InteractMenuView | null {
      return d.interactions.menu(playerId, look.origin, look.forward);
    },
    act: (playerId: number, a: Parameters<Interactions['act']>[1]) => guard(playerId, () => d.interactions.act(playerId, a)),
    answer: (playerId: number, a: { proposalId: number; answer: 'accept' | 'refuse' | 'later'; from?: string }) =>
      guard(playerId, () => d.interactions.answer(playerId, a.proposalId, a.answer, a.from)),

    panel(playerId: number): PanelView {
      const characterId = d.characterId(playerId);
      if (characterId === undefined) return { orgs: [], bills: [], accounts: [] };
      const memberships = d.jobs.membershipsOf(characterId);
      const jobs = memberships.filter(m => d.jobs.org(m.orgId)?.kind !== 'faction');
      const orgs: PanelOrg[] = [];
      for (const m of memberships) {
        const org = d.jobs.org(m.orgId);
        if (!org || org.closed) continue;
        const boss = m.rank === topRank(org);
        const gradeOf = (rank: number) => org.grades.find(g => g.rank === rank)?.name ?? String(rank);
        const online = d.jobs.members(org.id).flatMap(x => {
          const name = d.onlineName(x.characterId);
          return name === undefined ? [] : [{ name, grade: gradeOf(x.rank), onDuty: d.jobs.isOnDuty(x.characterId, org.id), rank: x.rank }];
        }).sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name)).map(({ rank: _r, ...x }) => x);
        const index = jobs.findIndex(j => j.orgId === org.id);
        orgs.push({
          id: org.id, kind: org.kind, name: org.name, grade: gradeOf(m.rank), boss,
          onDuty: d.jobs.isOnDuty(characterId, org.id),
          canAnnounce: hasRight(org, m.rank, 'announce') && (org.kind === 'faction' || d.jobs.isOnDuty(characterId, org.id)),
          canLeave: !boss || org.kind === 'free', first: index <= 0, last: index < 0 || index === jobs.length - 1,
          online,
          announcements: d.jobs.announcements(org.id, ANNOUNCEMENTS_SHOWN).map(a => ({ text: a.text, at: a.at.getTime() })),
        });
      }
      const bills = d.bills.dueOf(characterId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map(b => ({
        id: b.id, org: d.jobs.org(b.orgId)?.name ?? '', kind: b.kind, amount: b.amount, reason: b.reason, at: b.createdAt.getTime(),
      }));
      return { orgs, bills, accounts: payAccounts(characterId) };
    },
    order: (playerId: number, a: { orgId: number; dir: 'up' | 'down' }) => guard(playerId, c => {
      const ids = d.jobs.membershipsOf(c).filter(m => d.jobs.org(m.orgId)?.kind !== 'faction').map(m => m.orgId);
      const i = ids.indexOf(a.orgId);
      const j = a.dir === 'up' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= ids.length) return { ok: false, reason: 'notFound' };
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
      return d.jobs.reorderJobs(c, ids);
    }),
    leave: (playerId: number, a: { orgId: number }) => guard(playerId, c => d.jobs.remove(a.orgId, c, 'self')),
    announce: (playerId: number, a: { orgId: number; text: string }) => guard(playerId, c => d.jobs.announce(a.orgId, c, a.text)),
    pay: (playerId: number, a: { billId: number; from: string }) => guard(playerId, c => d.bills.pay(a.billId, c, a.from)),
  };
}
export type JobsRpc = ReturnType<typeof createJobsRpc>;
