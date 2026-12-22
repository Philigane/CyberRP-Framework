import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { VoiceRangeHud } from '../src/components/voice-range-hud';
import { ui } from '../src/store/ui';

vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));

beforeEach(() => {
  ui.voiceRange = 'normal';
});

it('draws a one-corner panel frame', () => {
  const html = renderToStaticMarkup(<VoiceRangeHud />);
  expect(html).toMatch(/class="[^"]*\bcut-sm\b[^"]*\bborder\b/);
  expect(html).toContain('bg-panel');
  expect(html).toContain('aria-label="voice.label : voice.normal"');
});

it('lights n of four steps for step n, others in the line colour', () => {
  for (const [range, n] of [['whisper', 1], ['normal', 2], ['shout', 3], ['yell', 4]] as const) {
    ui.voiceRange = range;
    const html = renderToStaticMarkup(<VoiceRangeHud />);
    const steps = [...html.matchAll(/<span class="w-1\.5"[^>]*style="[^"]*background:([^;"]+)/g)].map((m) => m[1]);
    expect(steps).toHaveLength(4);
    expect(steps.filter((c) => c !== 'var(--color-line)')).toHaveLength(n);
  }
});

it('uses the theme colours and an uppercase label', () => {
  ui.voiceRange = 'yell';
  const html = renderToStaticMarkup(<VoiceRangeHud />);
  expect(html).toContain('var(--color-red)');
  expect(html).toContain('uppercase');
});
