import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { EmoteMenu } from '../src/components/emote-menu';

vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
vi.mock('../src/rpc/client', () => ({ client: {} }));

it('keeps the category tabs on one line with the native tab style', () => {
  const html = renderToStaticMarkup(<EmoteMenu current="cyberrp:eat" looping={false} consumables />);
  const row = /<nav[^>]*role="tablist"[^>]*>/.exec(html)![0];
  expect(row).toContain('class="admin-tablist"');
  expect(row).not.toContain('admin-tablist-compact');
  expect(row).not.toContain('flex-nowrap');
  expect(html).toContain('class="admin-tab"');
});

it('hides eating and drinking when consumable animations are disabled', () => {
  const render = (consumables: boolean) => renderToStaticMarkup(
    <EmoteMenu current="cyberrp:eat" looping={false} consumables={consumables} />,
  );
  const enabled = render(true);
  const disabled = render(false);
  for (const id of ['cyberrp:eat', 'cyberrp:drink']) {
    expect(enabled).toContain('emotes.' + id);
    expect(disabled).not.toContain('emotes.' + id);
  }
});

it('drives the native underline through aria-selected on the shared admin-tab class', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8');
  expect(css).toMatch(/\.admin-tab\[aria-selected="true"\]/);
  expect(css).toMatch(/\.admin-tablist\s*\{[^}]*border-bottom/);
  expect(css).not.toContain('admin-tablist-compact');
  const html = renderToStaticMarkup(<EmoteMenu current="cyberrp:eat" looping={false} consumables />);
  expect(html).toMatch(/class="admin-tab"[^>]*aria-selected="(true|false)"|aria-selected="(true|false)"[^>]*class="admin-tab"/);
});

it('offers the loop as a compact Oui/Non switch, not a checkbox', () => {
  const html = renderToStaticMarkup(<EmoteMenu current="cyberrp:eat" looping={false} consumables />);
  expect(html).not.toContain('type="checkbox"');
  expect(html).toMatch(/role="switch" aria-checked="false" aria-label="emotes.loop"[^>]*class="rp-toggle rp-toggle-sm"/);
});

it('wraps the loop text and switch in one label, text hidden from screen readers', () => {
  const html = renderToStaticMarkup(<EmoteMenu current="cyberrp:eat" looping={false} consumables />);
  expect(html).toMatch(/<label[^>]*><span aria-hidden="true">emotes.loop<\/span><button/);
});
