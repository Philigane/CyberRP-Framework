import type { RPPlayer } from '@cyberrp/sdk/types';
import { expect, it, vi } from 'vitest';
import points from '../../shared/fast-travel-points.json';
import { createAdminTools } from '../src/admin/tools';

function setup() {
  const admin = { id: 4, accountId: 1, character: { id: 17 } } as RPPlayer;
  const teleport = vi.fn(() => true);
  const tools = createAdminTools({
    allowed: (id) => (id === 4 ? admin : undefined),
    players: () => [],
    player: () => admin,
    position: async () => ({ x: 0, y: 0, z: 0 }),
    dimension: () => 0,
    teleport,
    world: vi.fn(),
    weather: async () => ({ accepted: true, active: '' }),
    give: async () => true as const,
    health: async () => true,
    vehiclePose: async () => null,
    vehicle: async () => true,
    log: vi.fn(),
  });
  return { tools, teleport, admin };
}

it('teleports to a fast travel terminal given as ft:<id>', async () => {
  const { tools, teleport, admin } = setup();
  const tower = points.find((point) => point.id === 'cct_cpz_dataterm_02')!;
  await expect(tools.execute(4, { action: 'teleportLocation', location: 'ft:cct_cpz_dataterm_02' })).resolves.toEqual({ ok: true });
  expect(teleport).toHaveBeenCalledWith(admin, tower.position);
});

it('refuses an unknown terminal with invalid', async () => {
  const { tools, teleport } = setup();
  for (const location of ['ft:nope', 'ft:', 'ft:FastTravelPoints.cct_cpz_dataterm_02', 'cct_cpz_dataterm_02']) {
    await expect(tools.execute(4, { action: 'teleportLocation', location })).resolves.toEqual({ ok: false, reason: 'invalid' });
  }
  expect(teleport).not.toHaveBeenCalled();
});

it('needs the teleport permission', async () => {
  const { tools, teleport } = setup();
  await expect(tools.execute(5, { action: 'teleportLocation', location: 'ft:cct_cpz_dataterm_02' })).resolves.toEqual({ ok: false, reason: 'forbidden' });
  expect(teleport).not.toHaveBeenCalled();
});
