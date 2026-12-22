import { describe, expect, it } from 'vitest';
import { layout, type Element } from '../src/money/layout';
import type { AccountRow, MachineView } from '../../shared/money';

const ATM = { x: 1000, y: 555 };
const row = (n: number, balance = 100): AccountRow => ({ number: `MB-0000-000${n}`, label: null, balance, canClose: false });
const accounts = (rows: AccountRow[], extra: Partial<Extract<MachineView, { screen: 'accounts' }>> = {}): MachineView => ({
  screen: 'accounts', role: 'atm', greeting: 'Bonjour, Jackie Welles', tab: null, rows, first: 0, more: false, ...extra,
});
const buttons = (els: Element[]) => els.filter(e => e.kind === 'button').map(e => e.button);
const inside = (els: Element[], size: { x: number; y: number }) => {
  for (const e of els) {
    expect(e.x, e.text).toBeGreaterThanOrEqual(0);
    expect(e.y, e.text).toBeGreaterThanOrEqual(0);
    expect(e.x + e.w, e.text).toBeLessThanOrEqual(size.x);
    expect(e.y + e.h, e.text).toBeLessThanOrEqual(size.y);
    expect(e.fontSize, e.text).toBeGreaterThan(0);
  }
};

describe('money screen layout', () => {
  it('accounts with 3 rows on an ATM: withdraw and deposit on each row, all inside the screen', () => {
    const els = layout(accounts([row(1), row(2), row(3)]), ATM);
    for (const i of [0, 1, 2]) {
      expect(buttons(els).filter(b => b?.startsWith(`row:${i}:`)).sort()).toEqual([`row:${i}:deposit`, `row:${i}:withdraw`]);
    }
    expect(buttons(els)).toContain('quit');
    expect(buttons(els)).not.toContain('open');
    inside(els, ATM);
  });

  it('accounts with tabs and a 4th account: tabs and the down arrow are shown, no up arrow', () => {
    const els = layout(accounts([row(1), row(2), row(3)], { tab: 'personal', more: true }), ATM);
    expect(buttons(els)).toEqual(expect.arrayContaining(['tab:personal', 'tab:company', 'down']));
    expect(buttons(els)).not.toContain('up');
    inside(els, ATM);
  });

  it('counter accounts: five row actions, open, and a closable row only when allowed', () => {
    const els = layout(accounts([{ ...row(1), canClose: true }, row(2)], { role: 'counter' }), ATM);
    expect(buttons(els).filter(b => b?.startsWith('row:0:'))).toHaveLength(5);
    expect(buttons(els)).not.toContain('row:1:close');
    expect(buttons(els)).toContain('open');
    inside(els, ATM);
  });

  it('amount: a 12-key pad, back and validate', () => {
    const view: MachineView = { screen: 'amount', role: 'atm', op: 'withdraw', number: 'MB-1234-5678', balance: 1250, cash: 40, digits: '350' };
    const els = layout(view, ATM);
    expect(buttons(els).filter(b => b?.startsWith('key:'))).toHaveLength(12);
    expect(buttons(els)).toEqual(expect.arrayContaining(['back', 'validate', 'key:clear', 'key:back']));
    expect(els.some(e => e.text.includes('350'))).toBe(true);
    inside(els, ATM);
  });

  it('keeps every screen inside the root', () => {
    const views: MachineView[] = [
      { screen: 'idle', role: 'atm' },
      { screen: 'scan', role: 'atm', name: 'Jackie Welles', endsAt: 0 },
      { screen: 'recipient', role: 'counter', from: 'MB-1234-5678', digits: '1234' },
      { screen: 'confirm', role: 'counter', op: 'transfer', amount: 50, from: 'MB-1234-5678', to: 'MB-8765-4321', fee: 2 },
      { screen: 'confirm', role: 'counter', op: 'open', amount: null, from: null, to: null, fee: 0 },
      { screen: 'confirm', role: 'counter', op: 'close', amount: null, from: 'MB-1234-5678', to: null, fee: 0 },
      { screen: 'history', role: 'counter', number: 'MB-1234-5678', balance: 10, first: 4, more: true,
        rows: [1, 2, 3, 4].map(i => ({ at: '05/12 10:0' + i, text: 'Retrait', amount: -i })) },
      { screen: 'result', role: 'atm', ok: true, title: 'Retrait effectué', detail: '50 €$ · nouveau solde 1 200 €$' },
    ];
    for (const view of views) inside(layout(view, ATM), ATM);
  });

  it('idle: the whole screen is the start button, its texts do not catch clicks; scan has a bar and no button', () => {
    const idle = layout({ screen: 'idle', role: 'atm' }, ATM);
    expect(new Set(buttons(idle))).toEqual(new Set(['start']));
    expect(idle[0]).toMatchObject({ kind: 'button', button: 'start', x: 0, y: 0, w: 1000, h: 555, frame: 'none' });
    const scan = layout({ screen: 'scan', role: 'atm', name: 'Jackie Welles', endsAt: 0 }, ATM);
    expect(buttons(scan)).toEqual([]);
    expect(scan.filter(e => e.kind === 'bar')).toHaveLength(1);
  });

  it('scales with the root size: 2000 x 1110 gives the same proportions', () => {
    const view = accounts([row(1), row(2), row(3)], { tab: 'company', more: true, first: 3 });
    const small = layout(view, ATM);
    const big = layout(view, { x: 2000, y: 1110 });
    expect(big).toHaveLength(small.length);
    big.forEach((e, i) => {
      const s = small[i]!;
      expect({ ...e, x: e.x / 2, y: e.y / 2, w: e.w / 2, h: e.h / 2, fontSize: e.fontSize / 2 }).toEqual(s);
    });
  });

  it('labels follow the locale', () => {
    const fr = layout({ screen: 'idle', role: 'counter' }, ATM, 'fr').map(e => e.text);
    const en = layout({ screen: 'idle', role: 'counter' }, ATM, 'en').map(e => e.text);
    expect(fr).toContain('MARMUR BANK');
    expect(en).toContain('MARMUR BANK');
    expect(fr).not.toEqual(en);
  });

  it('ATM rows carry framed WITHDRAW / DEPOSIT word buttons right of the balance', () => {
    const els = layout(accounts([row(1, 1250)]), ATM);
    const balance = els.find(e => e.text === '1 250 €$')!;
    const take = els.find(e => e.button === 'row:0:withdraw')!;
    const give = els.find(e => e.button === 'row:0:deposit')!;
    expect([take.text, give.text]).toEqual(['RETIRER', 'DÉPOSER']);
    expect(take.x).toBeGreaterThanOrEqual(balance.x + balance.w);
    expect(take.frame ?? 'outline').toBe('outline');
    expect(els.filter(e => e.kind === 'box' && e.frame === 'outline').length).toBeGreaterThan(0);
  });

  it('draws only signs seen drawn in game (ASCII, Latin-1, € … —), never arrows', () => {
    const views: MachineView[] = [
      { screen: 'idle', role: 'counter' },
      { screen: 'scan', role: 'atm', name: 'Jackie Welles', endsAt: 0 },
      accounts([{ ...row(1), canClose: true }, row(2), row(3)], { role: 'counter', tab: 'company', first: 3, more: true }),
      accounts([row(1), row(2), row(3)], { tab: 'personal', more: true, first: 3 }),
      { screen: 'amount', role: 'atm', op: 'deposit', number: 'MB-1234-5678', balance: 1, cash: 2, digits: '' },
      { screen: 'recipient', role: 'counter', from: 'MB-1234-5678', digits: '12' },
      { screen: 'confirm', role: 'counter', op: 'transfer', amount: 50, from: 'MB-1', to: 'MB-2', fee: 2 },
      { screen: 'confirm', role: 'counter', op: 'close', amount: null, from: 'MB-1', to: null, fee: 0 },
      { screen: 'history', role: 'counter', number: 'MB-1', balance: 1, first: 4, more: true, rows: [{ at: '05/12 10:00', text: 'Retrait', amount: -5 }] },
    ];
    for (const locale of ['fr', 'en'] as const) {
      for (const view of views) {
        for (const e of layout(view, ATM, locale)) expect(e.text, e.text).toMatch(/^[ -~ -ÿ€…—•Œ]*$/);
      }
    }
  });
});

describe('counter bills screens', () => {
  const COUNTER = { x: 1000, y: 555 };
  const billRow = (n: number) => ({ org: 'Taxi Delamain', kind: n % 2 ? 'fine' as const : 'invoice' as const, amount: 100 * n, reason: 'Course', at: '08/12 14:05' });
  it('a counter with due bills shows the bills button; an ATM never does', () => {
    expect(buttons(layout(accounts([row(1)], { role: 'counter', bills: 2 }), COUNTER))).toContain('bills');
    expect(buttons(layout(accounts([row(1)], { role: 'counter', bills: 0 }), COUNTER))).not.toContain('bills');
    expect(buttons(layout(accounts([row(1)], { bills: 2 }), ATM))).not.toContain('bills');
    const els = layout(accounts([row(1), row(2), row(3)], { role: 'counter', bills: 1 }), COUNTER);
    inside(els, COUNTER);
  });
  it('bills list, account choice and confirmation fit and carry their buttons', () => {
    const list = layout({ screen: 'bills', role: 'counter', rows: [1, 2, 3].map(billRow), first: 0, more: true }, COUNTER);
    inside(list, COUNTER);
    expect(buttons(list)).toEqual(expect.arrayContaining(['bill:0:pay', 'bill:2:pay', 'back', 'down']));
    const pay = layout({ screen: 'billPay', role: 'counter', bill: billRow(1), rows: [row(1), row(2)] }, COUNTER);
    inside(pay, COUNTER);
    expect(buttons(pay)).toEqual(expect.arrayContaining(['billfrom:0', 'billfrom:1', 'back']));
    const confirm = layout({ screen: 'confirm', role: 'counter', op: 'bill', amount: 90, from: 'MB-1111-1111', to: 'Taxi Delamain', fee: 0 }, COUNTER);
    expect(buttons(confirm)).toEqual(expect.arrayContaining(['confirm', 'cancel']));
  });
});
