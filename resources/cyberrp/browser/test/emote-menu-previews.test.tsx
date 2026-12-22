// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { EmoteMenu } from '../src/components/emote-menu';
import { emotePreview, emotePreviewStatus, emotes, isEmote } from '../../shared/emotes';

vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
vi.mock('../src/rpc/client', () => ({ client: {} }));

it('shows each emote as a card with its recorded thumbnail and its readable name', () => {
  const html = renderToStaticMarkup(<EmoteMenu current={null} looping={false} consumables />);
  expect(html).toContain('class="emote-grid"');
  expect(html).toMatch(/class="emote-card"/);
  expect(html).toMatch(/<img src="\.\/emote-previews\/[a-z0-9]+\.webp"/);
});

it('plays the video only after the pointer rests on a card', async () => {
  vi.useFakeTimers();
  const { render, fireEvent, cleanup, act } = await import('@testing-library/react');
  render(<EmoteMenu current={null} looping={false} consumables />);
  const card = [...document.querySelectorAll('button.emote-card')].find((b) => b.querySelector('img'))!;
  fireEvent.mouseEnter(card);
  expect(card.querySelector('video')).toBeNull();
  act(() => { vi.advanceTimersByTime(400); });
  expect(card.querySelector('video')?.getAttribute('src')).toMatch(/\.webm$/);
  fireEvent.mouseLeave(card);
  expect(card.querySelector('video')).toBeNull();
  cleanup();
  vi.useRealTimers();
});

it('leaves the emotes that crashed the game out of the menu', () => {
  const crashed = Object.keys(emotes).filter((id) => emotePreviewStatus(id) === 'crash');
  expect(crashed).toEqual([]);
  expect(isEmote('workspot-fde62671')).toBe(false);
  expect(isEmote('workspot-801793bf')).toBe(false);
});

it('has a preview file for every emote marked with a video', async () => {
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  for (const id of Object.keys(emotes)) {
    const name = emotePreview(id);
    if (!name) continue;
    for (const ext of ['webm', 'webp']) {
      expect(existsSync(join(__dirname, '../public/emote-previews', `${name}.${ext}`)), name + '.' + ext).toBe(true);
    }
  }
});

it('shows only the emotes with a preview when Aperçu is switched on', async () => {
  const { render, screen, fireEvent, cleanup } = await import('@testing-library/react');
  const html = renderToStaticMarkup(<EmoteMenu current={null} looping={false} consumables />);
  expect(html).toMatch(/role="switch" aria-checked="false" aria-label="emotes.previewOnly"[^>]*class="rp-toggle rp-toggle-sm"/);
  render(<EmoteMenu current={null} looping={false} consumables />);
  fireEvent.click(screen.getByRole('tab', { name: 'emotes.category.sit' }));
  const cards = () => [...document.querySelectorAll('button.emote-card')];
  const all = cards().length;
  expect(cards().some((c) => !c.querySelector('img'))).toBe(true);
  fireEvent.click(screen.getByRole('switch', { name: 'emotes.previewOnly' }));
  expect(cards().length).toBeLessThan(all);
  expect(cards().every((c) => c.querySelector('img'))).toBe(true);
  cleanup();
});
