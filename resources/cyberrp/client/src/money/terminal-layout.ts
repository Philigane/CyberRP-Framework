import type { Button } from '../../../shared/money';
import { TERMINAL_ROWS, type TerminalView } from '../../../shared/terminal';
import type { Canvas, Strings } from './layout';

/**
 * An organisation or agency terminal, on the same 1000 x 555 base as the bank
 * screens: title top-left, tabs, up to TERMINAL_ROWS framed rows with short
 * word buttons (never arrows: the raj font has none).
 */
export function drawTerminal(c: Canvas, v: TerminalView, t: Strings, keypad: (c: Canvas) => void): void {
  const { text, button, frame, fill } = c;
  const header = (right = '') => {
    fill(0, 0, 1000, 555, 0.06);
    frame(0, 0, 1000, 555);
    text(v.title, 30, 16, 620, 44, 32, { align: 'left' });
    if (right) text(right, 560, 20, 410, 38, 25, { align: 'right', tone: 'dim' });
    fill(30, 66, 940, 4, 1);
  };
  switch (v.kind) {
    case 'idle':
      button('', 'start', 0, 0, 1000, 555, 1, { frame: 'none', opacity: 0.06 });
      frame(0, 0, 1000, 555);
      text(v.agency ? t.agency : v.title, 0, 150, 1000, 100, 70);
      button(t.start || v.start, 'start', 190, 335, 620, 72, 33);
      return;
    case 'scan':
      header();
      frame(427, 110, 146, 180);
      text(t.scanning, 0, 310, 1000, 48, 37);
      text(t.still, 0, 362, 1000, 34, 25, { tone: 'dim' });
      text(v.name, 0, 410, 1000, 44, 31);
      c.bar(0, 80, 1000, 6);
      return;
    case 'duty':
      header();
      text(v.heading, 0, 160, 1000, 45, 35, { tone: 'error' });
      text(v.detail, 0, 215, 1000, 40, 31, { tone: 'dim' });
      button(v.cancel, 'cancel', 235, 340, 210, 62, 26, { tone: 'dim' });
      button(v.take, 'duty:on', 465, 340, 300, 62, 26);
      return;
    case 'list': {
      header(v.tabs.length > 1 ? '' : v.heading);
      let x = 38;
      if (v.tabs.length > 1) {
        // Tabs share the 924 px row: past six or so they shrink, text included, instead of running off the screen.
        const widths = v.tabs.map(tab => Math.max(120, tab.label.length * 17 + 40));
        const room = 924 - 8 * (v.tabs.length - 1), total = widths.reduce((a, b) => a + b, 0);
        const scale = Math.min(1, room / total);
        v.tabs.forEach((tab, i) => {
          const w = Math.floor(widths[i]! * scale);
          button(tab.label, `ttab:${tab.id}` as Button, x, 78, w, 44, Math.max(17, Math.floor(27 * scale)), { active: tab.active, tone: tab.active ? 'normal' : 'dim' });
          x += w + 8;
        });
      }
      const top = v.tabs.length > 1 ? 130 : 86;
      if (!v.rows.length) text(v.empty, 0, 220, 1000, 45, 31, { tone: 'dim' });
      v.rows.slice(0, TERMINAL_ROWS).forEach((r, i) => {
        const y = top + i * 80, h = 72;
        frame(38, y, 924, h);
        const buttonsW = r.actions.length * 158;
        text(r.text, 55, y + 4, 880 - buttonsW, 36, 28, { align: 'left' });
        text(r.sub, 55, y + 38, 880 - buttonsW, 30, 22, { align: 'left', tone: 'dim' });
        r.actions.slice(0, 4).forEach((a, k) => {
          const bx = 962 - (r.actions.length - k) * 158;
          button(a.label, `trow:${i}:${a.id}` as Button, bx + 4, y + 11, 146, 50, 24, a.id === 'fire' ? { tone: 'error' } : {});
        });
      });
      button(t.quit, 'quit', 38, 465, 190, 62, 31, { tone: 'dim' });
      if (v.first > 0) button(t.up, 'up', 240, 465, 170, 62, 26);
      if (v.more) button(t.down, 'down', 420, 465, 170, 62, 26);
      if (v.dutyOff) button(v.dutyOff, 'duty:off', 740, 465, 222, 62, 26, { tone: 'error' });
      return;
    }
    case 'amount':
      header(v.heading);
      text(t.amount, 46, 110, 440, 32, 25, { align: 'left', tone: 'dim' });
      text(`${v.digits || '0'} €$`, 46, 145, 440, 90, 75, { align: 'left' });
      keypad(c);
      button(t.back, 'back', 38, 465, 190, 62, 31, { tone: 'dim' });
      button(t.validate, 'validate', 246, 465, 210, 62, 31);
      return;
    case 'confirm':
      header();
      text(v.heading, 0, 160, 1000, 45, 35);
      text(v.detail, 0, 215, 1000, 40, 31, { tone: 'dim' });
      button(t.cancel, 'cancel', 280, 340, 210, 62, 31, { tone: 'dim' });
      button(t.confirm, 'confirm', 510, 340, 210, 62, 31, { tone: 'error' });
      return;
    case 'result':
      header();
      text(v.text, 0, 175, 1000, 85, 60, { tone: v.ok ? 'ok' : 'error' });
      text(v.detail, 0, 270, 1000, 45, 37);
      return;
  }
}
