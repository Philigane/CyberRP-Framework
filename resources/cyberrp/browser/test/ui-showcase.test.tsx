// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { UiShowcase } from '../src/components/showcase';
import { ui } from '../src/store/ui';

afterEach(() => {
  cleanup();
  ui.locale = 'fr';
});
it.each(['fr', 'en'])('shows twelve localized sections, with a single theme, in %s', (locale) => {
  ui.locale = locale;
  const close = vi.fn();
  const page = render(<UiShowcase onClose={close} />);
  const root = page.container.querySelector('.sc')!;
  expect(root.querySelectorAll('section')).toHaveLength(12);
  expect(root.textContent).not.toContain('showcase.');
  expect(root.hasAttribute('data-theme')).toBe(false);
  expect(page.queryByRole('switch', { name: locale === 'fr' ? 'Thème' : 'Theme' })).toBeNull();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
});

it('shows the shared components', () => {
  const page = render(<UiShowcase onClose={() => {}} />);
  const root = page.container;
  expect(root.querySelectorAll('.rp-toggle')).toHaveLength(3);
  expect(root.querySelectorAll('.rp-selector')).toHaveLength(2);
  expect(root.querySelector('.rp-title-frame')).not.toBeNull();
  expect(page.getAllByRole('status').length).toBeGreaterThan(0);
  const two = within(root.querySelector('#sc-feedback')!).getByRole('button', { name: 'Supprimer' });
  fireEvent.click(two);
  fireEvent.click(within(root.querySelector('#sc-feedback')!).getByRole('button', { name: 'Confirmer' }));
  // the static success sample plus the one raised by the confirmed button
  expect(within(root.querySelector('#sc-feedback')!).getAllByText('Modifications enregistrées.')).toHaveLength(2);
});

it('searches, picks and removes local characters, then closes with the reassigned shortcut', async () => {
  const close = vi.fn();
  const page = render(<UiShowcase shortcut={118} onClose={close} />);
  const input = page.getByLabelText('Rechercher un personnage');
  fireEvent.change(input, { target: { value: 'park' } });
  fireEvent.click(await page.findByRole('option', { name: /Leon Park/ }).then((o) => o.querySelector('button')!));
  fireEvent.click(page.getByRole('button', { name: 'Retirer Leon Park' }));
  expect(page.queryByRole('button', { name: 'Retirer Leon Park' })).toBeNull();
  expect(page.getByRole('button', { name: 'Retirer Iris Vega' })).toBeTruthy();
  fireEvent.keyDown(window, { key: 'F12', keyCode: 123 });
  expect(close).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: 'F7', keyCode: 118 });
  expect(close).toHaveBeenCalledOnce();
});
