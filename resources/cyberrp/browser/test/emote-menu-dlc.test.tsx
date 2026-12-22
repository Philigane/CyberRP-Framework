// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { EmoteMenu } from '../src/components/emote-menu';

vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
vi.mock('../src/rpc/client', () => ({ client: {} }));

it('offers Masquer le DLC as a small switch and hides the ep1 emotes when toggled', async () => {
  const { render, screen, fireEvent, cleanup } = await import('@testing-library/react');
  const { getWorkspot, emotes } = await import('../../shared/emotes');
  const html = renderToStaticMarkup(<EmoteMenu current="cyberrp:eat" looping={false} consumables />);
  expect(html).toMatch(/role="switch" aria-checked="false" aria-label="emotes.hideDlc"[^>]*class="rp-toggle rp-toggle-sm"/);
  expect(html).toMatch(/<label[^>]*><span aria-hidden="true">emotes.hideDlc<\/span><button/);
  const dlc = Object.keys(emotes).filter((id) => getWorkspot(id)?.workspot.startsWith('ep1\\'));
  expect(dlc.length).toBeGreaterThan(0);
  render(<EmoteMenu current="cyberrp:eat" looping={false} consumables />);
  const count = () => document.querySelectorAll('small.text-neon').length;
  const before = count();
  fireEvent.click(screen.getByRole('switch', { name: 'emotes.hideDlc' }));
  expect(count()).toBeLessThan(before);
  expect(count()).toBe(0);
  cleanup();
});
