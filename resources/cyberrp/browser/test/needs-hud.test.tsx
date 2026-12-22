import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect, afterEach } from 'vitest';
import { ui } from '../src/store/ui';
import { NeedsHud } from '../src/components/needs-hud';
const show = { hunger: true, thirst: true, cyberpsychosis: true };
const view = { health: 80, stamina: 40, hunger: 0, thirst: 22, cyberpsychosis: 30, show };
const draw = () => renderToStaticMarkup(<NeedsHud />);
const meters = (html: string) =>
  [...html.matchAll(/aria-label="([^"]+)"[^>]*aria-valuenow="(\d+)"/g)].map((m) => [m[1], Number(m[2])]);
afterEach(() => {
  ui.death = null;
  ui.needs = null;
  ui.locale = 'fr';
});
it('is absent at entry and when unconscious', () => {
  expect(draw()).toBe('');
  ui.needs = view;
  ui.death = { key: 'E', endsAt: 500, abandonHoldMs: 3000, holdStartedAt: null };
  expect(draw()).toBe('');
});
it('always draws health and stamina, and only the need icons it is told to show', () => {
  ui.needs = { ...view, show: { hunger: false, thirst: true, cyberpsychosis: false } };
  const html = draw();
  expect(meters(html)).toEqual([['Vie', 80], ['Endurance', 40], ['Soif', 22]]);
  expect(html).not.toContain('aria-label="Faim"');
  expect(html).not.toContain('aria-label="Cyberpsychose"');
});
it.each(['fr', 'en'] as const)('fills each icon from the bottom up to its value, in %s', (locale) => {
  ui.locale = locale;
  ui.needs = view;
  const html = draw();
  const labels = locale === 'fr' ? ['Faim', 'Soif', 'Cyberpsychose'] : ['Hunger', 'Thirst', 'Cyberpsychosis'];
  expect(meters(html).map(([label]) => label).slice(2)).toEqual(labels);
  expect(html).toContain('clip-path:inset(100% 0 0 0)');
  expect(html).toContain('clip-path:inset(78% 0 0 0)');
  expect(html).toContain('clip-path:inset(70% 0 0 0)');
});
it('marks an empty hunger or thirst, and a low health', () => {
  ui.needs = { ...view, health: 20 };
  const html = draw();
  expect(html.match(/data-empty="true"/g)).toHaveLength(1);
  expect(html).toContain('needs-pulse');
  ui.needs = { ...view, hunger: 50, health: 90, cyberpsychosis: 10 };
  expect(draw()).not.toContain('needs-pulse');
});
it('pulses and glows an empty icon in red, apart from its fade-in', () => {
  ui.needs = { ...view, health: 90, cyberpsychosis: 10 };
  const html = draw();
  // one element cannot hold both animations: the later CSS rule would cancel the pulse
  expect(html).not.toMatch(/class="[^"]*needs-fade[^"]*needs-pulse|class="[^"]*needs-pulse[^"]*needs-fade/);
  expect(html.match(/needs-pulse/g)).toHaveLength(1);
  expect(html).toContain('drop-shadow(0 0 4px #ff4d5e)');
  expect(html).toContain('fill="#ff4d5e"');
});
it('keeps the same row height with or without icons, so the bars do not move', () => {
  ui.needs = { ...view, show: { hunger: false, thirst: false, cyberpsychosis: false } };
  expect(draw()).toContain('height:30px');
});
