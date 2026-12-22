// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { KeybindsScreen } from '../src/components/keybinds-screen';
import { keybinds } from '../src/store/keybinds';
import { ui } from '../src/store/ui';

const api = vi.hoisted(() => ({
  bind: vi.fn(),
  capture: vi.fn(),
  captureCode: vi.fn(),
  reset: vi.fn(),
  addEmote: vi.fn(),
  removeEmote: vi.fn(),
  close: vi.fn(),
}));
vi.mock('../src/rpc/client', () => ({
  client: {
    keys: Object.fromEntries(
      Object.entries(api).map(([k, fn]) => [k, { call: fn }]),
    ),
  },
}));
afterEach(cleanup);
function setup() {
  ui.locale = 'fr';
  keybinds.view = {
    actions: [
      {
        id: 'a',
        label: 'Action A',
        category: 'general',
        owner: 'core',
        defaultKey: 'IK_J',
        key: 'IK_F',
      },
      {
        id: 'b',
        label: 'Action B',
        category: 'general',
        owner: 'core',
        defaultKey: 'IK_U',
        key: 'IK_U',
      },
    ],
    emotes: [],
    maxQuickEmotes: 10,
  };
  keybinds.captured = null;
  api.capture.mockResolvedValue(true);
  api.bind.mockResolvedValue({ ok: true });
  api.reset.mockResolvedValue(true);
  render(<KeybindsScreen />);
}
it('captures from the client, shows conflicts and confirms replacement', async () => {
  setup();
  api.bind.mockResolvedValueOnce({ ok: false, reason: 'conflict', with: 'b' });
  fireEvent.click(screen.getAllByText('Changer')[0]);
  await waitFor(() => expect(api.capture).toHaveBeenCalledWith({ on: true }));
  keybinds.captured = { key: 'IK_U', status: 'key', serial: 1 };
  await screen.findByText(/Déjà utilisée par Action B/);
  fireEvent.click(screen.getByText('Remplacer'));
  await waitFor(() =>
    expect(api.bind).toHaveBeenLastCalledWith({
      id: 'a',
      key: 'IK_U',
      replace: true,
    }),
  );
});
it('resets through the registry and renders the configured default', async () => {
  setup();
  fireEvent.click(screen.getAllByText('Par défaut')[0]);
  await waitFor(() => expect(api.reset).toHaveBeenCalledWith({ id: 'a' }));
  expect(screen.getAllByTitle('J').length).toBeGreaterThan(0);
});
it('reports a reserved game key', async () => {
  setup();
  fireEvent.click(screen.getAllByText('Changer')[0]);
  keybinds.captured = { key: 'IK_W', status: 'forbidden', serial: 2 };
  expect(await screen.findByText('Cette touche est réservée')).toBeTruthy();
});

it('shows the capture prompt on the row being changed and sends the page key code', async () => {
  setup();
  api.captureCode.mockResolvedValue(true);
  fireEvent.click(screen.getAllByRole('button', { name: 'Changer' })[1]);
  await waitFor(() => expect(api.capture).toHaveBeenCalledWith({ on: true }));
  const rows = screen.getAllByText(/Action [AB]/).map((el) => el.parentElement);
  expect(rows[1]?.textContent).toContain('Appuyez sur une touche');
  expect(rows[0]?.textContent).not.toContain('Appuyez sur une touche');
  fireEvent.keyDown(window, { key: 'j', keyCode: 74 });
  expect(api.captureCode).toHaveBeenCalledWith({ code: 74 });
});

it('picks an emote from a searchable list, not a native select', () => {
  setup();
  expect(document.querySelector('select')).toBeNull();
  const options = screen.getAllByRole('option');
  expect(options.length).toBeGreaterThan(1);
  fireEvent.click(options[1]);
  expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe(
    'true',
  );
  fireEvent.change(screen.getByLabelText('Rechercher une emote'), {
    target: { value: 'zzzz-none' },
  });
  expect(screen.queryAllByRole('option')).toHaveLength(0);
});

it('offers the loop as a compact Oui/Non switch, not a checkbox', () => {
  setup();
  expect(document.querySelector('input[type="checkbox"]')).toBeNull();
  const loop = screen.getByRole('switch', { name: 'En boucle' });
  expect(loop.classList.contains('rp-toggle-sm')).toBe(true);
});

it('toggles the loop once from its text or from the switch', () => {
  setup();
  const loop = () => screen.getByRole('switch', { name: 'En boucle' });
  const before = loop().getAttribute('aria-checked');
  fireEvent.click(loop());
  expect(loop().getAttribute('aria-checked')).not.toBe(before);
  fireEvent.click(loop());
  expect(loop().getAttribute('aria-checked')).toBe(before);
  expect(loop().closest('label')?.querySelector('[aria-hidden="true"]')?.textContent).toBe('En boucle');
});

it('frames the screen in a cut Panel with a title frame and category titles', () => {
  setup();
  const dialog = screen.getByRole('dialog');
  expect(dialog.querySelector('.cut')).not.toBeNull();
  expect(dialog.querySelector('.rp-title-frame')?.textContent).toContain('Raccourcis');
  expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(0);
});

it('renders each key as an rp-kbd badge', () => {
  setup();
  const badges = document.querySelectorAll('kbd.rp-kbd');
  expect(badges.length).toBe(2);
  expect(badges[0]?.textContent).toBe('F');
});

it('shows a key conflict and a reserved key on an error StatusLine', async () => {
  setup();
  api.bind.mockResolvedValueOnce({ ok: false, reason: 'conflict', with: 'b' });
  fireEvent.click(screen.getAllByText('Changer')[0]);
  await waitFor(() => expect(api.capture).toHaveBeenCalled());
  keybinds.captured = { key: 'IK_U', status: 'key', serial: 11 };
  const conflict = await screen.findByText(/Déjà utilisée par Action B/);
  expect(conflict.closest('[role="alert"]')?.className).toContain('border-red');
  fireEvent.click(screen.getByText('Annuler'));
  fireEvent.click(screen.getAllByText('Changer')[0]);
  await waitFor(() => expect(api.capture).toHaveBeenCalledTimes(2));
  keybinds.captured = { key: 'IK_W', status: 'forbidden', serial: 12 };
  const reserved = await screen.findByText('Cette touche est réservée');
  expect(reserved.closest('[role="alert"]')?.className).toContain('border-red');
  expect(document.querySelectorAll('kbd.rp-kbd').length).toBe(2);
});

it('uses styled buttons, not the raw bordered ones', () => {
  setup();
  const change = screen.getAllByRole('button', { name: 'Changer' })[0];
  expect(change.className).toContain('cut-sm');
});
