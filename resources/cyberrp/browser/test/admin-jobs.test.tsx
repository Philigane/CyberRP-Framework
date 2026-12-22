// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const jobs = vi.fn();
const people = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: {} }));
vi.mock('../src/rpc/server', () => ({
  server: { adminTools: { jobs: { call: jobs }, people: { call: people } } },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
const { AdminEconomy } = await import('../src/components/admin-economy');
const { formatGrades, parseGrades } = await import('../src/components/admin-jobs');

describe('admin jobs grades text', () => {
  it('reads one grade per line, the line number being the rank', () => {
    expect(parseGrades('Agent;400;\n Chef ; 900 ; recruit, fire \n')).toEqual([
      { rank: 0, name: 'Agent', salary: 400, rights: [] },
      { rank: 1, name: 'Chef', salary: 900, rights: ['recruit', 'fire'] },
    ]);
  });
  it('refuses an empty text, a missing name or a bad salary; round-trips', () => {
    expect(parseGrades('')).toBeUndefined();
    expect(parseGrades(';400;')).toBeUndefined();
    expect(parseGrades('Agent;-4;')).toBeUndefined();
    const text = 'Agent;400;\nChef;900;recruit,fire';
    expect(formatGrades(parseGrades(text)!)).toBe(text);
  });
});

describe('admin jobs members', () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('adds the character chosen by name to the organization', async () => {
    vi.useFakeTimers();
    const org = { id: 2, name: 'NCPD', kind: 'company', authority: true, members: 0, accountNumber: null, balance: null, closed: false, grades: [{ rank: 0, name: 'Agent', salary: 400, rights: [] }] };
    jobs.mockImplementation(async (action: { action: string }) =>
      action.action === 'jobs.orgs.list' ? { ok: true, orgs: [org] } : { ok: true, members: [], bills: [], terminals: [] },
    );
    people.mockResolvedValue([{ kind: 'character', id: 9, name: 'River Ward', online: false, accountId: 4 }]);
    render(<AdminEconomy frame={(column, detail) => <>{column}{detail}</>} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'NCPD' })); await vi.advanceTimersByTimeAsync(0); });
    fireEvent.change(screen.getByLabelText('admin.jobs.newMember'), { target: { value: 'Rive' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(people).toHaveBeenCalledWith({ query: 'Rive', kinds: ['character'] });
    fireEvent.click(within(screen.getByRole('listbox')).getByText('River Ward'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.jobs.add' })); });
    expect(jobs).toHaveBeenCalledWith({ action: 'jobs.members.add', orgId: 2, characterId: 9 });
  });
});

describe('admin jobs creation', () => {
  afterEach(() => { cleanup(); jobs.mockReset(); });
  it('sets the authority with a compact Oui/Non switch', async () => {
    jobs.mockImplementation(async (action: { action: string }) =>
      action.action === 'jobs.orgs.list' ? { ok: true, orgs: [] } : { ok: true, members: [], bills: [], terminals: [] },
    );
    render(<AdminEconomy frame={(column, detail) => <>{column}{detail}</>} />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: 'admin.economy.new' }));
    const authority = screen.getByRole('switch', { name: 'admin.jobs.authority' });
    expect(authority.classList.contains('rp-toggle-sm')).toBe(true);
    fireEvent.click(authority);
    fireEvent.change(screen.getByPlaceholderText('admin.jobs.name'), { target: { value: 'NCPD' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.jobs.createBtn' })); });
    expect(jobs).toHaveBeenCalledWith(expect.objectContaining({ action: 'jobs.orgs.create', name: 'NCPD', authority: true }));
  });
});

describe('admin jobs authority row', () => {
  afterEach(() => { cleanup(); jobs.mockReset(); });
  it('toggles once from the text or from the switch', async () => {
    jobs.mockImplementation(async (action: { action: string }) =>
      action.action === 'jobs.orgs.list' ? { ok: true, orgs: [] } : { ok: true, members: [], bills: [], terminals: [] },
    );
    render(<AdminEconomy frame={(column, detail) => <>{column}{detail}</>} />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: 'admin.economy.new' }));
    const authority = () => screen.getByRole('switch', { name: 'admin.jobs.authority' });
    const before = authority().getAttribute('aria-checked');
    fireEvent.click(screen.getByText('admin.jobs.authority'));
    expect(authority().getAttribute('aria-checked')).not.toBe(before);
    fireEvent.click(authority());
    expect(authority().getAttribute('aria-checked')).toBe(before);
  });
});
