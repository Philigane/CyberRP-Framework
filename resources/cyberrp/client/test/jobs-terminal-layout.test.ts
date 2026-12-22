import { describe, expect, it } from 'vitest';
import { layout, type Element } from '../src/money/layout';
import type { MachineView } from '../../shared/money';
import type { TerminalView } from '../../shared/terminal';

const PC = { x: 3840, y: 2160 };
const BUTTON = /^(?:start|quit|back|duty:on|duty:off|up|down|validate|confirm|cancel|key:(?:[0-9]|clear|back)|ttab:[a-z]{1,16}|trow:[0-3]:[a-z]{1,16})$/;
const FORBIDDEN = /[→←↑↓▲▼◀▶✓✕≡⌫⟵]/;
const of = (terminal: TerminalView): MachineView => ({ screen: 'terminal', role: 'org', terminal });
const row = (n: number) => ({ text: `Perso ${n}`, sub: 'Agent · En service', actions: [{ id: 'up', label: 'Monter' }, { id: 'down', label: 'Descendre' }, { id: 'fire', label: 'Renvoyer' }] });
const views: TerminalView[] = [
  { kind: 'idle', title: 'NCPD', start: "Touchez l'écran pour commencer" },
  { kind: 'scan', title: 'NCPD', name: 'Jackie Welles', endsAt: 0 },
  { kind: 'list', title: 'NCPD', heading: 'Membres', tabs: [{ id: 'members', label: 'Membres', active: true }, { id: 'grades', label: 'Grades', active: false },
    { id: 'account', label: 'Compte', active: false }, { id: 'bills', label: 'Pièces', active: false }], rows: [1, 2, 3, 4, 5].map(row), first: 4, more: true, empty: 'Rien', dutyOff: 'Fin de service' },
  { kind: 'list', title: "Agence pour l'emploi", heading: 'Emplois libres', tabs: [{ id: 'agency', label: 'Emplois libres', active: true }], rows: [], first: 0, more: false, empty: 'Rien à afficher' },
  { kind: 'amount', title: 'NCPD', heading: 'Salaire du grade Agent', digits: '650' },
  { kind: 'confirm', title: 'NCPD', heading: 'Renvoyer ce membre ?', detail: 'Perso 2' },
  { kind: 'duty', title: 'NCPD', heading: 'Hors service', detail: 'Prenez votre service pour utiliser ce terminal', take: 'Prendre mon service', cancel: 'Annuler' },
  { kind: 'result', title: 'NCPD', ok: false, text: 'Hors service', detail: '' },
];
const inside = (els: Element[]) => {
  for (const e of els) {
    expect(e.x, e.text).toBeGreaterThanOrEqual(0);
    expect(e.y, e.text).toBeGreaterThanOrEqual(0);
    expect(e.x + e.w, e.text).toBeLessThanOrEqual(PC.x + 0.01);
    expect(e.y + e.h, e.text).toBeLessThanOrEqual(PC.y + 0.01);
  }
};

describe('terminal screen layout on a world computer', () => {
  for (const v of views) {
    it(`${v.kind}: inside the screen, valid buttons, no arrow glyph`, () => {
      const els = layout(of(v), PC);
      expect(els.length).toBeGreaterThan(0);
      inside(els);
      for (const e of els) {
        if (e.kind === 'button') expect(e.button, e.text).toMatch(BUTTON);
        expect(e.text).not.toMatch(FORBIDDEN);
      }
    });
  }
  it('shows at most 4 rows, the paging and one button per row action', () => {
    const els = layout(of(views[2]!), PC);
    const rowButtons = els.filter(e => e.button?.startsWith('trow:')).map(e => e.button);
    expect(new Set(rowButtons.map(b => b!.split(':')[1]))).toEqual(new Set(['0', '1', '2', '3']));
    expect(rowButtons).toContain('trow:0:fire');
    expect(els.some(e => e.button === 'down')).toBe(true);
    expect(els.filter(e => e.button?.startsWith('ttab:'))).toHaveLength(4);
  });
  it('the duty screen offers take and cancel; end of duty stays apart from navigation', () => {
    const dutyView = views.find(v => v.kind === 'duty');
    const listView = views.find(v => v.kind === 'list' && v.dutyOff);
    if (!dutyView || !listView) throw new Error('Missing duty views');
    const duty = layout(of(dutyView), PC);
    expect(duty.find(e => e.kind === 'text' && e.text === 'HORS SERVICE')?.tone).toBe('error');
    expect(duty.filter(e => e.kind === 'button').map(e => e.button).sort()).toEqual(['cancel', 'duty:on']);
    const list = layout(of(listView), PC);
    const off = list.find(e => e.button === 'duty:off');
    if (!off) throw new Error('Missing end of duty button');
    for (const b of list.filter(e => ['quit', 'up', 'down'].includes(e.button ?? ''))) {
      expect(off.x >= b.x + b.w || off.x + off.w <= b.x).toBe(true);
    }
  });
  it('the amount screen has the keypad and validate', () => {
    const b = layout(of(views[4]!), PC).map(e => e.button);
    expect(b).toEqual(expect.arrayContaining(['key:1', 'key:0', 'key:clear', 'validate', 'back']));
  });
});
