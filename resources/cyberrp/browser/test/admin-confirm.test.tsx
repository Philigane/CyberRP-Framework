// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const people = vi.fn();
const players = vi.fn();
const execute = vi.fn();
const vehicles = vi.fn();
const jobs = vi.fn();
const doors = vi.fn();
const bank = vi.fn();
const worldEntities = vi.fn();
const removeWorldEntity = vi.fn();
const removeNear = vi.fn();
vi.mock('../src/rpc/client', () => ({
  client: { adminMenu: { close: { trigger: vi.fn() } }, adminTools: { aimedDoor: { call: async () => null } } },
}));
vi.mock('../src/rpc/server', () => ({
  server: {
    admin: { execute: { call: execute } },
    adminTools: {
      people: { call: people }, players: { call: players }, vehicles: { call: vehicles }, jobs: { call: jobs }, doors: { call: doors },
      bank: { call: bank }, worldEntities: { call: worldEntities }, removeWorldEntity: { call: removeWorldEntity },
      removeWorldEntitiesNear: { call: removeNear },
    },
  },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string, vars?: { n?: number }) => (vars ? `${key}:${vars.n}` : key) }));
const stub = () => () => null;
vi.mock('../src/components/admin-itp', () => ({ AdminItpSettings: stub() }));
vi.mock('../src/components/admin-tag-controls', () => ({ AdminTagControls: stub() }));
vi.mock('../src/components/admin-tools', () => ({ AdminCommandHelp: stub(), AdminLocations: stub(), AdminToolPanel: stub() }));

const { AdminMenu } = await import('../src/components/admin-menu');
const { AdminVehicles } = await import('../src/components/admin-vehicles');
const { AdminEconomy } = await import('../src/components/admin-economy');
const { AdminGarages } = await import('../src/components/admin-garages');
const { AdminDoors } = await import('../src/components/admin-doors');
const { AdminWorld } = await import('../src/components/admin-world');
const { AdminBank } = await import('../src/components/admin-bank');

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const click = (button: HTMLElement) => act(async () => { fireEvent.click(button); await vi.advanceTimersByTimeAsync(0); });
const judy = { id: 12, nickname: 'judy99', self: false, ping: 42, character: { name: 'Judy Alvarez', id: 5, accountId: 4 } };
const names = (rpc: ReturnType<typeof vi.fn>) => rpc.mock.calls.map(([a]) => (a as { action: string }).action);

beforeEach(() => {
  vi.useFakeTimers();
  for (const rpc of [people, players, execute, vehicles, jobs, doors, bank, worldEntities, removeWorldEntity, removeNear]) rpc.mockReset();
  execute.mockResolvedValue({ ok: true });
  players.mockResolvedValue([]);
  people.mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

/** First click arms, nothing is sent; second click sends exactly once. */
async function twoClicks(button: HTMLElement, rpc: ReturnType<typeof vi.fn>, action: string, after = () => button) {
  const before = names(rpc).filter(a => a === action).length;
  await click(button);
  expect(names(rpc).filter(a => a === action).length).toBe(before);
  await click(after());
  expect(names(rpc).filter(a => a === action).length).toBe(before + 1);
}

/** Opens Players, finds this person by name and opens their sheet. */
async function openSheet(name: string) {
  render(<AdminMenu />);
  fireEvent.click(screen.getByRole('tab', { name: 'admin.family.players' }));
  await tick();
  fireEvent.change(screen.getByRole('textbox', { name: 'admin.players.search' }), { target: { value: name.slice(0, 4) } });
  await tick(250);
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }));
  const sheet = screen.getByRole('region', { name: 'admin.players.sheet' });
  fireEvent.change(within(sheet).getByRole('textbox', { name: 'admin.kickReason' }), { target: { value: 'afk' } });
  return sheet;
}

describe('F7 pending confirmation', () => {
  it('cancels a pending confirmation when the family changes', async () => {
    players.mockResolvedValue([judy]);
    let sheet = await openSheet('Judy Alvarez');
    await click(within(sheet).getByRole('button', { name: 'admin.kick' }));
    expect(within(sheet).getByRole('button', { name: 'common.confirm' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'admin.family.movement' }));
    fireEvent.click(screen.getByRole('tab', { name: 'admin.family.players' }));
    await tick();
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Judy Alvarez' }));
    sheet = screen.getByRole('region', { name: 'admin.players.sheet' });
    expect(within(sheet).queryByRole('button', { name: 'common.confirm' })).toBeNull();
    expect(names(execute)).not.toContain('kick');
  });
});

describe('F7 destructive actions need a second click', () => {
  it('kick', async () => {
    players.mockResolvedValue([judy]);
    const sheet = await openSheet('Judy Alvarez');
    await twoClicks(within(sheet).getByRole('button', { name: 'admin.kick' }), execute, 'kick',
      () => within(sheet).getByRole('button', { name: 'common.confirm' }));
    expect(execute).toHaveBeenCalledWith({ action: 'kick', playerId: 12, reason: 'afk' });
  });

  it('ban', async () => {
    people.mockResolvedValue([{ kind: 'character', id: 7, name: 'Johnny Reyes', online: false, accountId: 3 }]);
    const sheet = await openSheet('Johnny Reyes');
    await twoClicks(within(sheet).getByRole('button', { name: 'admin.ban' }), execute, 'ban',
      () => within(sheet).getByRole('button', { name: 'common.confirm' }));
    expect(execute).toHaveBeenCalledWith({ action: 'ban', accountId: 3, reason: 'afk' });
  });

  it('vehicles.remove, vehicles.garages.remove and vehicles.chips.revoke', async () => {
    const card = {
      plate: 'NC-1', model: 'x', location: 'world', owner: 'P', garage: null, locked: false, minRank: 0, lastDriver: null,
      coOwners: [], chips: [{ serial: 'CH-1', issuedTo: null, origin: 'owner', valid: true }],
    };
    const garage = { id: 3, name: 'Docks', kind: 'public', owner: null, ownerName: null, capacity: 4, stored: 0, terminals: 1, distance: null };
    vehicles.mockImplementation(async (a: { action: string }) => ({
      ok: true,
      ...(a.action === 'vehicles.search' ? { vehicles: [{ plate: 'NC-1', model: 'x', owner: 'P', location: 'world' }] } : {}),
      ...(a.action === 'vehicles.garages.list' ? { garages: [garage] } : {}),
      ...(a.action === 'vehicles.card' ? { card } : {}),
    }));
    render(<AdminVehicles />);
    await tick();
    await click(screen.getByText(/NC-1 ·/));
    const section = screen.getByRole('region', { name: 'NC-1' });
    await twoClicks(within(section).getByRole('button', { name: 'admin.vehicles.revoke' }), vehicles, 'vehicles.chips.revoke',
      () => within(section).getByRole('button', { name: 'common.confirm' }));
    await twoClicks(within(section).getByRole('button', { name: 'admin.vehicles.delete' }), vehicles, 'vehicles.remove',
      () => within(section).getByRole('button', { name: 'admin.vehicles.confirmDelete' }));
    await tick();
    expect(screen.queryByRole('button', { name: 'admin.vehicles.remove' })).toBeNull();
  });

  it('vehicles.garages.remove from the Economy Garages page', async () => {
    const garage = { id: 3, name: 'Docks', kind: 'public', owner: null, ownerName: null, capacity: 4, stored: 0, terminals: 1, distance: null };
    vehicles.mockImplementation(async (a: { action: string }) => ({ ok: true, ...(a.action === 'vehicles.garages.list' ? { garages: [garage] } : {}) }));
    render(<AdminGarages />);
    await tick();
    await click(screen.getByRole('button', { name: 'Docks', hidden: true }));
    await twoClicks(screen.getByRole('button', { name: 'admin.vehicles.remove' }), vehicles, 'vehicles.garages.remove',
      () => screen.getByRole('button', { name: 'common.confirm' }));
  });

  it('jobs.orgs.close, jobs.members.remove and jobs.bills.cancel', async () => {
    const org = { id: 2, name: 'NCPD', kind: 'company', authority: false, members: 1, accountNumber: null, balance: null, closed: false, grades: [{ rank: 0, name: 'Agent', salary: 400, rights: [] }] };
    jobs.mockImplementation(async (a: { action: string }) => ({
      ok: true,
      ...(a.action === 'jobs.orgs.list' ? { orgs: [org] } : {}),
      ...(a.action === 'jobs.members.list' ? { members: [{ characterId: 9, name: 'River', online: false, onDuty: false, rank: 0 }] } : {}),
      ...(a.action === 'jobs.bills.list' ? { bills: [{ id: 5, at: 'now', kind: 'fine', debtor: 'X', amount: 10, reason: 'r', state: 'due' }] } : {}),
      ...(a.action === 'jobs.terminals.list' ? { terminals: [] } : {}),
    }));
    render(<AdminEconomy frame={(column, detail) => <>{column}{detail}</>} />);
    await tick();
    await click(screen.getByRole('button', { name: 'NCPD' }));
    const confirmButton = () => screen.getByRole('button', { name: 'common.confirm' });
    await twoClicks(screen.getByRole('button', { name: 'admin.jobs.remove' }), jobs, 'jobs.members.remove', confirmButton);
    await twoClicks(screen.getByRole('button', { name: 'admin.jobs.cancel' }), jobs, 'jobs.bills.cancel', confirmButton);
    await twoClicks(screen.getByRole('button', { name: 'admin.jobs.close' }), jobs, 'jobs.orgs.close', confirmButton);
  });

  it('doors.unassign', async () => {
    const row = { hash: '1', owner: { kind: 'character', id: 1 }, ownerName: 'X', state: 'closed', label: 'L', minRank: 0, distance: 1 };
    doors.mockResolvedValue({ ok: true, rows: [row] });
    render(<AdminDoors />);
    await tick();
    await twoClicks(screen.getByRole('button', { name: 'admin.doors.remove' }), doors, 'doors.unassign',
      () => screen.getByRole('button', { name: 'common.confirm' }));
  });

  it('removeWorldEntitiesNear, while one entity is removed at once', async () => {
    const entity = { id: 4, kind: 'prop', label: 'Crate', distance: 3, createdBy: null, createdAt: 0 };
    worldEntities.mockResolvedValue([entity]);
    removeNear.mockResolvedValue(1);
    removeWorldEntity.mockResolvedValue(true);
    doors.mockResolvedValue({ ok: true, rows: [] });
    render(<AdminWorld />);
    await tick();
    const all = screen.getByRole('button', { name: 'admin.world.removeAll' });
    await click(all);
    expect(removeNear).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'admin.world.confirm:1' })).toBeTruthy();
    await click(screen.getByRole('button', { name: 'admin.world.confirm:1' }));
    expect(removeNear).toHaveBeenCalledTimes(1);
    await click(screen.getByRole('button', { name: 'admin.world.remove' }));
    expect(removeWorldEntity).toHaveBeenCalledWith(4);
  });

  it('the entity kinds are compact Oui/Non switches', async () => {
    worldEntities.mockResolvedValue([{ id: 4, kind: 'prop', label: 'Crate', distance: 3, createdBy: null, createdAt: 0 }]);
    render(<AdminWorld />);
    await tick();
    expect(document.querySelector('input[type="checkbox"]')).toBeNull();
    const props = screen.getByRole('switch', { name: 'admin.world.kinds.prop' });
    expect(props.classList.contains('rp-toggle-sm')).toBe(true);
    const before = props.getAttribute('aria-checked');
    fireEvent.click(props);
    expect(screen.getByRole('switch', { name: 'admin.world.kinds.prop' }).getAttribute('aria-checked')).not.toBe(before);
  });

  it('the entity radius is a slider and refresh loads with its value', async () => {
    worldEntities.mockResolvedValue([]);
    render(<AdminWorld />);
    await tick();
    expect(document.querySelector('input[type="number"]')).toBeNull();
    const radius = screen.getByRole('slider', { name: 'admin.world.radius' }) as HTMLInputElement;
    expect([radius.min, radius.max, radius.step, radius.value]).toEqual(['1', '200', '1', '50']);
    expect(worldEntities).toHaveBeenLastCalledWith({ radius: 50 });
    fireEvent.change(radius, { target: { value: '90' } });
    await click(screen.getByRole('button', { name: 'admin.world.refresh' }));
    expect(worldEntities).toHaveBeenLastCalledWith({ radius: 90 });
  });

  it('the entity radius slider sends 120 when refreshed through the form', async () => {
    worldEntities.mockResolvedValue([]);
    render(<AdminWorld />);
    await tick();
    const radius = screen.getByRole('slider', { name: 'admin.world.radius' });
    fireEvent.change(radius, { target: { value: '120' } });
    await act(async () => { fireEvent.submit(radius.closest('form')!); });
    expect(worldEntities).toHaveBeenLastCalledWith({ radius: 120 });
  });

  it('bank.company.close', async () => {
    const account = { number: 'C-1', kind: 'company', label: 'Corp', balance: 0, closed: false, holders: [] };
    bank.mockImplementation(async (a: { action: string }) => ({
      ok: true,
      ...(a.action === 'bank.accounts.find' ? { accounts: [account] } : {}),
      ...(a.action === 'bank.machines.list' ? { machines: [] } : {}),
    }));
    render(<AdminBank page="accounts" />);
    await tick();
    const search = screen.getByRole('region', { name: 'admin.bank.accounts' });
    fireEvent.submit(within(search).getAllByRole('textbox')[0]!.closest('form')!);
    await tick();
    await click(screen.getByText('C-1'));
    await twoClicks(screen.getByRole('button', { name: 'admin.bank.companyClose' }), bank, 'bank.company.close',
      () => screen.getByRole('button', { name: 'common.confirm' }));
  });
});
