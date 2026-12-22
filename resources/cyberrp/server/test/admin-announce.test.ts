import { expect, it, vi } from 'vitest';
import type { RPPlayer } from '@cyberrp/sdk/types';
import { createAdminAnnounce, type AdminAnnounceDeps } from '../src/admin/announce';

function setup(over: Partial<AdminAnnounceDeps> = {}) {
  const send = vi.fn();
  const log = vi.fn();
  const d: AdminAnnounceDeps = {
    allowed: () => true,
    onlinePlayers: () => [1, 2, 3],
    player: (id) => (id === 2 ? ({ id, name: 'Johnny Reyes' } as unknown as RPPlayer) : undefined),
    send,
    log,
    ...over,
  };
  return { announce: createAdminAnnounce(d), send, log };
}

it('sends a server announcement to every online player', () => {
  const { announce, send, log } = setup();
  expect(announce.announce(1, { scope: 'server', text: ' Redemarrage dans 5 min ' })).toEqual({ ok: true });
  expect(send.mock.calls).toEqual([1, 2, 3].map((id) => [id, { scope: 'server', text: 'Redemarrage dans 5 min', from: 'Serveur' }]));
  expect(log).toHaveBeenCalledOnce();
});

it('sends a player announcement to that player only', () => {
  const { announce, send } = setup();
  expect(announce.announce(1, { scope: 'player', playerId: 2, text: 'Bonjour' })).toEqual({ ok: true });
  expect(send.mock.calls).toEqual([[2, { scope: 'player', text: 'Bonjour', from: 'Serveur' }]]);
});

it('refuses an empty or too long text with invalid', () => {
  const { announce, send } = setup();
  expect(announce.announce(1, { scope: 'server', text: '  ' })).toEqual({ ok: false, reason: 'invalid' });
  expect(announce.announce(1, { scope: 'server', text: 'x'.repeat(201) })).toEqual({ ok: false, reason: 'invalid' });
  expect(announce.announce(1, { scope: 'server', text: 'x'.repeat(200) })).toEqual({ ok: true });
  expect(send).toHaveBeenCalledTimes(3);
});

it('refuses an absent player with notFound', () => {
  const { announce, send } = setup();
  expect(announce.announce(1, { scope: 'player', playerId: 9, text: 'Bonjour' })).toEqual({ ok: false, reason: 'notFound' });
  expect(send).not.toHaveBeenCalled();
});

it('refuses without the announce permission', () => {
  const { announce, send } = setup({ allowed: () => false });
  expect(announce.announce(1, { scope: 'server', text: 'Bonjour' })).toEqual({ ok: false, reason: 'forbidden' });
  expect(send).not.toHaveBeenCalled();
});

it('sends a warning to a player with warning true', () => {
  const { announce, send } = setup();
  expect(announce.announce(1, { scope: 'player', playerId: 2, text: 'Stop', warning: true })).toEqual({ ok: true });
  expect(send.mock.calls).toEqual([[2, { scope: 'player', text: 'Stop', from: 'Serveur', warning: true }]]);
});

it('sends no warning key for a plain player announcement', () => {
  const { announce, send } = setup();
  announce.announce(1, { scope: 'player', playerId: 2, text: 'Bonjour', warning: false });
  expect('warning' in (send.mock.calls[0]![1] as object)).toBe(false);
});

it('accepts both announcement shapes in the schemas', async () => {
  const { announceAction, announcementSchema } = await import('../src/rpc/admin-schemas');
  expect(announceAction.safeParse({ scope: 'player', playerId: 2, text: 'x' }).success).toBe(true);
  expect(announceAction.safeParse({ scope: 'player', playerId: 2, text: 'x', warning: true }).success).toBe(true);
  expect(announcementSchema.safeParse({ scope: 'player', text: 'x', from: 'S' }).success).toBe(true);
  expect(announcementSchema.safeParse({ scope: 'player', text: 'x', from: 'S', warning: true }).success).toBe(true);
});
