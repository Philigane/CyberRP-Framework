import type { RPPlayer } from '@cyberrp/sdk/types';
import { expect, it, vi } from 'vitest';
import type { AdminPlace } from '../../shared/admin-tools';
import { createAdminPlaces, placesRepo, type AdminPlacesDeps, type PlacesRepo } from '../src/admin/places';
import { createAdminTools } from '../src/admin/tools';
import { coreMigrations } from '../src/db/migrations';

const here = { x: -1200.5, y: 1500.25, z: 18 };

function memoryRepo(): PlacesRepo {
  const rows: (AdminPlace & { accountId: number })[] = [];
  let next = 1;
  return {
    async list() { return rows.map(({ accountId: _, ...place }) => place).sort((a, b) => a.name.localeCompare(b.name)); },
    async find(id) { const row = rows.find((r) => r.id === id); return row && { ...row.position }; },
    async insert(name, position, author, accountId) { rows.push({ id: next, name, position, author, accountId }); return next++; },
    async remove(id) { const i = rows.findIndex((r) => r.id === id); if (i < 0) return false; rows.splice(i, 1); return true; },
  };
}

function setup(over: Partial<AdminPlacesDeps> = {}) {
  const admins = new Map([
    [4, { id: 4, accountId: 1, name: 'Judy Alvarez', character: { id: 17 } } as RPPlayer],
    [6, { id: 6, accountId: 2, name: 'Panam Palmer', character: { id: 19 } } as RPPlayer],
  ]);
  const repo = memoryRepo();
  const d: AdminPlacesDeps = {
    allowed: (id) => admins.get(id),
    position: vi.fn(async () => here),
    repo,
    log: vi.fn(),
    ...over,
  };
  return { places: createAdminPlaces(d), d, repo, admins };
}

it('declares the admin_places migration as version 12', () => {
  const migration = coreMigrations.find((m) => m.version === 12);
  expect(migration?.name).toBe('admin_places');
  expect(migration?.sql).toContain('CREATE TABLE IF NOT EXISTS admin_places (');
});

it('refuses every action without the teleport permission', async () => {
  const { places } = setup({ allowed: () => undefined });
  await expect(places.places(4, { action: 'list' })).resolves.toEqual({ ok: false, reason: 'forbidden' });
  await expect(places.places(4, { action: 'save', name: 'Afterlife' })).resolves.toEqual({ ok: false, reason: 'forbidden' });
  await expect(places.places(4, { action: 'remove', id: 1 })).resolves.toEqual({ ok: false, reason: 'forbidden' });
});

it('refuses an empty or too long name with invalid', async () => {
  const { places } = setup();
  await expect(places.places(4, { action: 'save', name: '   ' })).resolves.toEqual({ ok: false, reason: 'invalid' });
  await expect(places.places(4, { action: 'save', name: 'x'.repeat(49) })).resolves.toEqual({ ok: false, reason: 'invalid' });
  await expect(places.places(4, { action: 'save', name: ` ${'x'.repeat(48)} ` })).resolves.toMatchObject({ ok: true });
});

it('saves the server position of the admin and lists it with its author', async () => {
  const { places, d } = setup();
  const saved = await places.places(4, { action: 'save', name: '  Afterlife ' });
  expect(d.position).toHaveBeenCalledOnce();
  expect(saved).toEqual({ ok: true, places: [{ id: 1, name: 'Afterlife', position: here, author: 'Judy Alvarez' }] });
  await expect(places.places(6, { action: 'list' })).resolves.toEqual(saved);
});

it('refuses to save when the server does not know a playable position', async () => {
  const { places, repo } = setup({ position: async () => undefined });
  await expect(places.places(4, { action: 'save', name: 'Nowhere' })).resolves.toEqual({ ok: false, reason: 'gameFailed' });
  const bad = setup({ position: async () => ({ x: Number.NaN, y: 0, z: 0 }) });
  await expect(bad.places.places(4, { action: 'save', name: 'Nowhere' })).resolves.toEqual({ ok: false, reason: 'gameFailed' });
  await expect(repo.list()).resolves.toEqual([]);
});

it('removes a place and refuses an unknown id with notFound', async () => {
  const { places } = setup();
  await places.places(4, { action: 'save', name: 'Afterlife' });
  await expect(places.places(6, { action: 'remove', id: 1 })).resolves.toEqual({ ok: true, places: [] });
  await expect(places.places(6, { action: 'remove', id: 1 })).resolves.toEqual({ ok: false, reason: 'notFound' });
});

it('teleports to a saved place and refuses a removed one with notFound', async () => {
  const { places } = setup();
  const admin = { id: 4, accountId: 1, character: { id: 17 } } as RPPlayer;
  const teleport = vi.fn(() => true);
  const tools = createAdminTools({
    allowed: (id) => (id === 4 ? admin : undefined),
    players: () => [],
    player: () => admin,
    position: async () => here,
    dimension: () => 0,
    teleport,
    world: vi.fn(),
    weather: async () => ({ accepted: true, active: '' }),
    give: async () => true as const,
    health: async () => true,
    vehiclePose: async () => null,
    vehicle: async () => true,
    log: vi.fn(),
    place: (id) => places.find(id),
  });
  await places.places(4, { action: 'save', name: 'Afterlife' });
  await expect(tools.execute(4, { action: 'teleportLocation', location: 'place:1' })).resolves.toEqual({ ok: true });
  expect(teleport).toHaveBeenCalledWith(admin, here);
  await places.places(4, { action: 'remove', id: 1 });
  await expect(tools.execute(4, { action: 'teleportLocation', location: 'place:1' })).resolves.toEqual({ ok: false, reason: 'notFound' });
  expect(teleport).toHaveBeenCalledOnce();
});

it('reads and writes the admin_places table', async () => {
  const db = {
    query: vi.fn(async () => [{ id: 3, name: 'Afterlife', x: 1, y: 2, z: 3, author: 'Judy Alvarez' }]),
    execute: vi.fn(async () => ({ affectedRows: 1, insertId: 3 })),
    transaction: vi.fn(),
  };
  const repo = placesRepo(db as never);
  await expect(repo.list()).resolves.toEqual([{ id: 3, name: 'Afterlife', position: { x: 1, y: 2, z: 3 }, author: 'Judy Alvarez' }]);
  await expect(repo.find(3)).resolves.toEqual({ x: 1, y: 2, z: 3 });
  await expect(repo.insert('Afterlife', { x: 1, y: 2, z: 3 }, 'Judy Alvarez', 1)).resolves.toBe(3);
  expect(db.execute).toHaveBeenLastCalledWith(expect.stringContaining('INSERT INTO admin_places'), ['Afterlife', 1, 2, 3, 'Judy Alvarez', 1]);
  await expect(repo.remove(3)).resolves.toBe(true);
});
