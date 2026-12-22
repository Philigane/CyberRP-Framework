import { expect, it, vi } from 'vitest';
import { fixture, hash, input } from './door-fixture';
import { wireDoors } from '../src/doors';
import { createDoorsSdk } from '../src/doors/sdk';
import { doorRequest } from '../src/doors/schema';

it('validates decimal uint64 without conversion', () => {
  expect(doorRequest.parse({ hash }).hash).toBe(hash);
  for (const invalid of ['-1', '1e9', '18446744073709551616', '012', 123])
    expect(doorRequest.safeParse({ hash: invalid }).success).toBe(false);
});
it('sends personalized views on arrival and changes, reports player and SDK actors', async () => {
  const { service } = fixture();
  const send = vi.fn(),
    emit = vi.fn(),
    notify = vi.fn();
  const rpc = wireDoors({ service, ids: () => [7, 8], send, emit, notify });
  await service.assign(input);
  send.mockClear();
  rpc.sync(8);
  expect(send).toHaveBeenCalledWith(8, [expect.objectContaining({ hash, allowed: false })]);
  send.mockClear();
  await rpc.toggle(7, hash);
  expect(send).toHaveBeenCalledTimes(2);
  expect(emit).toHaveBeenCalledWith({ hash, state: 'open', by: 7 });
  expect(notify).toHaveBeenCalledWith(7, 'doors.opened', true);
  const api = createDoorsSdk(service);
  expect(api.state(hash)).toBe('open');
  await api.setState(hash, 'closed');
  expect(emit).toHaveBeenCalledWith({ hash, state: 'closed', by: null });
  await rpc.toggle(8, hash);
  expect(notify).toHaveBeenCalledWith(8, 'doors.denied', false);
});

it.each([
  ['free', 3, true],
  ['company', 3, false],
  ['faction', 1, true],
] as const)('rejects a forged toggle for %s rank %s', async (kind, rank, onDuty) => {
  const { service, player } = fixture();
  const send = vi.fn();
  const rpc = wireDoors({ service, ids: () => [7], send, emit: vi.fn(), notify: vi.fn() });
  player(7).members.push({ kind, rank, onDuty, orgId: 9 });
  await service.assign({ ...input, owner: { kind: 'organization', id: 9 }, minRank: 2 });
  send.mockClear();
  expect(await rpc.toggle(7, hash)).toEqual({ ok: false, reason: 'denied' });
  expect(service.get(hash)?.state).toBe('closed');
  expect(send).not.toHaveBeenCalled();
});
