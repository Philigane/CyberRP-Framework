// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

const target = { hash: '18446744073709551615', position: { x: 1, y: 0, z: 0 } };
const doors = vi.fn();
const people = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: { adminTools: { aimedDoor: { call: async () => target } } } }));
vi.mock('../src/rpc/server', () => ({
  server: { adminTools: { doors: { call: doors }, people: { call: people } } },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
const { AdminDoors } = await import('../src/components/admin-doors');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('shows target, assignment form and nearby doors', () => {
  const html = renderToStaticMarkup(
    <AdminDoors
      initial={{
        target,
        rows: [
          {
            ...target,
            ownerName: 'NCPD',
            owner: { kind: 'organization', id: 1 },
            state: 'closed',
            label: 'Clouds',
            minRank: 2,
            distance: 1,
          },
        ],
      }}
    />,
  );
  for (const text of [
    target.hash,
    'admin.doors.assign',
    'admin.doors.owner',
    'NCPD',
    'Clouds',
    'admin.doors.remove',
  ])
    expect(html).toContain(text);
});

it('assigns the door to the organization chosen by name', async () => {
  vi.useFakeTimers();
  doors.mockImplementation(async (action: { action: string }) =>
    action.action === 'doors.aimed' ? { ok: true, target, self: 5, assigned: null } : { ok: true, rows: [] },
  );
  people.mockResolvedValue([{ kind: 'organization', id: 4, name: 'NCPD' }]);
  render(<AdminDoors />);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  // The admin's own character is the default owner; the picker replaces it.
  expect(screen.getByText('admin.doors.self')).toBeTruthy();
  fireEvent.change(screen.getAllByRole('textbox')[0]!, { target: { value: 'NCPD' } });
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(people).toHaveBeenCalledWith({ query: 'NCPD', kinds: ['character', 'organization'] });
  fireEvent.click(screen.getByText('NCPD'));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.doors.assign' })); });
  expect(doors).toHaveBeenCalledWith({
    action: 'doors.assign', hash: target.hash, ownerKind: 'organization', ownerId: 4, minRank: 0, label: '',
  });
});

it('refreshes the nearby doors with the radius slider value', async () => {
  vi.useFakeTimers();
  doors.mockImplementation(async (action: { action: string }) =>
    action.action === 'doors.aimed' ? { ok: true, target, self: 5, assigned: null } : { ok: true, rows: [] },
  );
  render(<AdminDoors />);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(document.querySelector('input[type="number"]')).toBeNull();
  const radius = screen.getByRole('slider', { name: 'admin.world.radius' }) as HTMLInputElement;
  expect([radius.min, radius.max, radius.step, radius.value]).toEqual(['1', '200', '1', '60']);
  fireEvent.change(radius, { target: { value: '120' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.doors.near' })); });
  expect(doors).toHaveBeenLastCalledWith({ action: 'doors.near', radius: 120 });
});
