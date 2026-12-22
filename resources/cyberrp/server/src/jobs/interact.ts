import type { BillKind } from '../../../shared/jobs';
import type { CyberRPConfig } from '../config/config';
import type { Bills } from './bills';
import type { JobsRefusal, JobsResult } from './rules';
import type { JobsService } from './service';

export type Vec3 = { x: number; y: number; z: number };
export type InteractKind = 'recruit' | 'invoice' | 'fine';
export interface InteractMenu { targetId: number; targetName: string; actions: { kind: InteractKind; orgId: number; orgName: string }[] }
export type InteractAction = { targetId: number; kind: InteractKind; orgId: number; amount?: number; reason?: string };
/** What the target sees; never the name of the member who made it. */
export interface Proposal {
  id: number; kind: InteractKind; orgName: string; gradeName?: string; amount?: number; reason?: string;
  billId?: number; expiresAt: number;
}
export type Answer = 'accept' | 'refuse' | 'later';

const CONE_DEGREES = 30;

/** The closest candidate within `range` metres and `CONE_DEGREES` of the look direction. */
export function pickTarget(origin: Vec3, forward: Vec3, candidates: { id: number; position: Vec3 }[], range: number): number | undefined {
  const len = Math.hypot(forward.x, forward.y, forward.z);
  if (!(len > 0)) return undefined;
  const cos = Math.cos(CONE_DEGREES * Math.PI / 180);
  let best: { id: number; dist: number } | undefined;
  for (const c of candidates) {
    const dx = c.position.x - origin.x, dy = c.position.y - origin.y, dz = c.position.z - origin.z;
    const dist = Math.hypot(dx, dy, dz);
    if (!(dist > 0) || dist > range) continue;
    if ((dx * forward.x + dy * forward.y + dz * forward.z) / (dist * len) < cos) continue;
    if (!best || dist < best.dist) best = { id: c.id, dist };
  }
  return best?.id;
}

interface Deps {
  jobs: Pick<JobsService, 'org' | 'membershipsOf' | 'can' | 'join'>;
  bills: Pick<Bills, 'issue' | 'pay' | 'refuse' | 'get'>;
  players: {
    ids(): number[];
    characterId(playerId: number): number | undefined;
    name(playerId: number): string | undefined;
    position(playerId: number): Vec3 | undefined;
  };
  config: Pick<CyberRPConfig['jobs'], 'interactRange' | 'proposalSeconds'>;
  now(): number;
  /** Shows (or, with null, clears) the proposal of a player. */
  send(playerId: number, proposal: Proposal | null): void;
  log(message: string, error?: unknown): void;
}
type Pending = Proposal & { targetId: number; targetCharacterId: number; orgId: number; fromPlayer: number };
const no = (reason: JobsRefusal['reason']): JobsRefusal => ({ ok: false, reason });
const RIGHT: Record<InteractKind, 'recruit' | 'invoice' | 'fine'> = { recruit: 'recruit', invoice: 'invoice', fine: 'fine' };
/** Slack over the interaction range: the target may step back while the menu is open. */
const RANGE_SLACK = 2;

/** Face-to-face actions: one proposal at a time per target, settled once. */
export function createInteractions(d: Deps) {
  const pending = new Map<number, Pending>(); // by target player id
  let nextId = 1;

  function near(a: number, b: number, range: number): boolean {
    const pa = d.players.position(a), pb = d.players.position(b);
    return !!pa && !!pb && Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z) <= range;
  }
  function actionsOf(characterId: number) {
    const out: InteractMenu['actions'] = [];
    for (const m of d.jobs.membershipsOf(characterId)) {
      const org = d.jobs.org(m.orgId);
      if (!org || org.closed) continue;
      for (const kind of ['recruit', 'invoice', 'fine'] as const) {
        if (kind !== 'recruit' && !org.accountNumber) continue;
        if (d.jobs.can(characterId, org.id, RIGHT[kind]).ok) out.push({ kind, orgId: org.id, orgName: org.name });
      }
    }
    return out;
  }
  function clear(targetId: number) {
    if (pending.delete(targetId)) d.send(targetId, null);
  }
  function show(p: Pending) {
    pending.set(p.targetId, p);
    const { targetId: _t, targetCharacterId: _c, orgId: _o, fromPlayer: _f, ...shown } = p;
    d.send(p.targetId, shown);
  }

  return {
    menu(playerId: number, origin: Vec3, forward: Vec3): InteractMenu | null {
      const characterId = d.players.characterId(playerId);
      if (characterId === undefined) return null;
      const candidates = d.players.ids().filter(id => id !== playerId && d.players.characterId(id) !== undefined)
        .flatMap(id => { const position = d.players.position(id); return position ? [{ id, position }] : []; });
      const targetId = pickTarget(origin, forward, candidates, d.config.interactRange);
      if (targetId === undefined) return null;
      const actions = actionsOf(characterId);
      if (!actions.length) return null;
      return { targetId, targetName: d.players.name(targetId) ?? '', actions };
    },
    /** `selfTest`: the admin test command may address the proposal to the actor. */
    async act(playerId: number, a: InteractAction, selfTest = false): Promise<JobsResult> {
      const characterId = d.players.characterId(playerId);
      const targetCharacterId = d.players.characterId(a.targetId);
      if (characterId === undefined || targetCharacterId === undefined) return no('notFound');
      if (a.targetId === playerId ? !selfTest : !near(playerId, a.targetId, d.config.interactRange + RANGE_SLACK)) return no('notFound');
      const allowed = d.jobs.can(characterId, a.orgId, RIGHT[a.kind]);
      if (!allowed.ok) return allowed;
      const org = d.jobs.org(a.orgId)!;
      if (pending.has(a.targetId)) return no('alreadyMember');
      const expiresAt = d.now() + d.config.proposalSeconds * 1000;
      if (a.kind === 'recruit') {
        if (d.jobs.membershipsOf(targetCharacterId).some(m => m.orgId === org.id)) return no('alreadyMember');
        show({ id: nextId++, kind: 'recruit', orgName: org.name, gradeName: org.grades.find(g => g.rank === 0)?.name ?? '',
          expiresAt, targetId: a.targetId, targetCharacterId, orgId: org.id, fromPlayer: playerId });
        return { ok: true };
      }
      const issued = await d.bills.issue({ orgId: org.id, issuerCharacterId: characterId, debtorCharacterId: targetCharacterId,
        kind: a.kind as BillKind, amount: a.amount ?? 0, reason: a.reason ?? '' });
      if (!issued.ok) return issued;
      show({ id: nextId++, kind: a.kind, orgName: org.name, amount: issued.bill!.amount, reason: issued.bill!.reason,
        billId: issued.bill!.id, expiresAt, targetId: a.targetId, targetCharacterId, orgId: org.id, fromPlayer: playerId });
      return { ok: true };
    },
    async answer(playerId: number, proposalId: number, answer: Answer, fromNumber?: string): Promise<JobsResult | { ok: false; reason: string }> {
      const p = pending.get(playerId);
      if (!p || p.id !== proposalId) return no('notFound');
      pending.delete(playerId); // settled once, whatever happens next
      d.send(playerId, null);
      if (p.kind === 'recruit') {
        if (answer !== 'accept') return { ok: true };
        return d.jobs.join(p.orgId, p.targetCharacterId);
      }
      if (answer === 'later') return { ok: true };
      if (answer === 'refuse') return p.kind === 'fine' ? { ok: true } : d.bills.refuse(p.billId!, p.targetCharacterId);
      if (!fromNumber) return no('notFound');
      const paid = await d.bills.pay(p.billId!, p.targetCharacterId, fromNumber);
      return paid.ok ? { ok: true } : paid;
    },
    /** Disconnect: the proposals to and from this player end. */
    drop(playerId: number): void {
      pending.delete(playerId);
      for (const [target, p] of [...pending]) if (p.fromPlayer === playerId && p.kind === 'recruit') clear(target);
    },
    /** Expired proposals: a recruitment lapses, a bill stays due. */
    tick(): void {
      const now = d.now();
      for (const [target, p] of [...pending]) if (p.expiresAt <= now) clear(target);
    },
    pendingOf(playerId: number): Proposal | undefined { return pending.get(playerId); },
  };
}
export type Interactions = ReturnType<typeof createInteractions>;
