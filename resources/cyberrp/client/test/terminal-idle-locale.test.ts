import { describe, expect, it } from 'vitest';
import { drawTerminal } from '../src/money/terminal-layout';

function draw(view: Record<string, unknown>) {
  const out: string[] = [];
  const noop = () => {};
  const canvas = { frame: noop, fill: noop, bar: noop, text: (s: string) => out.push(s), button: (s: string) => out.push(s) };
  drawTerminal(canvas as never, { kind: 'idle', title: 'Agence pour l’emploi', start: 'Touchez l’écran pour commencer', ...view } as never,
    { start: 'Touch the screen to start', agency: 'Job agency' } as never, noop);
  return out;
}

describe('idle terminal in the viewer language', () => {
  it('draws the start button and the agency title from the viewer texts', () => {
    expect(draw({ agency: true })).toEqual(expect.arrayContaining(['Job agency', 'Touch the screen to start']));
  });
  it('keeps an organisation or garage name as it is', () => {
    expect(draw({ title: 'Trauma Team' })).toEqual(expect.arrayContaining(['Trauma Team', 'Touch the screen to start']));
  });
});
