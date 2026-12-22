// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const people = vi.fn();
const players = vi.fn();
const execute = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: { adminMenu: { close: { trigger: vi.fn() } } } }));
vi.mock('../src/rpc/server', () => ({
  server: {
    adminTools: { people: { call: people }, players: { call: players } },
    admin: { execute: { call: execute } },
  },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
const stub = () => () => null;
vi.mock('../src/components/admin-itp', () => ({ AdminItpSettings: stub() }));
vi.mock('../src/components/admin-tag-controls', () => ({ AdminTagControls: stub() }));
vi.mock('../src/components/admin-tools', () => ({
  AdminCommandHelp: stub(),
  AdminLocations: stub(),
  AdminToolPanel: stub(),
}));

const { AdminMenu } = await import('../src/components/admin-menu');
const { searchCharacters, searchPlayers } = await import('../src/components/admin-people');

const johnny = { kind: 'character', id: 7, name: 'Johnny Reyes', online: false, accountId: 3 };

beforeEach(() => {
  vi.useFakeTimers();
  for (const rpc of [people, players, execute]) rpc.mockReset();
  players.mockResolvedValue([]);
  execute.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

async function searchPlayersColumn(text: string) {
  render(<AdminMenu />);
  fireEvent.click(screen.getByRole('tab', { name: 'admin.family.players' }));
  await tick();
  fireEvent.change(screen.getByRole('textbox', { name: 'admin.players.search' }), { target: { value: text } });
}

describe('F7 people by name', () => {
  it('asks the server for the right kinds of people', async () => {
    people.mockResolvedValue([johnny]);
    expect(await searchCharacters('John')).toEqual([johnny]);
    expect(people).toHaveBeenLastCalledWith({ query: 'John', kinds: ['character'] });
    await searchPlayers('Judy');
    expect(people).toHaveBeenLastCalledWith({ query: 'Judy', kinds: ['player'] });
  });

  it('finds no one when the server refuses the search', async () => {
    people.mockResolvedValue(null);
    expect(await searchCharacters('John')).toEqual([]);
  });

  it('waits for the admin to stop typing before asking for characters', async () => {
    people.mockResolvedValue([johnny]);
    await searchPlayersColumn('John');
    await tick(200);
    expect(people).not.toHaveBeenCalled();
    await tick(50);
    expect(people).toHaveBeenCalledTimes(1);
    expect(within(screen.getByRole('navigation')).getByRole('button', { name: 'Johnny Reyes' })).toBeTruthy();
  });

  it('bans the account of a character found by name', async () => {
    people.mockResolvedValue([johnny]);
    await searchPlayersColumn('John');
    await tick(250);
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Johnny Reyes' }));
    const sheet = screen.getByRole('region', { name: 'admin.players.sheet' });
    fireEvent.change(within(sheet).getByRole('textbox', { name: 'admin.kickReason' }), { target: { value: 'griefing' } });
    await act(async () => { fireEvent.click(within(sheet).getByRole('button', { name: 'admin.ban' })); });
    expect(execute).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(within(sheet).getByRole('button', { name: 'common.confirm' })); });
    expect(execute).toHaveBeenCalledWith({ action: 'ban', accountId: 3, reason: 'griefing' });
  });
});
