import type { Bill, BillKind } from '../../../shared/jobs';
import type { CyberRPConfig } from '../config/config';
import { Emitter } from '../core/emitter';
import type { Db } from '../db/db';
import type { MoneyService, OpResult } from '../money/service';
import { statement as sql } from './repo';
import { validBill, type JobsRefusal, type JobsResult } from './rules';
import type { JobsService } from './service';

export interface BillEvents {
  issued(bill: Bill): void;
  settled(bill: Bill): void;
}
interface Deps {
  db: Db;
  jobs: Pick<JobsService, 'org'>;
  money: Pick<MoneyService, 'byNumber' | 'transferBetween' | 'writeQueue' | 'drain'>;
  config: Pick<CyberRPConfig['jobs'], 'billMax'>;
  now(): Date;
  log(message: string, error?: unknown): void;
}
export type IssueInput = { orgId: number; issuerCharacterId: number | null; debtorCharacterId?: number | null; debtorOrgId?: number | null;
  plate?: string | null; chipSerial?: string | null; kind: BillKind; amount: number; reason: string };
export type PayResult = JobsResult | OpResult;

const no = (reason: JobsRefusal['reason']): JobsRefusal => ({ ok: false, reason });
type Row = { id: number; organization_id: number; issuer_character_id: number | null; debtor_character_id: number | null;
  debtor_org_id: number | null; plate: string | null; chip_serial: string | null; kind: BillKind;
  amount: number; reason: string; state: Bill['state']; created_at: Date; settled_at: Date | null; paid_from_number: string | null };

/**
 * Invoices and fines. Kept in memory, written through the money write queue so
 * a payment's transfer and its state change reach the database in order.
 */
export function createBills(d: Deps) {
  const bills = new Map<number, Bill>();
  const events = new Emitter<BillEvents>(d.log);
  let nextId = 1;
  const copy = (b: Bill): Bill => structuredClone(b);

  async function write(statements: { sql: string; params: unknown[] }[]): Promise<boolean> {
    let refused = false;
    d.money.writeQueue.enqueue(statements, () => { refused = true; });
    await d.money.writeQueue.drain();
    return !refused;
  }
  function settle(b: Bill, state: Bill['state'], paidFrom: string | null = null) {
    b.state = state; b.settledAt = d.now(); b.paidFrom = paidFrom;
    return sql('UPDATE bills SET state = ?, settled_at = ?, paid_from_number = ? WHERE id = ?', state, b.settledAt, paidFrom, b.id);
  }

  const orgIsClosed = (id: number | null) => id !== null && d.jobs.org(id)?.closed === true;

  return {
    events,
    async load(): Promise<void> {
      const rows = await d.db.query<Row>(`SELECT id, organization_id, issuer_character_id, debtor_character_id, debtor_org_id, plate, chip_serial, kind, amount, reason,
        state, created_at, settled_at, paid_from_number FROM bills ORDER BY id`);
      bills.clear();
      for (const r of rows) {
        const b: Bill = { id: Number(r.id), orgId: Number(r.organization_id), issuerCharacterId: r.issuer_character_id === null ? null : Number(r.issuer_character_id),
          debtorCharacterId: r.debtor_character_id === null ? null : Number(r.debtor_character_id),
          debtorOrgId: r.debtor_org_id === null || r.debtor_org_id === undefined ? null : Number(r.debtor_org_id),
          plate: r.plate ?? null, chipSerial: r.chip_serial ?? null, kind: r.kind, amount: Number(r.amount), reason: r.reason, state: r.state,
          createdAt: r.created_at, settledAt: r.settled_at, paidFrom: r.paid_from_number };
        bills.set(b.id, b);
        nextId = Math.max(nextId, b.id + 1);
      }
      // Bills left due by organisations closed before closing cancelled them: nobody can pay them.
      const stuck = [...bills.values()].filter(b => b.state === 'due' && (orgIsClosed(b.orgId) || orgIsClosed(b.debtorOrgId)));
      if (!stuck.length) return;
      if (!await write(stuck.map(b => settle(b, 'cancelled')))) d.log('CyberRP: [jobs] cancellation of closed organisations\' bills refused by the database');
      d.log(`CyberRP: [jobs] ${stuck.length} due bills of closed organisations cancelled`);
      for (const b of stuck) events.emit('settled', copy(b));
    },
    async issue(input: IssueInput): Promise<JobsResult & { bill?: Bill }> {
      const org = d.jobs.org(input.orgId);
      if (!org || org.closed || !org.accountNumber) return no('closed');
      if (input.kind === 'fine' && !(org.kind === 'company' && org.authority)) return no('notAuthority');
      const debtorCharacterId = input.debtorCharacterId ?? null; const debtorOrgId = input.debtorOrgId ?? null;
      if ((debtorCharacterId === null) === (debtorOrgId === null)) return no('invalid');
      if (debtorOrgId !== null && !d.jobs.org(debtorOrgId)) return no('notFound');
      if (orgIsClosed(debtorOrgId)) return no('closed');
      const plate = input.plate ?? null; const chipSerial = input.chipSerial ?? null;
      if ((plate !== null && (typeof plate !== 'string' || plate.length > 16)) || (chipSerial !== null && (typeof chipSerial !== 'string' || chipSerial.length > 16))) return no('invalid');
      const reason = input.reason.trim();
      const valid = validBill(input.amount, reason, d.config.billMax);
      if (!valid.ok) return valid;
      const b: Bill = { id: nextId++, orgId: org.id, issuerCharacterId: input.issuerCharacterId, debtorCharacterId, debtorOrgId, plate, chipSerial,
        kind: input.kind, amount: input.amount, reason, state: 'due', createdAt: d.now(), settledAt: null, paidFrom: null };
      bills.set(b.id, b);
      const written = await write([sql(`INSERT INTO bills (id, organization_id, issuer_character_id, debtor_character_id, debtor_org_id, plate, chip_serial,
        kind, amount, reason, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'due', ?)`, b.id, b.orgId, b.issuerCharacterId, b.debtorCharacterId,
        b.debtorOrgId, b.plate, b.chipSerial, b.kind, b.amount, b.reason, b.createdAt)]);
      if (!written) { bills.delete(b.id); return no('closed'); }
      d.log(`CyberRP: [jobs] ${b.kind} ${b.id} of ${b.amount} issued by organisation ${b.orgId} to ${b.debtorOrgId !== null ? `organisation ${b.debtorOrgId}` : `character ${b.debtorCharacterId}`}${b.plate ? ` (plate ${b.plate}, chip ${b.chipSerial ?? '-'})` : ''}`);
      events.emit('issued', copy(b));
      return { ok: true, bill: copy(b) };
    },
    /** A transfer from one of the debtor's personal accounts to the organisation's account. */
    async pay(billId: number, debtorCharacterId: number, fromNumber: string): Promise<PayResult> {
      const b = bills.get(billId);
      if (!b || b.debtorCharacterId !== debtorCharacterId || b.state !== 'due') return no('notFound');
      const org = d.jobs.org(b.orgId);
      if (!org || org.closed || !org.accountNumber) return no('closed');
      const from = d.money.byNumber(fromNumber);
      if (!from || from.closed || from.kind !== 'personal' || !from.holders.includes(debtorCharacterId)) return no('notFound');
      const result = d.money.transferBetween(fromNumber, org.accountNumber, b.amount, { characterId: debtorCharacterId, source: 'bill' }, b.reason);
      if (!result.ok) return result;
      await write([settle(b, 'paid', fromNumber)]);
      d.log(`CyberRP: [jobs] bill ${b.id} paid from ${fromNumber}`);
      events.emit('settled', copy(b));
      return result;
    },
    /** A transfer from the debtor organisation's account, by a member with the `account` right. */
    async payFromOrg(billId: number, by: { characterId: number; can(orgId: number, right: 'account'): boolean }): Promise<PayResult> {
      const b = bills.get(billId);
      if (!b || b.debtorOrgId === null || b.state !== 'due') return no('notFound');
      if (!by.can(b.debtorOrgId, 'account')) return no('noRight');
      const org = d.jobs.org(b.orgId); const debtor = d.jobs.org(b.debtorOrgId);
      if (!org || org.closed || !org.accountNumber) return no('closed');
      if (!debtor || debtor.closed || !debtor.accountNumber) return no('closed');
      const result = d.money.transferBetween(debtor.accountNumber, org.accountNumber, b.amount, { characterId: by.characterId, source: 'bill' }, b.reason);
      if (!result.ok) return result;
      await write([settle(b, 'paid', debtor.accountNumber)]);
      d.log(`CyberRP: [jobs] bill ${b.id} paid by organisation ${b.debtorOrgId} (character ${by.characterId})`);
      events.emit('settled', copy(b));
      return result;
    },
    dueOfOrg(orgId: number): Bill[] {
      return [...bills.values()].filter(b => b.debtorOrgId === orgId && b.state === 'due').map(copy);
    },
    async refuse(billId: number, debtorCharacterId: number): Promise<JobsResult> {
      const b = bills.get(billId);
      if (!b || b.debtorCharacterId !== debtorCharacterId || b.state !== 'due') return no('notFound');
      if (b.kind === 'fine') return no('noRight');
      await write([settle(b, 'refused')]);
      events.emit('settled', copy(b));
      return { ok: true };
    },
    async cancel(billId: number, by: { characterId: number; can(orgId: number, right: 'invoice' | 'fine'): boolean } | 'admin'): Promise<JobsResult> {
      const b = bills.get(billId);
      if (!b || b.state !== 'due') return no('notFound');
      if (by !== 'admin' && !by.can(b.orgId, b.kind)) return no('noRight');
      await write([settle(b, 'cancelled')]);
      d.log(`CyberRP: [jobs] bill ${b.id} cancelled by ${by === 'admin' ? 'admin' : `character ${by.characterId}`}`);
      events.emit('settled', copy(b));
      return { ok: true };
    },
    get(id: number): Bill | undefined { const b = bills.get(id); return b && copy(b); },
    dueOf(characterId: number): Bill[] {
      return [...bills.values()].filter(b => b.debtorCharacterId === characterId && b.state === 'due').map(copy);
    },
    ofOrg(orgId: number, state?: Bill['state']): Bill[] {
      return [...bills.values()].filter(b => b.orgId === orgId && (!state || b.state === state)).map(copy);
    },
    /** Memory side of the jobs service's database cancellation (departure, deleted character). */
    debtorGone(characterId: number, orgId?: number): void {
      for (const b of bills.values()) {
        if (b.debtorCharacterId === characterId && b.state === 'due' && (orgId === undefined || b.orgId === orgId)) {
          b.state = 'cancelled'; b.settledAt = d.now();
        }
      }
    },
    /** Memory side of the jobs service's database cancellation when an organisation closes: bills it issued and bills it owes. */
    orgClosed(orgId: number): void {
      for (const b of bills.values()) {
        if (b.state !== 'due' || (b.orgId !== orgId && b.debtorOrgId !== orgId)) continue;
        b.state = 'cancelled'; b.settledAt = d.now();
        d.log(`CyberRP: [jobs] bill ${b.id} cancelled: organisation ${orgId} closed`);
        events.emit('settled', copy(b));
      }
    },
  };
}
export type Bills = ReturnType<typeof createBills>;
