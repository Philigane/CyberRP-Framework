import type { AccountInfo, CyberRPServerApi } from '@cyberrp/sdk/types';
import type { HookRegistry } from './hooks';
import type { Account } from './rules';
import type { MoneyService } from './service';

const info = (a: Account): AccountInfo =>
  ({ number: a.number, kind: a.kind, label: a.label, balance: a.balance, holders: [...a.holders], closed: a.closed });

/**
 * The `money` namespace handed to a resource. Its calls bypass the hooks and
 * carry no fee; the journal source is the resource name.
 */
export function createMoneySdk(d: { money: MoneyService; hooks: HookRegistry }) {
  const { money, hooks } = d;
  return {
    forOwner(owner: string): CyberRPServerApi['money'] {
      const ctx = { machineId: null, source: owner, fee: 0 };
      const actor = { source: owner };
      return {
        accounts: id => money.accountsOf(id).map(info),
        account: number => {
          const acc = money.byNumber(number);
          return acc && info(acc);
        },
        history: (number, offset = 0, limit = 20) => money.history(number, offset, limit),
        credit: (number, amount, reason) => money.credit(number, amount, actor, reason),
        debit: (number, amount, reason) => money.debit(number, amount, actor, reason),
        transfer: (from, to, amount, reason) => money.transferBetween(from, to, amount, actor, reason),
        openPersonal: id => money.open(id, ctx),
        openCompany: (label, holders) => money.openCompany(label, holders, actor),
        close: number => money.closeAccount(number, actor),
        setHolders: (number, holders) => money.setHolders(number, holders, actor),
        before: (op, handler) => hooks.register(owner, op, handler),
      };
    },
    releaseOwner: (owner: string): void => hooks.releaseOwner(owner),
  };
}
