import type { Locale } from '@cyberrp/sdk/types';
import { ROWS_PER_PAGE, type AccountKind, type AccountRow, type HistoryRow } from '../../../shared/money';
import type { TxRow } from './repo';
import { groupDigits } from '../../../shared/locale';
import { canClose, type Account, type Refusal } from './rules';

export type Translate = (locale: Locale, key: string, vars?: Record<string, string | number>) => string;

/** `1250` → `1 250` (fr) or `1,250` (en), `Intl` for other languages; the sign is kept. */
export function formatAmount(n: number, locale: Locale): string {
  return groupDigits(n, locale);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Server local time, `DD/MM HH:mm`. */
export function formatAt(at: Date): string {
  return `${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** One journal row as the holder sees it: no name, only the other account number. */
export function historyRow(row: TxRow, locale: Locale, t: Translate): HistoryRow {
  const vars = { number: row.counterpart ?? '' };
  return { at: formatAt(row.at), text: t(locale, `money.history.${row.kind}`, vars), amount: row.amount };
}

/** Text of a refusal: the hook's own message, otherwise the localized reason. */
export function refusalText(refusal: Refusal, locale: Locale, t: Translate): string {
  return refusal.message ?? t(locale, `money.refusal.${refusal.reason}`);
}

export type AccountPage = {
  /** null when the player only has personal accounts: no tabs. */
  tab: AccountKind | null;
  first: number;
  page: Account[];
  more: boolean;
};

/** The accounts shown for the wanted tab and scroll position, both clamped to what exists. */
export function accountPage(accounts: readonly Account[], tab: AccountKind, first: number): AccountPage {
  const tabs = accounts.some(a => a.kind === 'company');
  const kind: AccountKind = tabs ? tab : 'personal';
  const list = accounts.filter(a => a.kind === kind);
  const last = Math.max(0, Math.floor((list.length - 1) / ROWS_PER_PAGE) * ROWS_PER_PAGE);
  const start = Math.min(Math.max(0, first), last);
  return {
    tab: tabs ? kind : null,
    first: start,
    page: list.slice(start, start + ROWS_PER_PAGE),
    more: start + ROWS_PER_PAGE < list.length,
  };
}

export const personalCount = (accounts: readonly Account[]) => accounts.filter(a => a.kind === 'personal').length;

/** `canClose` is only true at a counter, the one place where an account can be closed. */
export function accountRow(acc: Account, characterId: number, personal: number, counter: boolean): AccountRow {
  return {
    number: acc.number,
    label: acc.label,
    balance: acc.balance,
    canClose: counter && canClose(acc, characterId, personal) === true,
  };
}
