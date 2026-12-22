import type { AnnouncementInfo, BillInfo, CyberRPServerApi, JobsResult, OrgInfo, RPPlayer } from '@cyberrp/sdk/types';
import type { Announcement, Bill, Org } from '../../../shared/jobs';
import type { Bills } from './bills';
import type { JobsService } from './service';

const org = (o: Org): OrgInfo => structuredClone(o);
export const billInfo = (b: Bill): BillInfo => {
  const { paidFrom: _paid, ...rest } = b;
  return structuredClone(rest);
};
export const announcementInfo = (a: Announcement): AnnouncementInfo => structuredClone(a);
const result = (r: { ok: boolean; reason?: string }): JobsResult => (r.ok ? { ok: true } : { ok: false, reason: r.reason ?? 'notFound' });

/** The `jobs` namespace handed to a resource: no grade check, the resource decides (see the type's comment). */
export function createJobsSdk(d: {
  jobs: JobsService; bills: Bills;
  players: { get(id: number): RPPlayer | undefined; byCharacterId(id: number): RPPlayer | undefined };
}) {
  const { jobs, bills } = d;
  const api: CyberRPServerApi['jobs'] = {
    orgs: () => jobs.orgs().map(org),
    org: id => { const o = jobs.org(id); return o && org(o); },
    memberships: characterId => {
      const list = jobs.membershipsOf(characterId);
      let index = 0;
      return list.flatMap(m => {
        const o = jobs.org(m.orgId);
        if (!o) return [];
        const faction = o.kind === 'faction';
        return [{
          orgId: o.id, kind: o.kind, rank: m.rank, gradeName: o.grades.find(g => g.rank === m.rank)?.name ?? '',
          jobIndex: faction ? null : index++, onDuty: !faction && jobs.isOnDuty(characterId, o.id),
        }];
      });
    },
    onlineMembers: orgId => jobs.members(orgId).flatMap(m => {
      const p = d.players.byCharacterId(m.characterId);
      return p ? [{ characterId: m.characterId, playerId: p.id, rank: m.rank, onDuty: jobs.isOnDuty(m.characterId, orgId) }] : [];
    }),
    can: (who, orgId, right) => {
      const characterId = typeof who === 'number' ? who : d.players.get(who.id)?.character.id;
      return characterId !== undefined && jobs.can(characterId, orgId, right).ok;
    },
    createOrg: async def => org(await jobs.createOrg({ kind: def.kind, name: def.name, authority: def.authority ?? false, grades: def.grades })),
    closeOrg: async id => (await jobs.closeOrg(id)).ok,
    join: async (orgId, characterId) => result(await jobs.join(orgId, characterId)),
    setRank: async (orgId, characterId, rank) => result(await jobs.setRank(orgId, characterId, rank, 'admin')),
    setBoss: async (orgId, characterId) => result(await jobs.setBoss(orgId, characterId)),
    remove: async (orgId, characterId) => result(await jobs.remove(orgId, characterId, 'admin')),
    setDuty: (characterId, orgId, on) => result(jobs.setDuty(characterId, orgId, on)),
    announce: async (orgId, characterId, text) => result(await jobs.announce(orgId, characterId === 'system' ? 'admin' : characterId, text)),
    announcements: (orgId, limit = 20) => jobs.announcements(orgId, limit).map(announcementInfo),
    bills: {
      issue: async input => {
        const r = await bills.issue({ issuerCharacterId: input.issuerCharacterId ?? null, ...input });
        return r.ok ? { ok: true, ...(r.bill ? { id: r.bill.id } : {}) } : result(r);
      },
      dueOf: characterId => bills.dueOf(characterId).map(billInfo),
      ofOrg: orgId => bills.ofOrg(orgId).map(billInfo),
      dueOfOrg: orgId => bills.dueOfOrg(orgId).map(billInfo),
      pay: async (id, fromNumber) => {
        const b = bills.get(id);
        return b && b.debtorCharacterId !== null ? result(await bills.pay(id, b.debtorCharacterId, fromNumber)) : { ok: false, reason: 'notFound' };
      },
      cancel: async id => result(await bills.cancel(id, 'admin')),
    },
  };
  return { forOwner: (_owner: string): CyberRPServerApi['jobs'] => api };
}
