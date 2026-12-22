import type { Locale } from '@cyberrp/sdk/types';
import type { AccountRow, Button, MachineView } from '../../../shared/money';
import { drawTerminal } from './terminal-layout';
import { groupDigits } from '../../../shared/locale';
import { coreText } from '../../../shared/core-texts';

/**
 * One thing drawn on a machine screen, in root units.
 * - `text`: a label, never clickable.
 * - `button`: clickable over its whole box; framed (`outline`, filled when `active`) or an invisible zone (`none`).
 * - `box`: decoration, an outline frame or a filled panel/line (`fill`, with `opacity`).
 * - `bar`: the scan line; the ink layer moves it every frame, its `y` here is the top of its sweep.
 */
export type Element = {
  kind: 'text' | 'button' | 'box' | 'bar';
  text: string;
  x: number; y: number; w: number; h: number;
  fontSize: number;
  button?: Button;
  tone?: 'normal' | 'dim' | 'ok' | 'error';
  align?: 'left' | 'center' | 'right';
  frame?: 'outline' | 'fill' | 'none';
  /** Filled button (the active tab). */
  active?: boolean;
  /** Opacity of a filled box, or of an invisible zone's fill. */
  opacity?: number;
};
type Size = { x: number; y: number };

/** The screens are designed on the drop point's root (1000 x 555), as the mockups, and scaled to any other. */
const BASE = { x: 1000, y: 555 };

/**
 * Every icon text, in one place. Seen in game (task 8 fixes): the raj font has no arrows nor
 * ≡ ✕ ✓ ▲ ▼ ◀ ▶ ⟵ ⌫, but draws • · — € $ × … « » ° ± ¦ § and accented capitals.
 * Scrolling uses words (STRINGS.up / STRINGS.down), readable first.
 */
export const GLYPHS = {
  withdraw: '-', deposit: '+', transfer: '»', history: 'H', close: '×',
  backspace: '«', arrow: '»', dot: ' · ', ellipsis: '…',
} as const;

const g = GLYPHS;
/** Names of the machine texts: `machine.<name>` in the core's `ui` section. */
const STRING_NAMES = [
  'atm', 'counter', 'start', 'scanning', 'still', 'personal', 'company', 'legendCounter',
  'up', 'down', 'quit', 'open', 'back', 'validate', 'next', 'cancel',
  'confirm', 'doOpen', 'doClose', 'withdrawBtn', 'depositBtn',
  'withdraw', 'deposit', 'transfer', 'balance', 'cash',
  'recipient', 'from', 'fee', 'amount',
  'confirmTransfer', 'confirmOpen', 'confirmClose',
  'bills', 'payBill', 'payFrom', 'confirmBill', 'invoice', 'fine', 'noBills',
  'openFee', 'openFrom', 'final', 'empty', 'agency',
] as const;

/** The machine texts in `locale`, glyphs filled; a `{number}`-like placeholder is kept for the caller. */
function strings(locale: Locale): Record<(typeof STRING_NAMES)[number], string> {
  return Object.fromEntries(
    STRING_NAMES.map((name) => [name, coreText(`machine.${name}`, locale).replace(/\{(\w+)\}/g, (whole, k: string) => (k in g ? g[k as keyof typeof g] : whole))]),
  ) as Record<(typeof STRING_NAMES)[number], string>;
}
export type Strings = ReturnType<typeof strings>;

/** `1250` → `1 250 €$` (fr) or `1,250 €$` (en), the same grouping as the server's texts. */
export function money(n: number, locale: Locale): string {
  return `${groupDigits(n, locale)} €$`;
}

const up = (s: string) => s.toUpperCase();
type Extra = Pick<Element, 'tone' | 'align' | 'frame' | 'active' | 'opacity'>;

/** Collects elements given in base units and scales them to the root. */
function canvas(size: Size) {
  const sx = size.x / BASE.x, sy = size.y / BASE.y, sf = Math.min(sx, sy);
  const out: Element[] = [];
  const put = (kind: Element['kind'], text: string, x: number, y: number, w: number, h: number, font: number,
    extra: Extra & { button?: Button } = {}) => {
    out.push({ kind, text: up(text), x: x * sx, y: y * sy, w: w * sx, h: h * sy, fontSize: font * sf, ...extra });
  };
  return {
    out,
    text: (s: string, x: number, y: number, w: number, h: number, font: number, extra: Extra = {}) =>
      put('text', s, x, y, w, h, font, extra),
    button: (s: string, b: Button, x: number, y: number, w: number, h: number, font: number, extra: Extra = {}) =>
      put('button', s, x, y, w, h, font, { button: b, tone: 'normal', ...extra }),
    frame: (x: number, y: number, w: number, h: number, tone: Element['tone'] = 'dim') =>
      put('box', '', x, y, w, h, 1, { frame: 'outline', tone }),
    fill: (x: number, y: number, w: number, h: number, opacity: number, tone: Element['tone'] = 'normal') =>
      put('box', '', x, y, w, h, 1, { frame: 'fill', opacity, tone }),
    bar: (x: number, y: number, w: number, h: number) => put('bar', '', x, y, w, h, 1),
  };
}
export type Canvas = ReturnType<typeof canvas>;

/** Draws the elements of a view, in proportions of the root `size`. Pure. */
export function layout(view: MachineView, size: Size, locale: Locale = 'fr'): Element[] {
  const c = canvas(size);
  const t = strings(locale);
  const { text, button, frame, fill } = c;
  const brand = view.role === 'counter' ? `MARMUR BANK${g.dot}${t.counter}` : 'MARMUR BANK';
  /** Dark panel, screen frame, brand top-left, `right` top-right, highlighted line (accounts draw their own). */
  const header = (right = '', line = true) => {
    fill(0, 0, 1000, 555, 0.06);
    frame(0, 0, 1000, 555);
    text(brand, 30, 16, 520, 44, 32, { align: 'left' });
    if (right) text(right, 470, 20, 500, 38, 25, { align: 'right', tone: 'dim' });
    if (line) fill(30, 66, 940, 4, 1);
  };

  switch (view.screen) {
    case 'idle':
      // The whole screen is the start button; the texts on it do not catch clicks.
      // It is also the dark panel: nothing that does not catch clicks lies on top of it but texts and frames.
      button('', 'start', 0, 0, 1000, 555, 1, { frame: 'none', opacity: 0.06 });
      frame(0, 0, 1000, 555);
      text('MARMUR BANK', 0, 140, 1000, 100, 83);
      text(view.role === 'counter' ? t.counter : t.atm, 0, 245, 1000, 50, 37);
      button(t.start, 'start', 190, 335, 620, 72, 33);
      break;
    case 'scan':
      header();
      frame(427, 110, 146, 180);
      text(t.scanning, 0, 310, 1000, 48, 37);
      text(t.still, 0, 362, 1000, 34, 25, { tone: 'dim' });
      text(view.name, 0, 410, 1000, 44, 31);
      c.bar(0, 80, 1000, 6);
      break;
    case 'accounts':
      accounts(c, view, t, locale, header);
      break;
    case 'amount': {
      header(`${t[view.op]}${g.dot}${t.balance} ${money(view.balance, locale)}`);
      text(t.amount, 46, 110, 440, 32, 25, { align: 'left', tone: 'dim' });
      text(money(view.digits ? Number(view.digits) : 0, locale), 46, 145, 440, 90, 75, { align: 'left' });
      text(view.number, 46, 250, 440, 32, 25, { align: 'left', tone: 'dim' });
      if (view.op !== 'transfer') text(`${t.cash} : ${money(view.cash, locale)}`, 46, 290, 440, 32, 25, { align: 'left', tone: 'dim' });
      keypad(c);
      button(t.back, 'back', 38, 465, 190, 62, 31, { tone: 'dim' });
      button(t.validate, 'validate', 246, 465, 210, 62, 31);
      break;
    }
    case 'recipient': {
      header(`${t.from} ${view.from}`);
      text(t.recipient, 46, 110, 440, 32, 25, { align: 'left', tone: 'dim' });
      const d = view.digits.padEnd(8, '_');
      text(`MB-${d.slice(0, 4)}-${d.slice(4, 8)}`, 46, 145, 440, 80, 58, { align: 'left' });
      keypad(c);
      button(t.back, 'back', 38, 465, 190, 62, 31, { tone: 'dim' });
      button(t.next, 'validate', 246, 465, 210, 62, 31);
      break;
    }
    case 'confirm': {
      header();
      if (view.op === 'transfer' || view.op === 'bill') {
        text(view.op === 'bill' ? t.confirmBill : t.confirmTransfer, 0, 110, 1000, 45, 35);
        text(money(view.amount ?? 0, locale), 0, 160, 1000, 80, 70);
        text(`${view.from ?? ''} ${g.arrow} ${view.to ?? ''}`, 0, 245, 1000, 45, 35);
        text(`${t.fee} : ${money(view.fee, locale)}`, 0, 295, 1000, 32, 25, { tone: 'dim' });
        button(t.cancel, 'cancel', 280, 380, 210, 62, 31, { tone: 'dim' });
        button(t.confirm, 'confirm', 510, 380, 210, 62, 31);
      } else if (view.op === 'open') {
        text(t.confirmOpen, 0, 160, 1000, 45, 35);
        text(`${t.openFee} : ${money(view.fee, locale)}`, 0, 215, 1000, 32, 25, { tone: 'dim' });
        if (view.from) text(`${t.openFrom} ${view.from}`, 0, 255, 1000, 32, 25, { tone: 'dim' });
        button(t.cancel, 'cancel', 280, 340, 210, 62, 31, { tone: 'dim' });
        button(t.doOpen, 'confirm', 510, 340, 210, 62, 31);
      } else {
        text(t.confirmClose.replace('{number}', view.from ?? ''), 0, 160, 1000, 45, 35);
        text(t.final, 0, 215, 1000, 32, 25, { tone: 'dim' });
        if (view.fee > 0) text(`${t.fee} : ${money(view.fee, locale)}`, 0, 255, 1000, 32, 25, { tone: 'dim' });
        button(t.cancel, 'cancel', 280, 340, 210, 62, 31, { tone: 'dim' });
        button(t.doClose, 'confirm', 510, 340, 210, 62, 31, { tone: 'error' });
      }
      break;
    }
    case 'history': {
      header(`${view.number}${g.dot}${money(view.balance, locale)}`);
      if (!view.rows.length) text(t.empty, 0, 200, 1000, 45, 31, { tone: 'dim' });
      view.rows.slice(0, 4).forEach((r, i) => {
        const y = 86 + i * 82;
        text(r.at, 38, y, 170, 70, 27, { align: 'left', tone: 'dim' });
        text(r.text, 215, y, 500, 70, 27, { align: 'left' });
        text(`${r.amount > 0 ? '+' : ''}${money(r.amount, locale)}`, 680, y, 170, 70, 29,
          { align: 'right', tone: r.amount < 0 ? 'error' : 'ok' });
        fill(38, y + 74, 820, 2, 0.5, 'dim');
      });
      if (view.first > 0) button(t.up, 'up', 870, 90, 100, 66, 24);
      if (view.more) button(t.down, 'down', 870, 166, 100, 66, 24);
      button(t.back, 'back', 38, 465, 190, 62, 31, { tone: 'dim' });
      break;
    }
    case 'result':
      header();
      text(view.title, 0, 175, 1000, 85, 70, { tone: view.ok ? 'ok' : 'error' });
      text(view.detail, 0, 270, 1000, 45, 37);
      break;
    case 'terminal':
      drawTerminal(c, view.terminal, t, keypad);
      break;
    case 'bills': {
      header(t.bills);
      if (!view.rows.length) text(t.noBills, 0, 200, 1000, 45, 31, { tone: 'dim' });
      view.rows.slice(0, 3).forEach((r, i) => {
        const y = 86 + i * 84, h = 74;
        frame(38, y, 924, h);
        text(`${r.kind === 'fine' ? t.fine : t.invoice}${g.dot}${r.org}`, 55, y + 4, 560, 36, 28, { align: 'left', tone: r.kind === 'fine' ? 'error' : 'normal' });
        text(`${r.at}${g.dot}${r.reason}`, 55, y + 38, 560, 30, 22, { align: 'left', tone: 'dim' });
        text(money(r.amount, locale), 600, y, 190, h, 31, { align: 'right' });
        button(t.payBill, `bill:${i}:pay` as Button, 810, y + 11, 140, 52, 26);
      });
      button(t.back, 'back', 38, 465, 190, 62, 31, { tone: 'dim' });
      if (view.first > 0) button(t.up, 'up', 240, 465, 170, 62, 26);
      if (view.more) button(t.down, 'down', 420, 465, 170, 62, 26);
      break;
    }
    case 'billPay': {
      header(`${view.bill.kind === 'fine' ? t.fine : t.invoice}${g.dot}${view.bill.org}`);
      text(money(view.bill.amount, locale), 0, 80, 1000, 60, 48);
      text(view.bill.reason, 0, 140, 1000, 34, 25, { tone: 'dim' });
      text(t.payFrom, 46, 182, 600, 32, 25, { align: 'left', tone: 'dim' });
      view.rows.slice(0, 3).forEach((r, i) => {
        const y = 220 + i * 78, h = 68;
        frame(38, y, 924, h);
        text(r.label ?? r.number, 55, y, 420, h, 29, { align: 'left' });
        text(money(r.balance, locale), 470, y, 280, h, 29, { align: 'right' });
        button(t.payBill, `billfrom:${i}` as Button, 810, y + 9, 140, 50, 26);
      });
      button(t.back, 'back', 38, 465, 190, 62, 31, { tone: 'dim' });
      break;
    }
  }
  return c.out;
}

/** The list of accounts: tabs when there are company accounts, framed rows, actions right of each balance. */
function accounts(c: Canvas, view: Extract<MachineView, { screen: 'accounts' }>, t: Strings, locale: Locale,
  header: (right?: string, line?: boolean) => void) {
  const { text, button, frame, fill } = c;
  const counter = view.role === 'counter';
  header(view.greeting, false);
  const bills = counter && view.bills ? view.bills : 0;
  if (bills) button(`${t.bills} (${bills})`, 'bills', 736, 78, 226, 44, 27, { tone: 'error' });
  if (view.tab) {
    button(t.personal, 'tab:personal', 38, 78, 170, 44, 29, { active: view.tab === 'personal', tone: view.tab === 'personal' ? 'normal' : 'dim' });
    button(t.company, 'tab:company', 216, 78, 210, 44, 29, { active: view.tab === 'company', tone: view.tab === 'company' ? 'normal' : 'dim' });
  }
  const top = view.tab || bills ? 130 : 86;
  view.rows.slice(0, 3).forEach((r: AccountRow, i) => {
    const y = top + i * 84, h = 74;
    frame(38, y, 924, h);
    const numberW = counter ? 330 : 380;
    if (r.label) {
      text(r.label, 55, y + 4, numberW, 36, 28, { align: 'left' });
      text(r.number, 55, y + 38, numberW, 30, 22, { align: 'left', tone: 'dim' });
    } else {
      text(r.number, 55, y, numberW, h, 31, { align: 'left' });
    }
    const amountX = counter ? 395 : 440;
    text(money(r.balance, locale), amountX, y, 210, h, 31, { align: 'right' });
    if (counter) {
      const icons = [['withdraw', g.withdraw], ['deposit', g.deposit], ['transfer', g.transfer], ['history', g.history]] as const;
      icons.forEach(([a, label], k) => { button(label, `row:${i}:${a}`, 628 + k * 66, y + 11, 58, 52, 31); });
      if (r.canClose) button(g.close, `row:${i}:close`, 892, y + 11, 58, 52, 31, { tone: 'error' });
      else { frame(892, y + 11, 58, 52); text(g.close, 892, y + 11, 58, 52, 31, { tone: 'dim' }); }
    } else {
      button(t.withdrawBtn, `row:${i}:withdraw`, 664, y + 11, 136, 52, 26);
      button(t.depositBtn, `row:${i}:deposit`, 810, y + 11, 140, 52, 26);
    }
  });
  if (counter) text(t.legendCounter, 0, 424, 1000, 30, 22, { tone: 'dim' });
  button(t.quit, 'quit', 38, 465, 190, 62, 31, { tone: 'dim' });
  if (view.first > 0) button(t.up, 'up', 240, 465, 170, 62, 26);
  if (view.more) button(t.down, 'down', 420, 465, 170, 62, 26);
  if (counter) button(t.open, 'open', 600, 465, 362, 62, 29);
  fill(38, top - 4, 924, 3, 1);
}

/** 1-9, then C, 0, <- in a 3 x 4 grid of framed keys, right side. */
function keypad(c: Canvas) {
  const keys: [string, Button][] = [
    ['1', 'key:1'], ['2', 'key:2'], ['3', 'key:3'], ['4', 'key:4'], ['5', 'key:5'], ['6', 'key:6'],
    ['7', 'key:7'], ['8', 'key:8'], ['9', 'key:9'], ['C', 'key:clear'], ['0', 'key:0'], [GLYPHS.backspace, 'key:back'],
  ];
  keys.forEach(([label, b], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const dim = b === 'key:clear' || b === 'key:back';
    c.button(label, b, 517 + col * 149, 86 + row * 88, 137, 76, 37, dim ? { tone: 'dim' } : {});
  });
}

