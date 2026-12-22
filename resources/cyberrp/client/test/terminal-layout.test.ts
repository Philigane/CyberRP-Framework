import { describe, expect, it } from 'vitest';
import { drawTerminal } from '../src/money/terminal-layout';

describe('terminal tabs', () => {
  it('keeps every tab inside the screen, even with seven long labels', () => {
    const tabs: { x: number; w: number }[] = [];
    const noop = () => {};
    const canvas = { text: noop, frame: noop, fill: noop, bar: noop,
      button: (_l: string, id: string, x: number, _y: number, w: number) => { if (id.startsWith('ttab:')) tabs.push({ x, w }); } };
    const labels = ['Membres', 'Grades', 'Compte', 'Émises', 'Véhicules', 'À payer', 'Annonces longues'];
    drawTerminal(canvas as never, { kind: 'list', title: 'Trauma Team', heading: '', empty: '', first: 0, more: false, rows: [],
      tabs: labels.map((label, i) => ({ id: `t${i}`, label, active: i === 0 })) } as never, { quit: 'Quitter', up: 'Haut', down: 'Bas' } as never, noop);
    expect(tabs).toHaveLength(7);
    const last = tabs[tabs.length - 1]!;
    expect(last.x + last.w).toBeLessThanOrEqual(962);
  });
});
