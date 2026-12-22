import { expect, it, vi } from 'vitest';
import { fixture, hash, input } from './door-fixture';
import { createAdminDoors } from '../src/admin/doors';

it('requires world permission, assigns closed, sorts, switches and removes', async () => {
  const { service, position } = fixture();
  const log = vi.fn();
  const admin = createAdminDoors({
    service,
    caller: (id) => (id === 7 ? { accountId: 1, characterId: 7, position } : undefined),
    names: async () => new Map([[7, 'V']]),
    org: () => undefined,
    log,
  });
  const aim = { hash, position: input.position };
  const assign = {
    action: 'doors.assign' as const,
    hash,
    label: 'Bureau',
    ownerKind: 'character' as const,
    ownerId: 7,
    minRank: 0,
  };
  expect((await admin.execute(8, assign)).ok).toBe(false);
  expect((await admin.execute(7, assign)).ok).toBe(false);
  await admin.execute(7, { action: 'doors.aimed', target: aim });
  expect((await admin.execute(7, assign)).ok).toBe(true);
  expect(service.get(hash)?.state).toBe('closed');
  await service.assign({ ...input, hash: '12', position: { x: 1, y: 0, z: 0 } });
  const near = await admin.execute(7, { action: 'doors.near', radius: 8 });
  expect(near.rows?.map((r) => r.hash)).toEqual(['12', hash]);
  expect(near.rows?.[0].ownerName).toBe('V');
  await admin.execute(7, { action: 'doors.setState', hash, state: 'open' });
  expect(service.get(hash)?.state).toBe('open');
  await admin.execute(7, { action: 'doors.unassign', hash });
  expect(service.get(hash)).toBeUndefined();
  expect(log).toHaveBeenCalledTimes(7);
});

it('tells the admin why an assignment is refused and offers their own character', async () => {
  const { service, position } = fixture();
  const admin = createAdminDoors({
    service,
    caller: () => ({ accountId: 1, characterId: 17, position }),
    names: async (ids) => new Map(ids.filter((id) => id === 17).map((id) => [id, 'V'])),
    org: () => undefined,
    log: () => {},
  });
  const assign = { action: 'doors.assign' as const, hash, label: 'Bureau', ownerKind: 'character' as const, ownerId: 1, minRank: 0 };
  expect(await admin.execute(7, assign)).toEqual({ ok: false, reason: 'noTarget' });
  const aimed = await admin.execute(7, { action: 'doors.aimed', target: { hash, position: input.position } });
  expect(aimed.self).toBe(17);
  expect(await admin.execute(7, assign)).toEqual({ ok: false, reason: 'characterNotFound' });
  expect(await admin.execute(7, { ...assign, ownerKind: 'organization', ownerId: 3 })).toEqual({ ok: false, reason: 'orgNotFound' });
  expect(await admin.execute(7, { action: 'doors.unassign', hash })).toEqual({ ok: false, reason: 'notAssigned' });
});
