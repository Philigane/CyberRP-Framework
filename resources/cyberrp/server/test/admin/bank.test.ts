import type { RPPlayer } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import { createAdminBank } from '../../src/admin/bank';
import type { Db } from '../../src/db/db';
import { bankAction } from '../../src/rpc/admin-schemas';
import { createMachineRegistry } from '../../src/money/machines';
import type { Account } from '../../src/money/rules';
import { createMoneyService } from '../../src/money/service';
import { setup } from '../inventory/harness';
import { makeConfig } from '../session/harness';

const admin = { id: 1, accountId: 7, locale: 'fr' } as unknown as RPPlayer;
const account = (id: number, number: string, holders: number[], balance: number, over: Partial<Account> = {}): Account =>
  ({ id, number, kind: 'personal', label: null, balance, holders, closed: false, ...over });
const NUMBER = 'MB-0000-0001';

async function harness(opts: { allowed?: boolean } = {}) {
  const h = await setup();
  const rows: unknown[] = [];
  const db: Db = {
    ...h.db,
    async query<T>(sql: string, params: unknown[] = []) {
      if (sql.includes('FROM bank_machines')) return [] as T[];
      if (sql.includes('FROM characters')) return params.filter(id => id === 5 || id === 6).map(id => ({ id })) as T[];
      if (sql.includes('bank_')) return rows as T[];
      return h.db.query<T>(sql, params);
    },
    async execute(sql, params = []) {
      if (sql.includes('INSERT INTO bank_machines')) { await h.db.execute(sql, params); return { affectedRows: 1, insertId: 9 }; }
      return h.db.execute(sql, params);
    },
  };
  const log = vi.fn();
  const money = createMoneyService({ db, inventory: h.service, players: h.players, emitter: h.emitter,
    config: makeConfig().money, inventoryConfig: h.config, log: vi.fn() });
  money.adopt(account(7, NUMBER, [5], 100));
  const spawn = vi.fn(() => 50);
  const machines = createMachineRegistry({ db, spawn, despawn: vi.fn(), log: vi.fn() });
  await machines.load();
  const teleport = vi.fn();
  const names = new Map([[5, 'Judy Alvarez']]);
  const bank = createAdminBank({
    allowed: (id, permission) => (opts.allowed ?? true) && id === 1 && (permission === 'bank' || permission === 'teleport') ? admin : undefined,
    money, machines, log,
    pose: () => ({ position: { x: 1, y: 2, z: 3 }, yaw: 90, dimension: 0 }),
    teleport,
    characters: {
      names: async (ids) => new Map(ids.flatMap(i => names.has(i) ? [[i, names.get(i)!] as const] : [])),
      search: async (q) => (q === 'judy' ? [5] : []),
      exist: async (ids) => new Set(ids.filter(i => i === 5 || i === 6)),
      find: async (q) => (q === 'ju' ? [{ id: 5, name: 'Judy Alvarez' }] : []),
    },
    t: (_locale, key, vars) => (vars ? key + ':' + Object.values(vars).join(',') : key),
  });
  return { bank, money, machines, log, spawn, teleport, h };
}

describe('admin bank', () => {
  it('refuses everything without the bank permission', async () => {
    const { bank } = await harness({ allowed: false });
    expect(await bank.execute(1, { action: 'bank.machines.list' })).toMatchObject({ ok: false, reason: 'forbidden' });
    expect(await bank.execute(1, { action: 'bank.machines.teleport', id: 'dp:0' })).toMatchObject({ ok: false, reason: 'forbidden' });
  });

  it('adjust needs a reason', async () => {
    const { bank, money } = await harness();
    for (const reason of ['', '   ', 'x'.repeat(121)]) {
      expect(await bank.execute(1, { action: 'bank.accounts.adjust', number: NUMBER, amount: 10, reason }))
        .toMatchObject({ ok: false, reason: 'reason' });
    }
    expect(money.byNumber(NUMBER)?.balance).toBe(100);
  });

  it('adjust refuses 0 and a debit larger than the balance', async () => {
    const { bank, money } = await harness();
    expect(await bank.execute(1, { action: 'bank.accounts.adjust', number: NUMBER, amount: 0, reason: 'zero' }))
      .toMatchObject({ ok: false, reason: 'amount' });
    expect(await bank.execute(1, { action: 'bank.accounts.adjust', number: NUMBER, amount: -500, reason: 'fine' }))
      .toMatchObject({ ok: false, reason: 'funds' });
    expect(money.byNumber(NUMBER)?.balance).toBe(100);
  });

  it('adjust credits or debits with the admin account as actor and logs it', async () => {
    const { bank, money, log, h } = await harness();
    expect(await bank.execute(1, { action: 'bank.accounts.adjust', number: NUMBER, amount: 50, reason: 'gift' }))
      .toMatchObject({ ok: true, balance: 150 });
    expect(await bank.execute(1, { action: 'bank.accounts.adjust', number: NUMBER, amount: -30, reason: 'fine' }))
      .toMatchObject({ ok: true, balance: 120 });
    expect(money.byNumber(NUMBER)?.balance).toBe(120);
    await money.drain();
    const tx = h.calls.filter(c => c.sql.startsWith('INSERT INTO bank_transactions'));
    expect(tx.map(c => [c.params[1], c.params[6], c.params[9]])).toEqual([['admin_credit', 7, 'gift'], ['admin_debit', 7, 'fine']]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('CyberRP: admin 7 '));
  });

  it('the place action no longer exists: schema rejects it', () => {
    expect(bankAction.safeParse({ action: 'bank.machines.place', role: 'atm', model: 'a.ent' }).success).toBe(false);
    expect(bankAction.safeParse({ action: 'bank.machines.list' }).success).toBe(true);
  });

  it('lists, transforms and teleports to drop points', async () => {
    const { bank, machines, teleport } = await harness();
    const list = await bank.execute(1, { action: 'bank.machines.list' });
    expect(list.machines).toHaveLength(103);
    expect(await bank.execute(1, { action: 'bank.machines.dropPoint', id: 'dp:0', enabled: false })).toMatchObject({ ok: true });
    expect(machines.get('dp:0')?.enabled).toBe(false);
    expect(await bank.execute(1, { action: 'bank.machines.dropPoint', id: 'dp:9999', enabled: false })).toMatchObject({ ok: false });
    await bank.execute(1, { action: 'bank.machines.teleport', id: 'dp:1' });
    expect(teleport).toHaveBeenCalledWith(1, expect.objectContaining({ x: expect.any(Number) }), 0);
  });

  it('only admins see holder names, found by number or character name', async () => {
    const { bank } = await harness();
    const byNumber = await bank.execute(1, { action: 'bank.accounts.find', query: NUMBER.toLowerCase() });
    expect(byNumber.accounts).toEqual([{ number: NUMBER, kind: 'personal', label: null, balance: 100, closed: false,
      holders: [{ id: 5, name: 'Judy Alvarez' }] }]);
    const byName = await bank.execute(1, { action: 'bank.accounts.find', query: 'judy' });
    expect(byName.accounts?.map(a => a.number)).toEqual([NUMBER]);
    expect((await bank.execute(1, { action: 'bank.accounts.find', query: 'nobody' })).accounts).toEqual([]);
  });

  it('opens a company account and changes its holders', async () => {
    const { bank, money } = await harness();
    const opened = await bank.execute(1, { action: 'bank.company.open', label: 'Arasaka', holders: [5] });
    expect(opened.ok).toBe(true);
    const number = opened.number!;
    expect(money.byNumber(number)).toMatchObject({ kind: 'company', label: 'Arasaka', holders: [5] });
    expect(await bank.execute(1, { action: 'bank.company.holders', number, holders: [5, 6] })).toMatchObject({ ok: true });
    expect(money.byNumber(number)?.holders).toEqual([5, 6]);
    expect(await bank.execute(1, { action: 'bank.company.holders', number: NUMBER, holders: [6] })).toMatchObject({ ok: false });
    expect(await bank.execute(1, { action: 'bank.company.open', label: '  ', holders: [] })).toMatchObject({ ok: false });
  });

  it('company accounts need 1+ existing holders and a label within the limit, never a generic failure', async () => {
    const { bank, money } = await harness();
    expect(await bank.execute(1, { action: 'bank.company.open', label: 'Arasaka', holders: [] }))
      .toEqual({ ok: false, reason: 'noHolder', message: 'money.admin.noHolder' });
    expect(await bank.execute(1, { action: 'bank.company.open', label: 'Arasaka', holders: [5, 99] }))
      .toEqual({ ok: false, reason: 'badHolder', message: 'money.admin.badHolder:99' });
    expect(await bank.execute(1, { action: 'bank.company.open', label: 'x'.repeat(65), holders: [5] }))
      .toMatchObject({ ok: false, reason: 'label' });
    const { number } = await bank.execute(1, { action: 'bank.company.open', label: 'Arasaka', holders: [5] });
    expect(await bank.execute(1, { action: 'bank.company.holders', number: number!, holders: [] }))
      .toMatchObject({ ok: false, reason: 'noHolder' });
    expect(await bank.execute(1, { action: 'bank.company.holders', number: number!, holders: [7] }))
      .toMatchObject({ ok: false, reason: 'badHolder', message: 'money.admin.badHolder:7' });
    expect(money.byNumber(number!)?.holders).toEqual([5]);
  });

  it('the name search also finds the closed accounts of a deleted character, marked closed', async () => {
    const { bank, money } = await harness();
    money.adopt(account(8, 'MB-0000-0002', [5], 40));
    money.onCharacterDeleted(5);
    const byName = await bank.execute(1, { action: 'bank.accounts.find', query: 'judy' });
    expect(byName.accounts?.map(a => [a.number, a.closed, a.balance])).toEqual([[NUMBER, true, 100], ['MB-0000-0002', true, 40]]);
    expect(await bank.execute(1, { action: 'bank.accounts.adjust', number: NUMBER, amount: -100, reason: 'recovery' }))
      .toMatchObject({ ok: true, balance: 0 });
  });

  it('closes an empty company account with a reason, and logs it', async () => {
    const { bank, money, log, h } = await harness();
    const { number } = await bank.execute(1, { action: 'bank.company.open', label: 'Arasaka', holders: [5] });
    money.credit(number!, 10, { source: 'test' }, 'seed');
    expect(await bank.execute(1, { action: 'bank.company.close', number: number!, reason: 'test over' }))
      .toEqual({ ok: false, reason: 'notEmpty', message: 'money.admin.closeNotEmpty:10' });
    expect(await bank.execute(1, { action: 'bank.company.close', number: number!, reason: ' ' }))
      .toMatchObject({ ok: false, reason: 'reason' });
    expect(await bank.execute(1, { action: 'bank.company.close', number: NUMBER, reason: 'nope' }))
      .toMatchObject({ ok: false, reason: 'notFound' });
    expect(money.byNumber(number!)?.closed).toBe(false);
    money.debit(number!, 10, { source: 'test' }, 'empty');
    expect(await bank.execute(1, { action: 'bank.company.close', number: number!, reason: 'test over' }))
      .toMatchObject({ ok: true, balance: 0 });
    expect(money.byNumber(number!)?.closed).toBe(true);
    expect(await bank.execute(1, { action: 'bank.company.close', number: number!, reason: 'again' }))
      .toMatchObject({ ok: false, reason: 'closed' });
    await money.drain();
    const close = h.calls.filter(c => c.sql.startsWith('INSERT INTO bank_transactions')).find(c => c.params[1] === 'close')!;
    expect([close.params[6], close.params[9]]).toEqual([7, 'test over']);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(`CyberRP: admin 7 closed company account ${number!}: test over`));
  });

  it('closing a company account needs the bank permission', async () => {
    const { bank } = await harness({ allowed: false });
    expect(await bank.execute(1, { action: 'bank.company.close', number: NUMBER, reason: 'x' })).toMatchObject({ ok: false, reason: 'forbidden' });
  });

  it('finds existing characters by name for the holder picker, only with the permission', async () => {
    const { bank, log } = await harness();
    expect(await bank.execute(1, { action: 'bank.characters.find', query: ' ju ' }))
      .toEqual({ ok: true, characters: [{ id: 5, name: 'Judy Alvarez' }] });
    expect((await bank.execute(1, { action: 'bank.characters.find', query: '  ' })).characters).toEqual([]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('CyberRP: admin 7 searched characters'));
    const denied = await harness({ allowed: false });
    expect(await denied.bank.execute(1, { action: 'bank.characters.find', query: 'ju' })).toMatchObject({ ok: false, reason: 'forbidden' });
  });
});
