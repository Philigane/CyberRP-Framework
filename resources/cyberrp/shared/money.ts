import type { TerminalButton, TerminalView } from './terminal';

export type AccountKind = 'personal' | 'company';
export type MachineRole = 'atm' | 'counter' | 'org' | 'agency' | 'garage';
export type RowAction = 'withdraw' | 'deposit' | 'transfer' | 'history' | 'close';

export type Button =
  | 'start' | 'quit' | 'back' | 'tab:personal' | 'tab:company' | 'up' | 'down'
  | `row:${number}:${RowAction}` | 'open'
  | `key:${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}` | 'key:clear' | 'key:back'
  | 'validate' | 'confirm' | 'cancel'
  /** Counter bills menu (lot 6): list, pay a row, pay from an account row. */
  | 'bills' | `bill:${number}:pay` | `billfrom:${number}`
  | TerminalButton;

export interface AccountRow { number: string; label: string | null; balance: number; canClose: boolean }
/** A due bill as the debtor sees it: never the issuer's name. */
export interface BillRow { org: string; kind: 'invoice' | 'fine'; amount: number; reason: string; at: string }
export interface HistoryRow { at: string; text: string; amount: number }

/** Screen state of a bank machine; texts are already localized by the server. */
export type MachineView =
  | { screen: 'idle'; role: MachineRole }
  | { screen: 'scan'; role: MachineRole; name: string; endsAt: number }
  | {
      screen: 'accounts'; role: MachineRole; greeting: string; tab: AccountKind | null;
      rows: AccountRow[]; first: number; more: boolean;
      /** Due bills, counters only. */
      bills?: number;
    }
  | { screen: 'bills'; role: MachineRole; rows: BillRow[]; first: number; more: boolean }
  | { screen: 'billPay'; role: MachineRole; bill: BillRow; rows: AccountRow[] }
  | {
      screen: 'amount'; role: MachineRole; op: 'withdraw' | 'deposit' | 'transfer';
      number: string; balance: number; cash: number; digits: string;
    }
  | { screen: 'recipient'; role: MachineRole; from: string; digits: string }
  | {
      screen: 'confirm'; role: MachineRole; op: 'transfer' | 'open' | 'close' | 'bill';
      amount: number | null; from: string | null; to: string | null; fee: number;
    }
  | {
      screen: 'history'; role: MachineRole; number: string; balance: number;
      rows: HistoryRow[]; first: number; more: boolean;
    }
  | { screen: 'result'; role: MachineRole; ok: boolean; title: string; detail: string }
  /** An organisation or job agency terminal (`role` org | agency). */
  | { screen: 'terminal'; role: MachineRole; terminal: TerminalView };

export interface MachineFeedItem {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  source: 'drop_point' | 'placed' | 'device';
  model: string;
  view: MachineView;
  /** True when the receiving player is the one using this machine; never an id. */
  mine: boolean;
}

export const ROWS_PER_PAGE = 3;
export const HISTORY_PER_PAGE = 4;
export const MAX_DIGITS = 9;
