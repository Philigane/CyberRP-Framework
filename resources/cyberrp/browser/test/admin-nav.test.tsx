// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../locales/en.json';
import fr from '../../locales/fr.json';

const close = vi.fn();
const execute = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: { adminMenu: { close: { trigger: close } } } }));
vi.mock('../src/rpc/server', () => ({
  server: { admin: { execute: { call: execute } }, adminTools: { players: { call: async () => [] } } },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));
// The panels have their own tests: here they are stubs, so only the routing is checked.
const stub = (name: string) => () => <p>{name}</p>;
vi.mock('../src/components/admin-economy', () => ({
  AdminEconomy: ({ frame }: { frame: (column: ReactNode, detail: ReactNode) => ReactNode }) =>
    frame(<nav><button type="button">economy-column</button></nav>, <p>panel:economy</p>),
}));
vi.mock('../src/components/admin-announce', () => ({ AdminAnnounce: ({ page }: { page: string }) => <p>{`panel:announce:${page}`}</p> }));
vi.mock('../src/components/admin-itp', () => ({ AdminItpSettings: stub('panel:itp') }));
vi.mock('../src/components/admin-vehicles', () => ({ AdminVehicles: stub('panel:owned') }));
vi.mock('../src/components/admin-world', () => ({ AdminWorld: stub('panel:entities') }));
vi.mock('../src/components/admin-doors', () => ({ AdminDoors: stub('panel:doors') }));
vi.mock('../src/components/admin-tag-controls', () => ({ AdminTagControls: stub('panel:tags') }));
vi.mock('../src/components/admin-tools', () => ({
  AdminCommandHelp: stub('panel:help'),
  AdminLocations: stub('panel:locations'),
  AdminToolPanel: ({ tab }: { tab: string }) => <p>{`panel:tool:${tab}`}</p>,
}));

const { AdminMenu } = await import('../src/components/admin-menu');
const { adminFamilies, adminPages } = await import('../src/components/admin-families');

afterEach(() => {
  cleanup();
  close.mockReset();
  execute.mockReset();
});

const familyRow = () => screen.getByRole('tablist');
const column = () => screen.getByRole('navigation');
const rows = () => within(column()).getAllByRole('button');
const current = () => rows().filter((row) => row.getAttribute('aria-current') === 'true').map((row) => row.textContent);
const family = (id: string) => screen.getByRole('tab', { name: `admin.family.${id}` });

describe('admin menu navigation', () => {
  it('shows seven families and no title', () => {
    render(<AdminMenu />);
    expect(within(familyRow()).getAllByRole('tab').map((tab) => tab.textContent))
      .toEqual(adminFamilies.map((id) => `admin.family.${id}`));
    expect(adminFamilies).toEqual(['players', 'movement', 'world', 'objects', 'economy', 'itp', 'announce']);
    expect(screen.queryByText('admin.title')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('opens on Movement / Me', () => {
    render(<AdminMenu />);
    expect(family('movement').getAttribute('aria-selected')).toBe('true');
    expect(rows().map((row) => row.textContent))
      .toEqual(['admin.sub.me', 'admin.sub.coords', 'admin.sub.places', 'admin.sub.tags']);
    expect(current()).toEqual(['admin.sub.me']);
    expect(screen.getByText('admin.noclip')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'admin.unstuckSelf' })).toBeTruthy();
  });

  it('fills the left column with the pages of the chosen family', () => {
    render(<AdminMenu />);
    fireEvent.click(family('world'));
    expect(rows().map((row) => row.textContent))
      .toEqual(['admin.sub.time', 'admin.sub.entities', 'admin.sub.doors']);
    expect(current()).toEqual(['admin.sub.time']);
  });

  it('routes every page to its panel', () => {
    render(<AdminMenu />);
    const expected: Record<string, string> = {
      me: 'admin.noclip', coords: 'admin.teleport', places: 'panel:locations', tags: 'panel:tags',
      time: 'panel:tool:world', entities: 'panel:entities', doors: 'panel:doors',
      items: 'panel:tool:items', vehicles: 'panel:tool:vehicles', owned: 'panel:owned',
      camera: 'panel:itp',
    };
    for (const [id, pages] of Object.entries(adminPages)) {
      if (id === 'economy' || id === 'announce') continue;
      fireEvent.click(family(id));
      for (const page of pages) {
        fireEvent.click(within(column()).getByRole('button', { name: `admin.sub.${page}` }));
        expect(current()).toEqual([`admin.sub.${page}`]);
        expect(screen.getAllByText(expected[page]!).length, page).toBeGreaterThan(0);
      }
    }
  });

  it('fills the Players column with a search instead of pages', async () => {
    render(<AdminMenu />);
    await act(async () => { fireEvent.click(family('players')); });
    expect(within(column()).getByRole('textbox', { name: 'admin.players.search' })).toBeTruthy();
    expect(within(column()).queryAllByRole('button')).toHaveLength(0);
  });

  it('hands the Economy column and detail to the economy family', () => {
    render(<AdminMenu />);
    fireEvent.click(family('economy'));
    expect(screen.getByText('panel:economy')).toBeTruthy();
    expect(rows().map((row) => row.textContent)).toEqual(['economy-column']);
  });

  it('shows the two pages of Announcements', () => {
    render(<AdminMenu />);
    fireEvent.click(family('announce'));
    expect(rows().map((row) => row.textContent)).toEqual(['admin.sub.server', 'admin.sub.player']);
  });

  it('moves between rows with the arrow keys', () => {
    render(<AdminMenu />);
    fireEvent.keyDown(rows()[0]!, { key: 'ArrowDown' });
    expect(current()).toEqual(['admin.sub.coords']);
    expect(document.activeElement?.textContent).toBe('admin.sub.coords');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(current()).toEqual(['admin.sub.me']);
  });

  it('unstucks the admin from Movement / Me', async () => {
    execute.mockResolvedValue({ ok: true });
    render(<AdminMenu />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'admin.unstuckSelf' })); });
    expect(execute).toHaveBeenCalledWith({ action: 'unstuck' });
    expect(close).toHaveBeenCalled();
  });

  it('shows the help over the content without moving it', () => {
    render(<AdminMenu />);
    const parent = column().parentElement;
    const before = Array.from(parent!.children).indexOf(column());
    fireEvent.click(screen.getByRole('button', { name: 'admin.tabs.info' }));
    const help = screen.getByText('panel:help').closest('section')!;
    expect(help.className).toContain('absolute');
    expect(help.className).toContain('cut');
    expect(column().parentElement).toBe(parent);
    expect(Array.from(parent!.children).indexOf(column())).toBe(before);
  });

  it('floats the help over the page as a dialog and closes it on an outside click', () => {
    render(<AdminMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'admin.tabs.info' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.id).toBe('admin-command-help');
    expect(dialog.className).toContain('max-h-[calc(100%-5rem)]');
    expect(dialog.className).not.toContain('vh');
    expect(screen.getByRole('button', { name: 'admin.unstuckSelf' })).toBeTruthy();
    fireEvent.mouseDown(dialog);
    expect(screen.queryByRole('dialog')).not.toBeNull();
    fireEvent.mouseDown(column());
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'admin.tabs.info' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(close).not.toHaveBeenCalled();
  });

  it('closes the help first on Escape, then the menu', () => {
    render(<AdminMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'admin.tabs.info' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('panel:help')).toBeNull();
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('puts the close button after the help button, at the end of the row', () => {
    render(<AdminMenu />);
    const info = screen.getByRole('button', { name: 'admin.tabs.info' });
    const closeButton = screen.getByRole('button', { name: 'admin.close' });
    expect(info.compareDocumentPosition(closeButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(closeButton.parentElement?.lastElementChild).toBe(closeButton);
  });

  it('has every family and page label in fr and en', () => {
    const keys = [
      ...adminFamilies.map((id) => `admin.family.${id}`),
      ...Object.values(adminPages).flat().map((page) => `admin.sub.${page}`),
    ];
    for (const key of keys) {
      expect((fr.ui as Record<string, string>)[key], key).toMatch(/\S/);
      expect((en.ui as Record<string, string>)[key], key).toMatch(/\S/);
    }
  });
});
