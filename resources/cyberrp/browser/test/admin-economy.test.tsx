// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const jobs = vi.fn();
const bank = vi.fn();
const computer = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: { jobsUi: { computer: { call: computer } } } }));
vi.mock('../src/rpc/server', () => ({
  server: { adminTools: { jobs: { call: jobs }, bank: { call: bank }, people: { call: vi.fn() } } },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
const { AdminEconomy } = await import('../src/components/admin-economy');

const grades = [{ rank: 0, name: 'Agent', salary: 400, rights: [] }];
const orgs = [
  { id: 2, name: 'NCPD', kind: 'company', authority: true, members: 1, accountNumber: 'C-1', balance: 50, closed: false, grades },
  { id: 3, name: 'Arasaka', kind: 'company', authority: false, members: 0, accountNumber: null, balance: null, closed: false, grades },
];

const tick = () => act(async () => { await Promise.resolve(); });
const column = () => screen.getByRole('navigation');
const rows = () => within(column()).getAllByRole('button').map((row) => row.textContent);
const frame = (left: React.ReactNode, detail: React.ReactNode) => <>{left}{detail}</>;

async function open() {
  jobs.mockImplementation(async (a: { action: string }) => ({
    ok: true,
    ...(a.action === 'jobs.orgs.list' ? { orgs } : {}),
    ...(a.action === 'jobs.members.list' ? { members: [{ characterId: 9, name: 'River', online: true, onDuty: false, rank: 0 }] } : {}),
    ...(a.action === 'jobs.bills.list' ? { bills: [{ id: 5, at: 'now', kind: 'fine', debtor: 'X', amount: 10, reason: 'r', state: 'due' }] } : {}),
    ...(a.action === 'jobs.terminals.list' ? { terminals: [] } : {}),
  }));
  bank.mockResolvedValue({ ok: true, machines: [], accounts: [] });
  render(<AdminEconomy frame={frame} />);
  await tick();
}

afterEach(() => { cleanup(); jobs.mockReset(); bank.mockReset(); });

describe('admin economy', () => {
  it('lists the four pages then the organisations', async () => {
    await open();
    expect(rows()).toEqual(['admin.sub.accounts', 'admin.sub.machines', 'admin.sub.terminals', 'admin.sub.garages', 'NCPD', 'Arasaka', 'admin.economy.new']);
    expect(within(column()).getByText('admin.jobs.orgs')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'admin.bank.accounts' })).toBeTruthy();
  });

  it('filters organisations by name', async () => {
    await open();
    fireEvent.change(within(column()).getByRole('textbox', { name: 'admin.economy.search' }), { target: { value: 'ara' } });
    expect(rows()).toEqual(['admin.sub.accounts', 'admin.sub.machines', 'admin.sub.terminals', 'admin.sub.garages', 'Arasaka', 'admin.economy.new']);
  });

  it('opens the organisation sheet with members and bills', async () => {
    await open();
    fireEvent.click(within(column()).getByRole('button', { name: 'NCPD' }));
    await tick();
    const sheet = screen.getByRole('region', { name: 'NCPD' });
    expect(within(sheet).getByText('C-1 (50 â‚¬$)')).toBeTruthy();
    expect(within(sheet).getByText(/#9 River/)).toBeTruthy();
    expect(within(sheet).getByText(/fine Â· X Â· 10/)).toBeTruthy();
    expect(within(column()).getByRole('button', { name: 'NCPD' }).getAttribute('aria-current')).toBe('true');
  });

  it('opens the creation form from New organisation', async () => {
    await open();
    fireEvent.click(within(column()).getByRole('button', { name: 'admin.economy.new' }));
    expect(screen.getByRole('region', { name: 'admin.jobs.create' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'admin.jobs.createBtn' })).toBeTruthy();
  });

  it('opens the machines and terminals pages', async () => {
    await open();
    fireEvent.click(within(column()).getByRole('button', { name: 'admin.sub.machines' }));
    await tick();
    expect(screen.getByRole('region', { name: 'admin.bank.machines' })).toBeTruthy();
    fireEvent.click(within(column()).getByRole('button', { name: 'admin.sub.terminals' }));
    expect(screen.getByRole('region', { name: 'admin.jobs.terminals' })).toBeTruthy();
  });

  it('makes an organisation terminal for the organisation chosen on the Terminaux page', async () => {
    await open();
    computer.mockResolvedValue({ x: 1, y: 2, z: 3 });
    fireEvent.click(within(column()).getByRole('button', { name: 'admin.sub.terminals' }));
    const make = screen.getByRole('button', { name: 'admin.jobs.make' });
    expect((make as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Arasaka' }));
    expect((make as HTMLButtonElement).disabled).toBe(false);
    await act(async () => { fireEvent.click(make); });
    expect(jobs).toHaveBeenCalledWith(expect.objectContaining({ action: 'jobs.terminals.make', role: 'org', orgId: 3 }));
  });

  it('makes a job agency terminal once the type is chosen with the arrows', async () => {
    await open();
    computer.mockResolvedValue({ x: 1, y: 2, z: 3 });
    fireEvent.click(within(column()).getByRole('button', { name: 'admin.sub.terminals' }));
    const type = screen.getByRole('group', { name: 'admin.jobs.terminalRole' });
    expect(type.textContent).toContain('admin.jobs.role.org');
    fireEvent.click(within(type).getByRole('button', { name: 'ui.next' }));
    expect(type.textContent).toContain('admin.jobs.role.agency');
    expect(screen.queryByRole('radio', { name: 'Arasaka' })).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.jobs.make' })); });
    expect(jobs).toHaveBeenCalledWith(expect.objectContaining({ action: 'jobs.terminals.make', role: 'agency' }));
  });

  it('never shows the members and bills of another organisation when answers arrive out of order', async () => {
    let lateOrgA: (value: unknown) => void = () => {};
    const listed = (a: { action: string; orgId?: number }) => ({
      ok: true,
      ...(a.action === 'jobs.orgs.list' ? { orgs } : {}),
      ...(a.action === 'jobs.terminals.list' ? { terminals: [] } : {}),
      ...(a.action === 'jobs.members.list' ? { members: [] } : {}),
      ...(a.action === 'jobs.bills.list' ? { bills: [] } : {}),
    });
    const ofOrgA = { ok: true, members: [{ characterId: 9, name: 'River', online: true, onDuty: false, rank: 0 }] };
    jobs.mockImplementation(async (a: { action: string; orgId?: number }) => {
      if (a.action === 'jobs.members.list' && a.orgId === 2) return new Promise((resolve) => { lateOrgA = resolve; });
      if (a.action === 'jobs.bills.list' && a.orgId === 2)
        return { ok: true, bills: [{ id: 5, at: 'now', kind: 'fine', debtor: 'X', amount: 10, reason: 'r', state: 'due' }] };
      return listed(a);
    });
    bank.mockResolvedValue({ ok: true, machines: [], accounts: [] });
    render(<AdminEconomy frame={frame} />);
    await tick();
    fireEvent.click(within(column()).getByRole('button', { name: 'NCPD' }));
    await tick();
    fireEvent.click(within(column()).getByRole('button', { name: 'Arasaka' }));
    await tick();
    await act(async () => { lateOrgA(ofOrgA); });
    await tick();
    const sheet = screen.getByRole('region', { name: 'Arasaka' });
    expect(within(sheet).queryByText(/River/)).toBeNull();
    expect(within(sheet).queryByText(/fine · X · 10/)).toBeNull();
  });
});
