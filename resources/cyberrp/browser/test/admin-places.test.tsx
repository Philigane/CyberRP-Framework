// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const places = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: {} }));
vi.mock('../src/rpc/server', () => ({ server: { adminTools: { places: { call: places } } } }));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));

const { AdminLocations } = await import('../src/components/admin-tools');
const { ui } = await import('../src/store/ui');

const afterlife = { id: 3, name: 'Afterlife', position: { x: 1, y: 2, z: 3 }, author: 'Judy Alvarez' };
const docks = { id: 4, name: 'Docks Pacifica', position: { x: 4, y: 5, z: 6 }, author: 'Panam Palmer' };
const cards = () => document.querySelectorAll('.admin-card');
const mine = () => screen.getByRole('region', { name: 'admin.places.mine' });
const nameBox = () => screen.getByRole('textbox', { name: 'admin.places.name' }) as HTMLInputElement;
const saveButton = () => screen.getByRole('button', { name: 'admin.places.save' }) as HTMLButtonElement;

beforeAll(() => { ui.locale = 'en'; });
beforeEach(() => { places.mockResolvedValue({ ok: true, places: [afterlife, docks] }); });
afterEach(() => { cleanup(); places.mockReset(); });

async function open() {
  const run = vi.fn(async () => true);
  const setStatus = vi.fn();
  render(<AdminLocations run={run} busy={false} setStatus={setStatus} />);
  await waitFor(() => expect(within(mine()).getByText('Afterlife')).toBeTruthy());
  return { run, setStatus };
}

describe('admin places', () => {
  it('lists the saved places and keeps the 13 quick destinations', async () => {
    await open();
    expect(places).toHaveBeenCalledWith({ action: 'list' });
    expect(within(mine()).getByText('Docks Pacifica')).toBeTruthy();
    expect(within(mine()).getByText('Judy Alvarez')).toBeTruthy();
    expect(within(mine()).getAllByRole('button', { name: 'admin.places.go' })).toHaveLength(2);
    expect(within(mine()).getAllByRole('button', { name: 'admin.places.remove' })).toHaveLength(2);
    expect(cards()).toHaveLength(13);
  });

  it('filters places and quick destinations by name', async () => {
    await open();
    fireEvent.change(screen.getByRole('textbox', { name: 'admin.search' }), { target: { value: 'docks' } });
    expect(within(mine()).queryByText('Afterlife')).toBeNull();
    expect(within(mine()).getByText('Docks Pacifica')).toBeTruthy();
    expect(cards().length).toBeLessThan(13);
  });

  it('teleports to a saved place', async () => {
    const { run } = await open();
    fireEvent.click(within(mine()).getAllByRole('button', { name: 'admin.places.go' })[0]!);
    expect(run).toHaveBeenCalledWith({ action: 'teleportLocation', location: 'place:3' }, true);
  });

  it('reloads the list when the place is gone', async () => {
    const { run } = await open();
    run.mockResolvedValueOnce(false);
    places.mockResolvedValueOnce({ ok: true, places: [docks] });
    await act(async () => { fireEvent.click(within(mine()).getAllByRole('button', { name: 'admin.places.go' })[0]!); });
    expect(places).toHaveBeenLastCalledWith({ action: 'list' });
    expect(within(mine()).queryByText('Afterlife')).toBeNull();
  });

  it('says the place no longer exists when another admin removed it', async () => {
    const { run, setStatus } = await open();
    run.mockImplementationOnce(async () => { setStatus({ kind: 'error', text: 'admin.refusal.notFound' }); return false; });
    places.mockResolvedValueOnce({ ok: true, places: [docks] });
    await act(async () => { fireEvent.click(within(mine()).getAllByRole('button', { name: 'admin.places.go' })[0]!); });
    expect(setStatus).toHaveBeenLastCalledWith({ kind: 'error', text: 'admin.places.gone' });
  });

  it('keeps the refusal of a place that still exists', async () => {
    const { run, setStatus } = await open();
    run.mockImplementationOnce(async () => { setStatus({ kind: 'error', text: 'admin.refusal.gameFailed' }); return false; });
    await act(async () => { fireEvent.click(within(mine()).getAllByRole('button', { name: 'admin.places.go' })[0]!); });
    expect(places).toHaveBeenLastCalledWith({ action: 'list' });
    expect(setStatus).toHaveBeenLastCalledWith({ kind: 'error', text: 'admin.refusal.gameFailed' });
  });

  it('removes a place after a confirmation', async () => {
    await open();
    places.mockResolvedValueOnce({ ok: true, places: [docks] });
    const remove = within(mine()).getAllByRole('button', { name: 'admin.places.remove' })[0]!;
    fireEvent.click(remove);
    expect(places).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.click(within(mine()).getByRole('button', { name: 'common.confirm' })); });
    expect(places).toHaveBeenLastCalledWith({ action: 'remove', id: 3 });
    expect(within(mine()).queryByText('Afterlife')).toBeNull();
  });

  it('saves the current position under a name, and needs a name', async () => {
    const { setStatus } = await open();
    expect(saveButton().disabled).toBe(true);
    fireEvent.change(nameBox(), { target: { value: '   ' } });
    expect(saveButton().disabled).toBe(true);
    places.mockResolvedValueOnce({ ok: true, places: [afterlife, docks, { ...afterlife, id: 5, name: 'Lizzie' }] });
    fireEvent.change(nameBox(), { target: { value: ' Lizzie ' } });
    await act(async () => { fireEvent.click(saveButton()); });
    expect(places).toHaveBeenLastCalledWith({ action: 'save', name: 'Lizzie' });
    expect(within(mine()).getByText('Lizzie')).toBeTruthy();
    expect(nameBox().value).toBe('');
    expect(setStatus).toHaveBeenLastCalledWith({ kind: 'success', text: 'admin.places.saved' });
  });

  it('shows a refusal', async () => {
    const { setStatus } = await open();
    places.mockResolvedValueOnce({ ok: false, reason: 'gameFailed' });
    fireEvent.change(nameBox(), { target: { value: 'Lizzie' } });
    await act(async () => { fireEvent.click(saveButton()); });
    expect(setStatus).toHaveBeenLastCalledWith({ kind: 'error', text: 'admin.refusal.gameFailed' });
  });
});
