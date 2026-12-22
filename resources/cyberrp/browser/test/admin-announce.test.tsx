// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../locales/en.json';
import fr from '../../locales/fr.json';

const announce = vi.fn();
const people = vi.fn();
vi.mock('../src/rpc/server', () => ({
  server: { adminTools: { announce: { call: announce }, people: { call: people } } },
}));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));

const { AdminAnnounce } = await import('../src/components/admin-announce');

const setStatus = vi.fn();
const textBox = () => screen.getByRole('textbox', { name: 'admin.announce.text' }) as HTMLTextAreaElement;
const sendButton = () => screen.getByRole('button', { name: 'admin.announce.send' });
const type = (value: string) => fireEvent.change(textBox(), { target: { value } });

beforeEach(() => {
  announce.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  announce.mockReset();
  people.mockReset();
  setStatus.mockReset();
});

describe('admin announcements', () => {
  it('sends a server announcement with the typed text', async () => {
    render(<AdminAnnounce page="server" setStatus={setStatus} />);
    type('Redémarrage dans 5 minutes');
    expect(screen.getByText('26 / 200')).toBeTruthy();
    await act(async () => { fireEvent.click(sendButton()); });
    expect(announce).toHaveBeenCalledWith({ scope: 'server', text: 'Redémarrage dans 5 minutes' });
    expect(setStatus).toHaveBeenLastCalledWith({ kind: 'success', text: 'admin.announce.sent' });
    expect(textBox().value).toBe('');
  });

  it('sends a player announcement to the picked player', async () => {
    vi.useFakeTimers();
    people.mockResolvedValue([{ kind: 'player', id: 12, name: 'Judy Alvarez', online: true }]);
    render(<AdminAnnounce page="player" setStatus={setStatus} />);
    type('Bonjour');
    expect((sendButton() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'admin.announce.target' }), { target: { value: 'Judy' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Judy Alvarez/ })); });
    await act(async () => { fireEvent.click(sendButton()); });
    expect(people).toHaveBeenCalledWith({ query: 'Judy', kinds: ['player'] });
    expect(announce).toHaveBeenCalledWith({ scope: 'player', playerId: 12, text: 'Bonjour' });
  });

  it('sends a player announcement as a warning when the type is Avertissement', async () => {
    vi.useFakeTimers();
    people.mockResolvedValue([{ kind: 'player', id: 12, name: 'Judy Alvarez', online: true }]);
    render(<AdminAnnounce page="player" setStatus={setStatus} />);
    type('Calme-toi');
    fireEvent.change(screen.getByRole('textbox', { name: 'admin.announce.target' }), { target: { value: 'Judy' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Judy Alvarez/ })); });
    const kind = screen.getByRole('group', { name: 'admin.announce.kind' });
    expect(kind.textContent).toContain('admin.announce.kindInfo');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'ui.next' })); });
    expect(kind.textContent).toContain('admin.announce.kindWarning');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(announce).toHaveBeenCalledWith({ scope: 'player', playerId: 12, text: 'Calme-toi', warning: true });
  });

  it('does not change the type when its caption is clicked', async () => {
    render(<AdminAnnounce page="player" setStatus={setStatus} />);
    const kind = screen.getByRole('group', { name: 'admin.announce.kind' });
    expect(kind.textContent).toContain('admin.announce.kindInfo');
    fireEvent.click(screen.getByText('admin.announce.kind', { selector: 'div *, div' }));
    expect(kind.textContent).toContain('admin.announce.kindInfo');
  });

  it('goes back to a plain announcement after a successful send', async () => {
    vi.useFakeTimers();
    people.mockResolvedValue([{ kind: 'player', id: 12, name: 'Judy Alvarez', online: true }]);
    render(<AdminAnnounce page="player" setStatus={setStatus} />);
    type('Calme-toi');
    fireEvent.change(screen.getByRole('textbox', { name: 'admin.announce.target' }), { target: { value: 'Judy' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Judy Alvarez/ })); });
    const kind = screen.getByRole('group', { name: 'admin.announce.kind' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'ui.next' })); });
    expect(kind.textContent).toContain('admin.announce.kindWarning');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(textBox().value).toBe('');
    expect(kind.textContent).toContain('admin.announce.kindInfo');
    type('Suite');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(announce).toHaveBeenLastCalledWith({ scope: 'player', playerId: 12, text: 'Suite' });
  });

  it('has no type chooser on the server page', () => {
    render(<AdminAnnounce page="server" setStatus={setStatus} />);
    expect(screen.queryByRole('group', { name: 'admin.announce.kind' })).toBeNull();
  });

  it('refuses to send more than 200 characters', async () => {
    render(<AdminAnnounce page="server" setStatus={setStatus} />);
    type('x'.repeat(201));
    expect(screen.getByText('201 / 200')).toBeTruthy();
    await act(async () => { fireEvent.click(sendButton()); });
    expect(announce).not.toHaveBeenCalled();
    expect(setStatus).toHaveBeenLastCalledWith({ kind: 'error', text: 'admin.refusal.invalid' });
  });

  it('shows the refusal of the server and keeps the text', async () => {
    announce.mockResolvedValue({ ok: false, reason: 'forbidden' });
    render(<AdminAnnounce page="server" setStatus={setStatus} />);
    type('Salut');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(setStatus).toHaveBeenLastCalledWith({ kind: 'error', text: 'admin.refusal.forbidden' });
    expect(textBox().value).toBe('Salut');
  });

  it('has every announcement label in fr and en', () => {
    const keys = [
      'admin.announce.target', 'admin.announce.text', 'admin.announce.send', 'admin.announce.sent',
      'admin.announce.bannerServer', 'admin.announce.bannerPlayer',
      'admin.announce.kind', 'admin.announce.kindInfo', 'admin.announce.kindWarning', 'admin.announce.bannerWarning',
    ];
    for (const key of keys) {
      expect((fr as Record<string, unknown>)[key] ?? (fr as any).ui?.[key], key).toBeTruthy();
      expect((en as Record<string, unknown>)[key] ?? (en as any).ui?.[key], key).toBeTruthy();
    }
  });
});
