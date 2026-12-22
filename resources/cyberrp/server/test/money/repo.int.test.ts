import { describe, expect, it } from 'vitest';
import {
  closeSql, deltaSql, insertAccount, listHistory, liveCharacterIds, loadAccounts, removeHolderSql, txSql,
} from '../../src/money/repo';
import { resolveAccount } from '../../src/repos/accounts.repo';
import { insertCharacter, softDeleteCharacter } from '../../src/repos/characters.repo';
import { testDbUrl, useTestDb } from '../repos/helpers';
import { makeCharacter } from '../session/harness';

const actor = { actorCharacterId: null, actorAccountId: null, machineId: null, source: 'cyberrp', reason: null };

describe.skipIf(!testDbUrl)('money repo (integration)', () => {
  const t = useTestDb();

  async function character(externalId: string) {
    const { accountId } = await resolveAccount(t.db, 'dev', externalId, 'en');
    const template = makeCharacter(0, accountId);
    const id = await t.db.transaction(tx => insertCharacter(tx, accountId, {
      firstname: template.firstname, lastname: template.lastname,
      birthdate: template.birthdate, sex: template.sex,
    }, template.description, template.position));
    return { id, accountId };
  }

  it('creates, moves, closes and reads accounts', async () => {
    const a = await character('a');
    const b = await character('b');
    await t.db.transaction(tx => insertAccount(tx,
      { id: 1, number: 'MB-0000-0001', kind: 'personal', label: null, balance: 100, holders: [a.id], closed: false }, actor));
    await t.db.transaction(tx => insertAccount(tx,
      { id: 2, number: 'MB-0000-0002', kind: 'company', label: 'Arasaka', balance: 0, holders: [a.id, b.id], closed: false }, actor));
    await t.db.transaction(async tx => {
      for (const s of [deltaSql(1, -30), deltaSql(2, 30),
        txSql({ ...actor, machineId: 'dp:12', reason: 'test', accountId: 1, kind: 'transfer_out', amount: -30, balanceAfter: 70, counterpart: 'MB-0000-0002' }),
        txSql({ ...actor, accountId: 2, kind: 'transfer_in', amount: 30, balanceAfter: 30, counterpart: 'MB-0000-0001' }),
        closeSql(1), removeHolderSql(2, a.id)]) await tx.execute(s.sql, s.params);
    });
    expect(await loadAccounts(t.db)).toEqual([
      { id: 1, number: 'MB-0000-0001', kind: 'personal', label: null, balance: 70, holders: [a.id], closed: true },
      { id: 2, number: 'MB-0000-0002', kind: 'company', label: 'Arasaka', balance: 30, holders: [b.id], closed: false },
    ]);
    const history = await listHistory(t.db, 1, 0, 10);
    expect(history.map(r => [r.kind, r.amount, r.balanceAfter, r.counterpart, r.reason]))
      .toEqual([['transfer_out', -30, 70, 'MB-0000-0002', 'test'], ['open', 100, 100, null, null]]);
    const [machine] = await t.db.query<{ machine_id: string }>(
      "SELECT machine_id FROM bank_transactions WHERE kind = 'transfer_out'");
    expect(machine?.machine_id).toBe('dp:12');
    expect(await listHistory(t.db, 1, 1, 10)).toHaveLength(1);
    await softDeleteCharacter(t.db, b.accountId, b.id);
    expect(await liveCharacterIds(t.db)).toEqual([a.id]);
  });
});
