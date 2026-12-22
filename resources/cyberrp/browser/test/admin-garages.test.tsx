// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const vehicles = vi.fn();
const computer = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: { jobsUi: { computer: { call: computer } } } }));
vi.mock('../src/rpc/server', () => ({ server: { adminTools: { vehicles: { call: vehicles }, people: { call: vi.fn() } } } }));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
const { AdminGarages } = await import('../src/components/admin-garages');

const docks = { id: 3, name: 'Docks', kind: 'public', owner: null, ownerName: null, capacity: 4, stored: 1, terminals: 2, distance: 120 };
const villa = { id: 4, name: 'Villa', kind: 'private', owner: { kind: 'character', id: 9 }, ownerName: 'River', capacity: 6, stored: 2, terminals: 1, distance: null };
const options = () => within(document.querySelector<HTMLElement>('.admin-choice-options')!);
const listed = () => options().getAllByRole('button', { hidden: true });
const pick = (name: string) => fireEvent.click(options().getByRole('button', { name, hidden: true }));
const tick = () => act(async () => { await Promise.resolve(); });

async function open() {
  vehicles.mockImplementation(async (a: { action: string }) => ({ ok: true, ...(a.action === 'vehicles.garages.list' ? { garages: [docks, villa] } : {}) }));
  render(<AdminGarages />);
  await tick();
}
afterEach(() => { cleanup(); vehicles.mockReset(); computer.mockReset(); });

describe('admin garages page', () => {
  it('lists the garages, shows the sheet of the chosen one and the creation block', async () => {
    await open();
    expect(listed().map(r => r.textContent)).toEqual(['admin.garages.choose', 'Docks', 'Villa']);
    pick('Villa');
    const sheet = screen.getByRole('region', { name: 'Villa' });
    expect(within(sheet).getByText(/River/)).toBeTruthy();
    expect(within(sheet).getByText(/2\/6/)).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'admin.vehicles.edit' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'admin.garages.terminalHere' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'admin.vehicles.remove' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'admin.garages.create' })).toBeTruthy();
  });

  it('filters the list by name and empties the sheet when the search excludes the chosen garage', async () => {
    await open();
    pick('Docks');
    expect(screen.getByRole('region', { name: 'Docks' })).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'admin.garages.search' }), { target: { value: 'vil' } });
    expect(listed().map(r => r.textContent)).toEqual(['admin.garages.choose', 'Villa']);
    expect(screen.queryByRole('region', { name: 'Docks' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'admin.vehicles.remove' })).toBeNull();
  });

  it('places a terminal on the chosen garage', async () => {
    await open();
    computer.mockResolvedValue({ x: 1, y: 2, z: 3 });
    pick('Docks');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.garages.terminalHere' })); });
    expect(vehicles).toHaveBeenCalledWith(expect.objectContaining({ action: 'vehicles.garages.save', id: 3, name: 'Docks', kind: 'public', computer: { x: 1, y: 2, z: 3 } }));
  });

  it('places a terminal with the form values when the form edits that same garage', async () => {
    await open();
    computer.mockResolvedValue({ x: 1, y: 2, z: 3 });
    pick('Docks');
    fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.edit' }));
    fireEvent.change(screen.getByPlaceholderText('admin.vehicles.garageName'), { target: { value: 'Docks Nord' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.garages.terminalHere' })); });
    expect(vehicles).toHaveBeenCalledWith(expect.objectContaining({ action: 'vehicles.garages.save', id: 3, name: 'Docks Nord' }));
  });

  it('places a terminal with the stored values when the form edits another garage', async () => {
    await open();
    computer.mockResolvedValue({ x: 1, y: 2, z: 3 });
    pick('Villa');
    fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.edit' }));
    fireEvent.change(screen.getByPlaceholderText('admin.vehicles.garageName'), { target: { value: 'Villa X' } });
    pick('Docks');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.garages.terminalHere' })); });
    expect(vehicles).toHaveBeenCalledWith(expect.objectContaining({ action: 'vehicles.garages.save', id: 3, name: 'Docks' }));
  });

  it('goes back to creation mode when the garage being edited is removed', async () => {
    await open();
    pick('Docks');
    fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.edit' }));
    expect(screen.getByRole('button', { name: 'admin.vehicles.saveGarage' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.remove' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'common.confirm' })); });
    expect(screen.queryByRole('button', { name: 'admin.vehicles.saveGarage' })).toBeNull();
    expect(screen.getByRole('button', { name: 'admin.vehicles.makeGarage' })).toBeTruthy();
    expect((screen.getByPlaceholderText('admin.vehicles.garageName') as HTMLInputElement).value).toBe('');
  });

  it('creates a garage on the aimed computer', async () => {
    await open();
    computer.mockResolvedValue({ x: 1, y: 2, z: 3 });
    fireEvent.change(screen.getByPlaceholderText('admin.vehicles.garageName'), { target: { value: ' Port ' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.makeGarage' })); });
    const call = vehicles.mock.calls.map(c => c[0]).find(a => a.action === 'vehicles.garages.save');
    expect(call).toMatchObject({ name: 'Port', kind: 'public', owner: null });
    expect(call).not.toHaveProperty('id');
  });
});
