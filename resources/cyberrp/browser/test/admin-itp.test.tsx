// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { itpDefaults } from '../../shared/itp-settings';

const itpSettings = vi.fn();
const setItpSettings = vi.fn();
const itpThirdPerson = vi.fn();
const setItpThirdPerson = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: {} }));
vi.mock('../src/rpc/server', () => ({
  server: { adminTools: {
    itpSettings: { call: itpSettings }, setItpSettings: { call: setItpSettings },
    itpThirdPerson: { call: itpThirdPerson }, setItpThirdPerson: { call: setItpThirdPerson },
  } },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
const { AdminItpSettings } = await import('../src/components/admin-itp');

afterEach(cleanup);

it('switches ITP options with compact Oui/Non switches and applies them', async () => {
  itpSettings.mockResolvedValue({ ...itpDefaults, headLook: false });
  itpThirdPerson.mockResolvedValue(false);
  setItpThirdPerson.mockResolvedValue(true);
  setItpSettings.mockResolvedValue(true);
  render(<AdminItpSettings />);
  await act(async () => { await Promise.resolve(); });
  expect(document.querySelector('input[type="checkbox"]')).toBeNull();
  const third = screen.getByRole('switch', { name: 'admin.itp.thirdPerson' });
  expect(third.classList.contains('rp-toggle-sm')).toBe(true);
  await act(async () => { fireEvent.click(third); });
  expect(setItpThirdPerson).toHaveBeenCalledWith(true);
  const headLook = screen.getByRole('switch', { name: 'admin.itp.headLook' });
  expect(headLook.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(headLook);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.itp.apply' })); });
  expect(setItpSettings).toHaveBeenCalledWith(expect.objectContaining({ headLook: true }));
});

it('toggles once when the row text or the switch itself is clicked', async () => {
  itpSettings.mockResolvedValue({ ...itpDefaults, headLook: false });
  itpThirdPerson.mockResolvedValue(false);
  render(<AdminItpSettings />);
  await act(async () => { await Promise.resolve(); });
  const headLook = () => screen.getByRole('switch', { name: 'admin.itp.headLook' });
  expect(headLook().closest('label')?.querySelector('[aria-hidden="true"]')?.textContent).toBe('admin.itp.headLook');
  fireEvent.click(screen.getByText('admin.itp.headLook'));
  expect(headLook().getAttribute('aria-checked')).toBe('true');
  fireEvent.click(headLook());
  expect(headLook().getAttribute('aria-checked')).toBe('false');
});
