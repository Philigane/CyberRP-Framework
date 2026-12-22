// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as mount, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const people = vi.fn();
const vehicles = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: {} }));
vi.mock('../src/rpc/server', () => ({
  server: { adminTools: { people: { call: people }, vehicles: { call: vehicles } } },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (k: string) => k }));

const { AdminVehicles, ModelList, VehicleCard } = await import('../src/components/admin-vehicles');
const card = {
  plate: 'NC-4821-KX', model: 'v_sport1_rayfield_aerondight_player', location: 'world', owner: 'Perso 1', garage: null, locked: true, minRank: 0,
  lastDriver: 'Perso 2 · CH-1',
  coOwners: [{ characterId: 2, name: 'Perso 2', registeredName: 'Faux Nom', origin: 'hack', trace: '{"by":"netrunner"}' }],
  chips: [{ serial: 'CH-1', issuedTo: 'Perso 1', origin: 'owner', valid: true }, { serial: 'CH-2', issuedTo: null, origin: 'copy', valid: false }],
};
const render = () => renderToStaticMarkup(<VehicleCard card={card} garages={[]} busy={false} t={k => k} act={vi.fn()} />);

describe('admin vehicle card', () => {
  it('shows the real co-owner beside the registered name, with the trace', () => {
    const html = render();
    expect(html).toContain('Rayfield Aerondight · NC-4821-KX');
    expect(html).toContain('#2 Perso 2 · « Faux Nom » · hack · {&quot;by&quot;:&quot;netrunner&quot;}');
  });
  it('strikes void chips and offers revoke on valid ones only', () => {
    const html = render();
    expect(html).toContain('line-through');
    expect(html.match(/admin.vehicles.revoke/g)).toHaveLength(1);
  });
  it('lists catalog models by name and filters them', () => {
    expect(renderToStaticMarkup(<ModelList query="" selected="" onPick={vi.fn()} />).match(/data-model=/g)!.length).toBeGreaterThan(1);
    const html = renderToStaticMarkup(<ModelList query="aerondight" selected="v_sport1_rayfield_aerondight_player" onPick={vi.fn()} />);
    expect(html).toContain('data-model="v_sport1_rayfield_aerondight_player"');
    expect(html).toContain('text-neon');
  });
});

/** Types in the picker labelled `label`, waits for the search, picks `name`. */
async function choose(label: string, name: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value: name.slice(0, 4) } });
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  fireEvent.click(within(screen.getByRole('listbox')).getByText(name));
}

describe('admin vehicles people by name', () => {
  beforeEach(() => { vi.useFakeTimers(); people.mockReset(); vehicles.mockReset(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('gives a chip to the player chosen by name', async () => {
    people.mockResolvedValue([{ kind: 'player', id: 12, name: 'Judy Alvarez', online: true }]);
    const act_ = vi.fn();
    mount(<VehicleCard card={card} garages={[]} busy={false} t={k => k} act={act_} onDelete={vi.fn()} />);
    await choose('admin.vehicles.chipHolder', 'Judy Alvarez');
    expect(people).toHaveBeenCalledWith({ query: 'Judy', kinds: ['player'] });
    fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.giveChip' }));
    expect(act_).toHaveBeenCalledWith({ action: 'vehicles.chips.give', plate: card.plate, playerId: 12 });
  });

  it('adds the chosen character as co-owner, the registered name prefilled and editable', async () => {
    people.mockResolvedValue([{ kind: 'character', id: 9, name: 'Panam Palmer', online: false, accountId: 4 }]);
    const act_ = vi.fn();
    mount(<VehicleCard card={card} garages={[]} busy={false} t={k => k} act={act_} onDelete={vi.fn()} />);
    await choose('admin.vehicles.coOwner', 'Panam Palmer');
    expect(people).toHaveBeenCalledWith({ query: 'Pana', kinds: ['character'] });
    const registered = screen.getByPlaceholderText('admin.vehicles.registeredName') as HTMLInputElement;
    expect(registered.value).toBe('Panam Palmer');
    fireEvent.change(registered, { target: { value: 'P. Palmer' } });
    fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.add' }));
    expect(act_).toHaveBeenCalledWith({ action: 'vehicles.coOwners.add', plate: card.plate, characterId: 9, registeredName: 'P. Palmer' });
  });

  it('gives a vehicle to the organization chosen by name', async () => {
    vehicles.mockResolvedValue({ ok: true, vehicles: [], garages: [] });
    people.mockResolvedValue([{ kind: 'organization', id: 3, name: 'Aldecaldos' }]);
    mount(<AdminVehicles />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    await choose('admin.vehicles.owner', 'Aldecaldos');
    expect(people).toHaveBeenCalledWith({ query: 'Alde', kinds: ['player', 'organization'] });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.giveBtn' })); });
    expect(vehicles).toHaveBeenCalledWith(expect.objectContaining({ action: 'vehicles.give', owner: 'org', id: 3 }));
  });
});

describe('admin owned vehicles selector', () => {
  beforeEach(() => { vi.useFakeTimers(); vehicles.mockReset(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  const row = (plate: string) => ({ plate, model: card.model, owner: 'Perso 1', location: 'world' });
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
  const list = () => screen.getByRole('group', { name: 'admin.vehicles.list' });

  it('opens the shown vehicle, steps with the arrows, and falls back to the first one when the open one is gone', async () => {
    let plates = ['AA-1', 'BB-2'];
    vehicles.mockImplementation(async (a: { action: string; plate?: string }) => {
      if (a.action === 'vehicles.search') return { ok: true, vehicles: plates.map(row) };
      if (a.action === 'vehicles.garages.list') return { ok: true, garages: [] };
      if (a.action === 'vehicles.card') return plates.includes(a.plate!) ? { ok: true, card: { ...card, plate: a.plate } } : { ok: false };
      return { ok: true };
    });
    mount(<AdminVehicles />);
    await settle();
    await settle();
    expect(list().textContent).toContain('AA-1');
    expect(screen.getByRole('region', { name: 'AA-1' })).toBeTruthy();
    fireEvent.click(within(list()).getByRole('button', { name: 'ui.next' }));
    await settle();
    expect(screen.getByRole('region', { name: 'BB-2' })).toBeTruthy();
    plates = ['AA-1'];
    fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.find' }));
    await settle();
    await settle();
    expect(list().textContent).toContain('AA-1');
    expect(screen.queryByRole('region', { name: 'BB-2' })).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.unlock' })); });
    expect(vehicles).toHaveBeenCalledWith({ action: 'vehicles.lock', plate: 'AA-1', locked: false });
  });

  it('keeps a vehicle just given among the options even when the search does not list it', async () => {
    people.mockResolvedValue([{ kind: 'organization', id: 3, name: 'Aldecaldos' }]);
    vehicles.mockImplementation(async (a: { action: string; plate?: string }) => {
      if (a.action === 'vehicles.search') return { ok: true, vehicles: [row('AA-1')] };
      if (a.action === 'vehicles.garages.list') return { ok: true, garages: [] };
      if (a.action === 'vehicles.card') return { ok: true, card: { ...card, plate: a.plate } };
      if (a.action === 'vehicles.give') return { ok: true, plate: 'ZZ-9' };
      return { ok: true };
    });
    mount(<AdminVehicles />);
    await settle();
    await settle();
    await choose('admin.vehicles.owner', 'Aldecaldos');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.vehicles.giveBtn' })); });
    await settle();
    expect(screen.getByRole('region', { name: 'ZZ-9' })).toBeTruthy();
    expect(list().querySelector('.rp-selector-value > span')!.textContent).toContain('ZZ-9');
    expect(list().querySelectorAll('.rp-dots i')).toHaveLength(2);
  });
});
