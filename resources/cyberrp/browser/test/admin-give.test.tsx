// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const players = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: {} }));
vi.mock('../src/rpc/server', () => ({ server: { adminTools: { players: { call: players } } } }));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));

const { AdminToolPanel } = await import('../src/components/admin-tools');

const admin = { id: 1, nickname: 'boss', self: true, ping: 5, character: { name: 'Vincent Moreau', id: 1, accountId: 1 } };
const judy = { id: 12, nickname: 'judy99', self: false, ping: 42, character: { name: 'Judy Alvarez', id: 5, accountId: 4 } };

afterEach(cleanup);

async function recipient(target: typeof admin) {
  players.mockResolvedValue([admin, judy]);
  render(<AdminToolPanel tab="items" run={vi.fn()} busy={false} initialTarget={target} />);
  await waitFor(() => expect(screen.getByText('admin.recipient')).toBeTruthy());
  return screen.getByRole('button', { name: /admin\.recipient/ }).textContent;
}

describe('Give recipient', () => {
  it('preselects "Moi" when the admin gives to themselves', async () => {
    expect(await recipient(admin)).toContain('admin.self');
  });

  it('preselects the player when giving to someone else', async () => {
    expect(await recipient(judy as unknown as typeof admin)).toContain('Judy Alvarez');
  });
});
