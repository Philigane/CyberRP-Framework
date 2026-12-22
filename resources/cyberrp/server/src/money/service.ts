import { CyberRPStaleHandle } from '@cyberrp/sdk/errors';
import type { CyberRPEvents, InventorySource, InvResult } from '@cyberrp/sdk/types';
import type { CyberRPConfig } from '../config/config';
import type { Emitter } from '../core/emitter';
import type { PlayerRegistry } from '../core/player-registry';
import type { Db } from '../db/db';
import { planAdd, planRemove, type Op } from '../inventory/model';
import type { InventoryService } from '../inventory/service';
import { drawNumber } from './numbers';
import {
  closeSql, clearHoldersSql, deltaSql, holdersSql, insertAccount, listHistory,
  liveCharacterIds, liveCharactersAmong, loadAccounts, removeHolderSql, txSql, type Stmt, type TxRecord, type TxRow,
} from './repo';
import {
  canClose, planDeposit, planTransfer, planWithdraw,
  type Account, type Delta, type Plan, type Refusal, type RefusalReason,
} from './rules';
import { createMoneyWriteQueue } from './write-queue';

/**
 * `feeFrom`: the account paying a fee on `open` (at the counter, the first personal account).
 * `cashTo`: on `withdraw`, the character receiving the cash (another player validated it); the actor by default.
 */
export type OpContext = { machineId: string | null; source: string; fee: number; feeFrom?: string; cashTo?: number };
export type OpResult = { ok: true; balance: number } | Refusal;
export type ActorRef = { characterId?: number; accountId?: number; source: string };

interface Deps {
  db: Db;
  inventory: InventoryService;
  players: PlayerRegistry;
  emitter: Emitter<CyberRPEvents>;
  config: CyberRPConfig['money'];
  inventoryConfig: Pick<CyberRPConfig['inventory'], 'maxWeight'>;
  log(message: string, error?: unknown): void;
}

type Actor = Pick<TxRecord, 'actorCharacterId' | 'actorAccountId' | 'machineId' | 'source' | 'reason'>;

const refuse = (reason: RefusalReason): Refusal => ({ ok: false, reason });
const validAmount = (n: number) => Number.isSafeInteger(n) && n > 0;
const MAX_LABEL = 64;
const MAX_REASON = 120;
const MAX_HISTORY_PAGE = 100;

/**
 * Bank accounts. Balances are authoritative in memory: every operation is
 * applied there in one block (or not at all), then written as relative deltas
 * plus journal rows. Cash moves share the inventory write of the character,
 * everything else goes through the global money queue.
 */
export function createMoneyService(d: Deps) {
  const byId = new Map<number, Account>();
  const byNum = new Map<string, Account>();
  // Numbers of every account, closed or still being created, so none is drawn twice.
  const taken = new Set<string>();
  let nextId = 1;
  const queue = createMoneyWriteQueue({
    db: d.db,
    onFailure: (statements, error, attempt) =>
      d.log(`CyberRP: [money] write failed (attempt ${attempt}), retrying: ` + JSON.stringify(statements), error),
    onAbandon: (statements, error) =>
      d.log('CyberRP: [money] write given up at the stop, not in the database: ' + JSON.stringify(statements), error),
    onDrop: (statements, error) =>
      d.log('CyberRP: [money] write refused for good by the database, dropped and undone in memory: ' + JSON.stringify(statements), error),
  });

  function remember(acc: Account) {
    const known = byNum.get(acc.number);
    if ((known && known.id !== acc.id) || (byId.has(acc.id) && byId.get(acc.id)!.number !== acc.number)) {
      throw new Error('Account ' + acc.number + ' clashes with a known account');
    }
    byId.set(acc.id, acc);
    byNum.set(acc.number, acc);
    taken.add(acc.number);
    nextId = Math.max(nextId, acc.id + 1);
  }
  function reserve(): { id: number; number: string } {
    const number = drawNumber(n => taken.has(n));
    taken.add(number);
    return { id: nextId++, number };
  }
  const ofContext = (characterId: number, ctx: OpContext): Actor =>
    ({ actorCharacterId: characterId, actorAccountId: null, machineId: ctx.machineId, source: ctx.source, reason: null });
  const ofRef = (actor: ActorRef, reason: string | null = null): Actor =>
    ({ actorCharacterId: actor.characterId ?? null, actorAccountId: actor.accountId ?? null, machineId: null, source: actor.source, reason });
  function validReason(reason: string): string {
    const text = reason.trim();
    if (!text || text.length > MAX_REASON) throw new Error('Invalid admin reason (1 to ' + MAX_REASON + ' characters)');
    return text;
  }
  const isOpenPersonal = (acc: Account, characterId: number) =>
    acc.kind === 'personal' && !acc.closed && acc.holders.includes(characterId);
  const inventorySource = (source: string): InventorySource => (source === 'cyberrp' ? 'ui' : `api:${source}`);

  /** Deltas (plus the fee credit) to statements and the balance of each account afterwards. */
  function prepare(deltas: readonly Delta[], actor: Actor):
    { ok: true; statements: Stmt[]; after: Map<number, number>; deltas: Delta[] } | Refusal {
    const all = [...deltas];
    const paid = deltas.find(x => x.kind === 'fee' && x.delta < 0);
    const feeAccount = d.config.feeAccount === null ? undefined : byNum.get(d.config.feeAccount);
    if (paid && feeAccount && !feeAccount.closed) {
      all.push({ accountId: feeAccount.id, delta: -paid.delta, kind: 'fee', counterpart: byId.get(paid.accountId)!.number });
    }
    const after = new Map<number, number>();
    const statements: Stmt[] = [];
    for (const x of all) {
      const balance = (after.get(x.accountId) ?? byId.get(x.accountId)!.balance) + x.delta;
      if (!Number.isSafeInteger(balance)) return refuse('amount');
      if (balance < 0) return refuse('funds');
      after.set(x.accountId, balance);
      statements.push(deltaSql(x.accountId, x.delta),
        txSql({ ...actor, accountId: x.accountId, kind: x.kind, amount: x.delta, balanceAfter: balance, counterpart: x.counterpart }));
    }
    return { ok: true, statements, after, deltas: all };
  }
  /** Sets the new balances and returns the old ones, for a rollback. */
  function apply(after: Map<number, number>): Map<number, number> {
    const before = new Map<number, number>();
    for (const [id, balance] of after) {
      const acc = byId.get(id)!;
      before.set(id, acc.balance);
      acc.balance = balance;
    }
    return before;
  }
  /**
   * Undoes deltas whose write was rolled back, relatively: other operations may
   * have run since. Memory then matches the database again.
   */
  function revert(deltas: readonly Delta[], what: string) {
    for (const x of deltas) {
      const acc = byId.get(x.accountId);
      if (!acc) continue;
      acc.balance -= x.delta;
      if (acc.balance < 0) {
        d.log(`CyberRP: [money] reverting a lost ${what} leaves ${acc.number} at ${acc.balance}`, new Error('negative balance'));
      }
    }
  }
  /** Ledger only: applied in memory and queued as one transaction. */
  function book(acc: Account, deltas: readonly Delta[], actor: Actor): OpResult {
    const prepared = prepare(deltas, actor);
    if (!prepared.ok) return prepared;
    apply(prepared.after);
    queue.enqueue(prepared.statements, () => revert(prepared.deltas, 'dropped write'));
    return { ok: true, balance: acc.balance };
  }
  /**
   * Balance and cash together: the bank rows ride on the inventory write. The
   * balance is changed first so that listeners of the inventory events already
   * see it, and restored if the inventory refuses.
   */
  function withCash(characterId: number, acc: Account, plan: Plan, ops: Op[], ctx: OpContext, otherwise: RefusalReason,
    owner = characterId): OpResult {
    const prepared = prepare(plan.deltas, ofContext(characterId, ctx));
    if (!prepared.ok) return prepared;
    const before = apply(prepared.after);
    let result: InvResult;
    try {
      result = d.inventory.inventoryInternal.mutate(owner, ops, inventorySource(ctx.source), prepared.statements,
        // The inventory gave the write up: the bank rows were rolled back with it.
        () => revert(prepared.deltas, plan.cash > 0 ? 'withdrawal' : 'deposit'));
    } catch (error) {
      apply(before);
      throw error;
    }
    if (!result.ok) {
      apply(before);
      return refuse(otherwise);
    }
    return { ok: true, balance: acc.balance };
  }
  function pocket(characterId: number, op: string) {
    const player = d.players.byCharacterId(characterId);
    if (!player) throw new CyberRPStaleHandle('money.' + op);
    return d.inventory.inventoryInternal.snapshot(player);
  }
  /**
   * Company holders: zero or more existing, not deleted characters, checked before anything
   * changes: a bad holder row would fail its foreign key in the database.
   */
  async function validHolders(holders: readonly number[]): Promise<number[]> {
    const list = [...new Set(holders)];
    if (!list.every(id => Number.isSafeInteger(id) && id > 0)) throw new Error('Invalid account holders');
    const live = await liveCharactersAmong(d.db, list);
    const bad = list.find(id => !live.has(id));
    if (bad !== undefined) throw new Error(`Invalid account holders: character ${bad} does not exist or is deleted`);
    return list;
  }
  /** Closes in memory and queues it; reopened in memory if the database refuses it for good. */
  function closeNow(acc: Account, actor: Actor): void {
    acc.closed = true;
    queue.enqueue([closeSql(acc.id),
      txSql({ ...actor, accountId: acc.id, kind: 'close', amount: 0, balanceAfter: acc.balance, counterpart: null })],
    () => { acc.closed = false; });
  }
  function onCharacterDeleted(characterId: number): void {
    const statements: Stmt[] = [];
    const actor: Actor = { actorCharacterId: null, actorAccountId: null, machineId: null, source: 'cyberrp', reason: null };
    for (const acc of byId.values()) {
      if (!acc.holders.includes(characterId)) continue;
      if (acc.kind === 'personal') {
        if (acc.closed) continue;
        // Logically closed: the balance stays, for the admin to recover.
        acc.closed = true;
        statements.push(closeSql(acc.id),
          txSql({ ...actor, accountId: acc.id, kind: 'close', amount: 0, balanceAfter: acc.balance, counterpart: null }));
      } else {
        acc.holders = acc.holders.filter(id => id !== characterId);
        statements.push(removeHolderSql(acc.id, characterId));
      }
    }
    queue.enqueue(statements);
  }
  /** Inside the character creation transaction; `adopt` the result once committed. */
  async function openPersonalTx(tx: Db, characterId: number): Promise<Account> {
    const { id, number } = reserve();
    const acc: Account = { id, number, kind: 'personal', label: null, balance: d.config.startingBalance,
      holders: [characterId], closed: false };
    await insertAccount(tx, acc, { actorCharacterId: null, actorAccountId: null, machineId: null, source: 'cyberrp', reason: null });
    return structuredClone(acc);
  }
  function adopt(acc: Account): void { remember(structuredClone(acc)); }
  /** Commits the account (and `extra` statements) before it exists in memory. */
  async function create(acc: Account, actor: Actor, extra: readonly Stmt[] = []): Promise<void> {
    await d.db.transaction(async tx => {
      await insertAccount(tx, acc, actor);
      for (const stmt of extra) await tx.execute(stmt.sql, stmt.params);
    });
    remember(acc);
  }
  d.emitter.on('characterDeleted', ({ characterId }) => onCharacterDeleted(characterId), 'cyberrp');

  return {
    async load(): Promise<void> {
      const accounts = await loadAccounts(d.db);
      byId.clear(); byNum.clear(); taken.clear();
      for (const acc of accounts) remember(acc);
    },
    async ensurePersonalAccounts(): Promise<number> {
      const missing = (await liveCharacterIds(d.db))
        .filter(id => ![...byId.values()].some(acc => isOpenPersonal(acc, id)));
      for (const characterId of missing) {
        adopt(await d.db.transaction(tx => openPersonalTx(tx, characterId)));
      }
      return missing.length;
    },
    openPersonalTx,
    adopt,
    /** Open accounts of a character; `closed: true` adds its closed ones (admin recovery). */
    accountsOf(characterId: number, opts: { closed?: boolean } = {}): Account[] {
      return [...byId.values()]
        .filter(acc => (opts.closed === true || !acc.closed) && acc.holders.includes(characterId))
        .map(acc => structuredClone(acc));
    },
    byNumber(n: string): Account | undefined {
      const acc = byNum.get(n);
      return acc && structuredClone(acc);
    },
    withdraw(characterId: number, number: string, amount: number, ctx: OpContext): OpResult {
      const acc = byNum.get(number);
      if (!acc) return refuse('notFound');
      const plan = planWithdraw(acc, characterId, amount, ctx.fee);
      if (!plan.ok) return plan;
      const to = ctx.cashTo ?? characterId;
      let pocketOfTo: ReturnType<typeof pocket>;
      try {
        pocketOfTo = pocket(to, 'withdraw');
      } catch (error) {
        // Another character's inventory (offline, not loaded) cannot take the cash.
        if (to === characterId) throw error;
        return refuse('weight');
      }
      const { entries, catalog } = pocketOfTo;
      const add = planAdd(entries, catalog.get('cash'), plan.cash, { catalog }, d.inventoryConfig.maxWeight);
      if (!add.ok) return refuse(add.reason === 'invalid' ? 'amount' : 'weight');
      return withCash(characterId, acc, plan, add.ops, ctx, 'weight', to);
    },
    /** Only clean `cash` is taken; `dirty_cash` is never accepted. */
    deposit(characterId: number, number: string, amount: number, ctx: OpContext): OpResult {
      const acc = byNum.get(number);
      if (!acc) return refuse('notFound');
      const { entries } = pocket(characterId, 'deposit');
      const cash = entries.reduce((n, e) => n + (e.item === 'cash' ? e.quantity : 0), 0);
      const plan = planDeposit(acc, characterId, amount, cash, ctx.fee);
      if (!plan.ok) return plan;
      const removal = planRemove(entries, 'cash', amount);
      if (!removal.ok) return refuse('cash');
      return withCash(characterId, acc, plan, removal.ops, ctx, 'cash');
    },
    transfer(characterId: number, from: string, to: string, amount: number, ctx: OpContext): OpResult {
      const source = byNum.get(from);
      if (!source) return refuse('notFound');
      const plan = planTransfer(source, byNum.get(to), characterId, amount, ctx.fee);
      if (!plan.ok) return plan;
      return book(source, plan.deltas, ofContext(characterId, ctx));
    },
    /** Committed to the database before it exists in memory, so no later write can precede it. */
    async open(characterId: number, ctx: OpContext): Promise<OpResult & { number?: string }> {
      if (!Number.isSafeInteger(characterId) || characterId <= 0) throw new Error('Invalid character id');
      if (!Number.isSafeInteger(ctx.fee) || ctx.fee < 0) return refuse('amount');
      const actor = ofContext(characterId, ctx);
      let fee: { statements: Stmt[]; deltas: Delta[] } = { statements: [], deltas: [] };
      if (ctx.fee > 0) {
        // The new account is empty: an opening fee needs an account of the actor to pay it.
        if (ctx.feeFrom === undefined) return refuse('funds');
        const payer = byNum.get(ctx.feeFrom);
        if (!payer) return refuse('notFound');
        if (payer.closed) return refuse('closed');
        if (!payer.holders.includes(characterId)) return refuse('notHolder');
        const prepared = prepare([{ accountId: payer.id, delta: -ctx.fee, kind: 'fee', counterpart: null }], actor);
        if (!prepared.ok) return prepared;
        // Taken now, so that nothing spends it while the account is being written.
        apply(prepared.after);
        fee = prepared;
      }
      const { id, number } = reserve();
      const acc: Account = { id, number, kind: 'personal', label: null, balance: 0, holders: [characterId], closed: false };
      try {
        await create(acc, actor, fee.statements);
      } catch (error) {
        revert(fee.deltas, 'opening fee');
        throw error;
      }
      return { ok: true, balance: 0, number };
    },
    close(characterId: number, number: string, ctx: OpContext): OpResult {
      const acc = byNum.get(number);
      if (!acc) return refuse('notFound');
      const personal = [...byId.values()].filter(a => isOpenPersonal(a, characterId)).length;
      const allowed = canClose(acc, characterId, personal);
      if (allowed !== true) return allowed;
      // A closing account is empty: it cannot pay a fee.
      if (ctx.fee > 0) return refuse('funds');
      closeNow(acc, ofContext(characterId, ctx));
      return { ok: true, balance: 0 };
    },
    /** Admin or SDK: no hooks, no fee. `reason` (1 to 120 characters) is journaled. */
    credit(number: string, amount: number, actor: ActorRef, reason: string): OpResult {
      const why = validReason(reason);
      const acc = byNum.get(number);
      if (!acc) return refuse('notFound');
      if (!validAmount(amount)) return refuse('amount');
      if (acc.closed) return refuse('closed');
      return book(acc, [{ accountId: acc.id, delta: amount, kind: 'admin_credit', counterpart: null }], ofRef(actor, why));
    },
    /** Closed accounts are refused, except with `allowClosed` (the admin recovers a deleted character's balance). */
    debit(number: string, amount: number, actor: ActorRef, reason: string, opts: { allowClosed?: boolean } = {}): OpResult {
      const why = validReason(reason);
      const acc = byNum.get(number);
      if (!acc) return refuse('notFound');
      if (!validAmount(amount)) return refuse('amount');
      if (acc.closed && opts.allowClosed !== true) return refuse('closed');
      return book(acc, [{ accountId: acc.id, delta: -amount, kind: 'admin_debit', counterpart: null }], ofRef(actor, why));
    },
    /** SDK: holders are not checked (the calling resource is trusted), closed accounts are refused, no fee. */
    transferBetween(from: string, to: string, amount: number, actor: ActorRef, reason: string): OpResult {
      const why = validReason(reason);
      const source = byNum.get(from);
      const target = byNum.get(to);
      if (!source || !target) return refuse('notFound');
      if (!validAmount(amount)) return refuse('amount');
      if (source.closed || target.closed) return refuse('closed');
      if (source.id === target.id) return refuse('sameAccount');
      return book(source, [
        { accountId: source.id, delta: -amount, kind: 'transfer_out', counterpart: target.number },
        { accountId: target.id, delta: amount, kind: 'transfer_in', counterpart: source.number },
      ], ofRef(actor, why));
    },
    /**
     * SDK and admin: empty account, never the last personal account of its
     * holder, no fee. Company accounts close here only. `reason` is journaled.
     */
    closeAccount(number: string, actor: ActorRef, reason?: string): OpResult {
      const why = reason === undefined ? null : validReason(reason);
      const acc = byNum.get(number);
      if (!acc) return refuse('notFound');
      if (acc.closed) return refuse('closed');
      if (acc.balance !== 0) return refuse('notEmpty');
      if (acc.kind === 'personal') {
        const holder = acc.holders[0];
        const others = [...byId.values()].filter(a => a.id !== acc.id && holder !== undefined && isOpenPersonal(a, holder)).length;
        if (others === 0) return refuse('lastPersonal');
      }
      closeNow(acc, ofRef(actor, why));
      return { ok: true, balance: 0 };
    },
    /** Committed to the database before it exists in memory; `reason` is journaled on the `open` row. */
    async openCompany(label: string, holders: number[], actor: ActorRef, reason?: string): Promise<OpResult & { number?: string }> {
      const name = label.trim();
      if (!name || name.length > MAX_LABEL) throw new Error('Invalid company label');
      const why = reason === undefined ? null : validReason(reason);
      const list = await validHolders(holders);
      const { id, number } = reserve();
      await create({ id, number, kind: 'company', label: name, balance: 0, holders: list, closed: false }, ofRef(actor, why));
      return { ok: true, balance: 0, number };
    },
    /** Holders are checked first (see `validHolders`): nothing changes if one is refused. */
    async setHolders(number: string, holders: number[], actor: ActorRef): Promise<OpResult> {
      const first = byNum.get(number);
      if (!first) return refuse('notFound');
      if (first.closed) return refuse('closed');
      if (first.kind !== 'company') throw new Error('Only company accounts change holders');
      const list = await validHolders(holders);
      // Checked again: the account may have closed while the holders were read.
      const acc = byNum.get(number)!;
      if (acc.closed) return refuse('closed');
      const previous = acc.holders;
      acc.holders = list;
      queue.enqueue([clearHoldersSql(acc.id), ...holdersSql(acc.id, list)], () => {
        // A later change, already in memory, rewrites every holder row anyway.
        if (acc.holders === list) acc.holders = previous;
      });
      d.log(`CyberRP: [money] holders of ${acc.number} set to [${acc.holders.join(', ')}] by ${actor.source}`
        + (actor.accountId === undefined ? '' : ` (account ${actor.accountId})`));
      return { ok: true, balance: acc.balance };
    },
    /** Newest first; the money queue is drained first so that its rows are listed. */
    async history(number: string, offset: number, limit: number): Promise<TxRow[]> {
      const acc = byNum.get(number);
      if (!acc) return [];
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit <= 0) return [];
      await queue.drain();
      return listHistory(d.db, acc.id, offset, Math.min(limit, MAX_HISTORY_PAGE));
    },
    onCharacterDeleted,
    /** Internal shared queue for organisation writes; not part of the public SDK. */
    writeQueue: queue,
    /** Resolves once every money-queue write issued so far is committed or reported. */
    drain: queue.drain,
    /** Before the database closes: writes what it can within `timeoutMs`, gives up (and logs) failing batches. */
    stop: queue.stop,
  };
}

export type MoneyService = ReturnType<typeof createMoneyService>;
