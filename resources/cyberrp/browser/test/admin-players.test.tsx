// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const players = vi.fn();
const people = vi.fn();
const execute = vi.fn();
const toolExecute = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: { adminMenu: { close: { trigger: vi.fn() } } } }));
vi.mock('../src/rpc/server', () => ({
  server: {
    admin: { execute: { call: execute } },
    adminTools: { players: { call: players }, people: { call: people }, execute: { call: toolExecute } },
  },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
const stub = () => () => null;
vi.mock('../src/components/admin-itp', () => ({ AdminItpSettings: stub() }));
vi.mock('../src/components/admin-tag-controls', () => ({ AdminTagControls: stub() }));
vi.mock('../src/components/admin-tools', () => ({
  AdminCommandHelp: stub(),
  AdminLocations: stub(),
  AdminToolPanel: ({ tab, initialTarget }: { tab: string; initialTarget?: { id: number } }) =>
    <p>{`panel:tool:${tab}:${initialTarget?.id ?? '-'}`}</p>,
}));

const { AdminMenu } = await import('../src/components/admin-menu');

const admin = { id: 1, nickname: 'boss', self: true, ping: 5, character: { name: 'Vincent Moreau', id: 1, accountId: 1 } };
const judy = { id: 12, nickname: 'judy99', self: false, ping: 42, character: { name: 'Judy Alvarez', id: 5, accountId: 4 } };
const panam = { id: 13, nickname: 'nomad', self: false, ping: 30, character: { name: 'Panam Palmer', id: 6, accountId: 8 } };
const judyCharacter = { kind: 'character', id: 5, name: 'Judy Alvarez', online: true, accountId: 4 };
const judith = { kind: 'character', id: 9, name: 'Judith Kim', online: false, accountId: 11 };

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const column = () => screen.getByRole('navigation');
const rows = () => within(column()).getAllByRole('button').map((row) => row.textContent);
const sheet = () => screen.getByRole('region', { name: 'admin.players.sheet' });

beforeEach(() => {
  vi.useFakeTimers();
  for (const rpc of [players, people, execute, toolExecute]) rpc.mockReset();
  players.mockResolvedValue([panam, judy, admin]);
  people.mockImplementation(async ({ query }: { query: string }) => (query.startsWith('jud') ? [judyCharacter, judith] : []));
  execute.mockResolvedValue({ ok: true });
  toolExecute.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function openPlayers() {
  render(<AdminMenu />);
  fireEvent.click(screen.getByRole('tab', { name: 'admin.family.players' }));
  await tick();
}

async function search(text: string) {
  fireEvent.change(within(column()).getByRole('textbox', { name: 'admin.players.search' }), { target: { value: text } });
  await tick(250);
}

const pick = (name: string) => fireEvent.click(within(column()).getByRole('button', { name }));
const reason = (text: string) =>
  fireEvent.change(within(sheet()).getByRole('textbox', { name: 'admin.kickReason' }), { target: { value: text } });

async function confirm(label: string) {
  await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: label })); });
  await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: 'common.confirm' })); });
}

describe('F7 Players', () => {
  it('lists every online player when the search is empty', async () => {
    await openPlayers();
    expect(rows()).toEqual(['Vincent Moreau', 'Judy Alvarez', 'Panam Palmer']);
    expect(column().querySelectorAll('[data-online="true"]')).toHaveLength(3);
    expect(people).not.toHaveBeenCalled();
    expect(screen.queryByText('admin.players.offline')).toBeNull();
  });

  it('filters online players and adds offline characters under their own heading', async () => {
    await openPlayers();
    await search('nomad');
    expect(rows()).toEqual(['Panam Palmer']);
    await search('jud');
    expect(people).toHaveBeenLastCalledWith({ query: 'jud', kinds: ['character'] });
    expect(rows()).toEqual(['Judy Alvarez', 'Judith Kim']);
    expect(within(column()).getByText('admin.players.offline')).toBeTruthy();
    expect(column().querySelectorAll('[data-online="false"]')).toHaveLength(1);
  });

  it('kicks the selected player after confirmation, with the reason', async () => {
    await openPlayers();
    pick('Judy Alvarez');
    expect(within(sheet()).getByText('judy99')).toBeTruthy();
    expect(within(sheet()).getByText('#12')).toBeTruthy();
    await confirm('admin.kick');
    expect(execute).not.toHaveBeenCalled();
    expect(screen.getByText('admin.kickReasonRequired')).toBeTruthy();
    reason(' afk ');
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: 'admin.kick' })); });
    expect(execute).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: 'common.confirm' })); });
    expect(execute).toHaveBeenCalledWith({ action: 'kick', playerId: 12, reason: 'afk' });
    await tick();
    expect(players).toHaveBeenCalledTimes(2);
  });

  it('drops the status line when another player is picked', async () => {
    await openPlayers();
    pick('Judy Alvarez');
    reason('afk');
    await confirm('admin.kick');
    await tick();
    expect(screen.getByText('admin.kicked')).toBeTruthy();
    pick('Panam Palmer');
    expect(screen.queryByText('admin.kicked')).toBeNull();
  });

  it('unstucks and teleports to the selected player', async () => {
    await openPlayers();
    pick('Judy Alvarez');
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: 'admin.unstuck' })); });
    expect(execute).toHaveBeenCalledWith({ action: 'unstuck', playerId: 12 });
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: 'admin.teleportPlayer' })); });
    expect(toolExecute).toHaveBeenCalledWith({ action: 'teleportPlayer', playerId: 12, characterId: 5 });
  });

  it('bans an offline character by its account', async () => {
    await openPlayers();
    await search('jud');
    pick('Judith Kim');
    reason('griefing');
    await confirm('admin.ban');
    expect(execute).toHaveBeenCalledWith({ action: 'ban', accountId: 11, reason: 'griefing' });
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: 'admin.unban' })); });
    expect(execute).toHaveBeenLastCalledWith({ action: 'unban', accountId: 11 });
  });

  it('only offers ban and unban for an offline character', async () => {
    await openPlayers();
    await search('jud');
    pick('Judith Kim');
    expect(within(sheet()).getAllByRole('button').map((button) => button.textContent))
      .toEqual(['admin.ban', 'admin.unban']);
    expect(within(sheet()).getByText('#9')).toBeTruthy();
  });

  it('shows the refusal when the player left', async () => {
    execute.mockResolvedValue({ ok: false, reason: 'notFound' });
    await openPlayers();
    pick('Judy Alvarez');
    players.mockResolvedValue([panam, admin]);
    reason('afk');
    await confirm('admin.kick');
    expect(screen.getByText('admin.refusal.notFound')).toBeTruthy();
    expect(sheet()).toBeTruthy();
  });

  it('Give opens Items with the player as target', async () => {
    await openPlayers();
    pick('Judy Alvarez');
    fireEvent.click(within(sheet()).getByRole('button', { name: 'admin.give' }));
    expect(screen.getByRole('tab', { name: 'admin.family.objects' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('panel:tool:items:12')).toBeTruthy();
  });

  it('cancels an armed kick when the family changes', async () => {
    await openPlayers();
    pick('Judy Alvarez');
    reason('afk');
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: 'admin.kick' })); });
    expect(within(sheet()).getByRole('button', { name: 'common.confirm' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'admin.family.movement' }));
    fireEvent.click(screen.getByRole('tab', { name: 'admin.family.players' }));
    await tick();
    expect(screen.queryByRole('button', { name: 'common.confirm' })).toBeNull();
    expect(execute).not.toHaveBeenCalled();
    expect(players).toHaveBeenCalledTimes(2);
  });
});
