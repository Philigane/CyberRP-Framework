import { z } from 'zod';
import type { Button, MachineFeedItem, MachineView } from '../../../shared/money';
import type { TerminalView } from '../../../shared/terminal';

const BUTTON = /^(?:start|quit|back|duty:(?:on|off)|tab:personal|tab:company|up|down|open|validate|confirm|cancel|key:(?:[0-9]|clear|back)|row:\d{1,3}:(?:withdraw|deposit|transfer|history|close)|bills|bill:\d{1,3}:pay|billfrom:\d{1,3}|ttab:[a-z]{1,16}|trow:\d{1,3}:[a-z]{1,16})$/;
/** Button of the machine screens (the same union as the shared type). */
export const buttonSchema = z.custom<Button>(v => typeof v === 'string' && v.length <= 32 && BUTTON.test(v), 'Invalid button');

/** `money.press` input; the id is a bounded string, `seq` an integer the session de-duplicates. */
export const pressSchema = z.object({
  machineId: z.string().min(1).max(64),
  button: buttonSchema,
  seq: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});

const text = z.string().max(256);
const role = z.enum(['atm', 'counter', 'org', 'agency', 'garage']);
const amount = z.number().int();
const accountRow = z.object({ number: text, label: text.nullable(), balance: amount, canClose: z.boolean() });
const billRow = z.object({ org: text, kind: z.enum(['invoice', 'fine']), amount, reason: text, at: text });
const historyRow = z.object({ at: text, text, amount });
const rows = <T extends z.ZodType>(row: T) => z.array(row).max(16);

const terminalRow = z.object({ text, sub: text, actions: z.array(z.object({ id: z.string().max(16), label: text })).max(4) });
const terminalViewSchema: z.ZodType<TerminalView> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('idle'), title: text, start: text }),
  z.object({ kind: z.literal('scan'), title: text, name: text, endsAt: z.number() }),
  z.object({ kind: z.literal('duty'), title: text, heading: text, detail: text, take: text, cancel: text }),
  z.object({
    kind: z.literal('list'), title: text, heading: text,
    tabs: z.array(z.object({ id: z.string().max(16), label: text, active: z.boolean() })).max(6),
    rows: rows(terminalRow), first: z.number().int(), more: z.boolean(), empty: text, dutyOff: text.optional(),
  }),
  z.object({ kind: z.literal('amount'), title: text, heading: text, digits: text }),
  z.object({ kind: z.literal('confirm'), title: text, heading: text, detail: text }),
  z.object({ kind: z.literal('result'), title: text, ok: z.boolean(), text, detail: text }),
]);

export const machineViewSchema: z.ZodType<MachineView> = z.discriminatedUnion('screen', [
  z.object({ screen: z.literal('idle'), role }),
  z.object({ screen: z.literal('scan'), role, name: text, endsAt: z.number() }),
  z.object({
    screen: z.literal('accounts'), role, greeting: text, tab: z.enum(['personal', 'company']).nullable(),
    rows: rows(accountRow), first: z.number().int(), more: z.boolean(), bills: z.number().int().optional(),
  }),
  z.object({ screen: z.literal('bills'), role, rows: rows(billRow), first: z.number().int(), more: z.boolean() }),
  z.object({ screen: z.literal('billPay'), role, bill: billRow, rows: rows(accountRow) }),
  z.object({
    screen: z.literal('amount'), role, op: z.enum(['withdraw', 'deposit', 'transfer']),
    number: text, balance: amount, cash: amount, digits: text,
  }),
  z.object({ screen: z.literal('recipient'), role, from: text, digits: text }),
  z.object({
    screen: z.literal('confirm'), role, op: z.enum(['transfer', 'open', 'close', 'bill']),
    amount: amount.nullable(), from: text.nullable(), to: text.nullable(), fee: amount,
  }),
  z.object({
    screen: z.literal('history'), role, number: text, balance: amount,
    rows: rows(historyRow), first: z.number().int(), more: z.boolean(),
  }),
  z.object({ screen: z.literal('result'), role, ok: z.boolean(), title: text, detail: text }),
  z.object({ screen: z.literal('terminal'), role, terminal: terminalViewSchema }),
]);

export const machineFeedItemSchema: z.ZodType<MachineFeedItem> = z.object({
  id: z.string().max(64),
  x: z.number(), y: z.number(), z: z.number(), yaw: z.number(),
  source: z.enum(['drop_point', 'placed', 'device']),
  model: z.string().max(256),
  view: machineViewSchema,
  mine: z.boolean(),
});
