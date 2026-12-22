import type { RPPlayer } from '@cyberrp/sdk/types';
import { expect, it, vi } from 'vitest';
import { createAdminTools } from '../src/admin/tools';

function setup() {
  const admin = { id: 4, accountId: 1, character: { id: 17 } } as RPPlayer;
  const recipient = { id: 6, accountId: 2, character: { id: 19 } } as RPPlayer;
  const players = new Map([[4, admin], [6, recipient]]);
  const point = { x: 10, y: 20, z: 30 };
  const time = { now: 100_000 };
  const d = {
    allowed: (id: number) => id === admin.id ? admin : undefined,
    players: () => [],
    player: (id: number) => players.get(id),
    loadedPlayers: () => [...players.values()],
    position: vi.fn(async () => point),
    dimension: vi.fn<(id: number) => number | undefined>(() => 9),
    teleport: vi.fn(() => true),
    world: vi.fn(),
    weather: vi.fn(async (_id: number, update: { weather: string }) => ({ accepted: true, active: update.weather })),
    give: vi.fn<() => Promise<true | 'inventoryFull' | 'invalid'>>(async () => true),
    adminHealed: vi.fn(),
    health: vi.fn(async () => true),
    vehiclePose: vi.fn(async () => ({ ...point, yaw: 90 })),
    vehicle: vi.fn(async () => true),
    log: vi.fn(),
    now: () => time.now,
  };
  return { admin, recipient, tools: createAdminTools(d), d, players, point, time };
}

it('runs health actions only on the loaded admin character', async () => {
  const { tools, admin, recipient, d } = setup();
  await expect(tools.execute(recipient.id, { action: 'heal' })).resolves.toEqual({ ok: false, reason: 'forbidden' });
  expect(d.health).not.toHaveBeenCalled();
  await expect(tools.execute(admin.id, { action: 'godmode' })).resolves.toEqual({ ok: true });
  expect(d.health).toHaveBeenCalledWith(admin, 'godmode');
  d.health.mockResolvedValueOnce(false);
  await expect(tools.execute(admin.id, { action: 'heal' })).resolves.toEqual({ ok: false, reason: 'gameFailed' });
  expect(d.health).toHaveBeenLastCalledWith(admin, 'heal');
});

it('gives the selected quantity only to the selected loaded character', async () => {
  const { tools, d, admin, recipient } = setup();
  const input = { action: 'give', item: 'BlackLaceV1', quantity: 3, playerId: recipient.id, characterId: recipient.character.id } as const;
  await expect(tools.execute(recipient.id, input)).resolves.toEqual({ ok: false, reason: 'forbidden' });
  await expect(tools.execute(admin.id, { ...input, characterId: 71 })).resolves.toEqual({ ok: false, reason: 'notFound' });
  await expect(tools.execute(admin.id, { ...input, quantity: 101 })).resolves.toEqual({ ok: false, reason: 'invalid' });
  await expect(tools.execute(admin.id, { ...input, item: 'unlisted' })).resolves.toEqual({ ok: false, reason: 'invalid' });
  expect(d.give).not.toHaveBeenCalled();
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: true });
  expect(d.give).toHaveBeenCalledWith(admin, recipient, 'BlackLaceV1', 3);
  d.give.mockResolvedValueOnce('inventoryFull');
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: false, reason: 'inventoryFull' });
  expect(d.log).toHaveBeenCalledTimes(1);
});

it('accepts giving the default knife to a loaded character', async () => {
  const { tools, d, admin, recipient } = setup();
  await expect(tools.execute(admin.id, {
    action: 'give', item: 'Preset_Knife_Default', quantity: 1,
    playerId: recipient.id, characterId: recipient.character.id,
  })).resolves.toEqual({ ok: true });
  expect(d.give).toHaveBeenCalledWith(admin, recipient, 'Preset_Knife_Default', 1);
});

it('joins a player in their current dimension and declines stale sessions', async () => {
  const { tools, d, admin, recipient, players, point } = setup();
  const input = { action: 'teleportPlayer', playerId: recipient.id, characterId: recipient.character.id } as const;
  d.dimension.mockReturnValueOnce(undefined);
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: false, reason: 'notFound' });
  expect(d.position).not.toHaveBeenCalled();
  d.position.mockImplementationOnce(async () => { players.delete(recipient.id); return point; });
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: false, reason: 'notFound' });
  expect(d.teleport).not.toHaveBeenCalled();
  players.set(recipient.id, recipient);
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: true });
  expect(d.teleport).toHaveBeenCalledWith(admin, point, 9);
});

it('broadcasts server changes, syncs the running time for new sessions, and targets local changes', async () => {
  const { tools, d, admin, recipient, time } = setup();
  await expect(tools.execute(admin.id, { action: 'time', scope: 'server', hours: 23, minutes: 59 })).resolves.toEqual({ ok: true });
  expect(d.world).toHaveBeenLastCalledWith(-1, { scope: 'server', clock: { at: time.now, minute: 1439 } });
  await tools.execute(admin.id, { action: 'weather', scope: 'local', weather: '24h_weather_rain' });
  expect(d.weather).toHaveBeenLastCalledWith(admin.id, { scope: 'local', weather: '24h_weather_rain' });
  expect(d.world).toHaveBeenCalledTimes(1);
  d.weather.mockResolvedValueOnce({ accepted: true, active: '24h_weather_rain' });
  await expect(tools.execute(admin.id, { action: 'weather', scope: 'server', weather: '24h_weather_fog' })).resolves.toEqual({ ok: false, reason: 'gameFailed' });
  expect(d.world).toHaveBeenCalledTimes(1);
  await tools.execute(admin.id, { action: 'weather', scope: 'server', weather: '24h_weather_sunny' });
  expect(d.world).toHaveBeenLastCalledWith(recipient.id, { scope: 'server', weather: '24h_weather_sunny' });
  time.now += 5000;
  tools.publishWorld(5);
  expect(d.world).toHaveBeenLastCalledWith(5, {
    scope: 'server', sync: true, clock: { at: time.now, minute: 0 }, weather: '24h_weather_sunny',
  });
  await tools.execute(admin.id, { action: 'reset', setting: 'weather' });
  expect(d.world).toHaveBeenLastCalledWith(admin.id, expect.objectContaining({
    scope: 'local', reset: 'weather', weather: '24h_weather_sunny',
  }));
});

it('reports coordinates only to an admin for active characters in their dimension', async () => {
  const { tools, d, admin, recipient, point } = setup();
  await expect(tools.tagPositions(recipient.id)).resolves.toBeNull();
  expect(d.position).not.toHaveBeenCalled();
  d.dimension.mockImplementation((id?: number) => id === recipient.id ? 10 : 9);
  await expect(tools.tagPositions(admin.id)).resolves.toEqual([]);
  expect(d.position).not.toHaveBeenCalled();
  d.dimension.mockReturnValue(9);
  await expect(tools.tagPositions(admin.id)).resolves.toEqual([{ id: recipient.id, position: point }]);
});

it('uses V’s live position and waits for the client confirmation before accepting an admin vehicle', async () => {
  const { tools, d, admin, point } = setup();
  const input = { action: 'vehicle', model: 'v_sport1_rayfield_caliburn_player' } as const;
  d.vehicle.mockResolvedValueOnce(false);
  const request = tools.execute(admin.id, input);
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: false, reason: 'invalid' });
  await expect(request).resolves.toEqual({ ok: false, reason: 'gameFailed' });
  expect(d.position).not.toHaveBeenCalled();
  expect(d.vehicle).toHaveBeenCalledExactlyOnceWith(admin, expect.objectContaining({ id: input.model }), { ...point, yaw: 90 });
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: true });
});

it('gives CyberRP items listed next to the game catalogue', async () => {
  const { tools, d, admin, recipient } = setup();
  const input = { action: 'give', item: 'cyberrp:cigarette', quantity: 5, playerId: recipient.id, characterId: recipient.character.id } as const;
  await expect(tools.execute(admin.id, input)).resolves.toEqual({ ok: true });
  expect(d.give).toHaveBeenCalledWith(admin, recipient, 'cyberrp:cigarette', 5);
});

it('reports only a confirmed admin heal',async()=>{
 const {tools,d}=setup();
 d.health.mockResolvedValueOnce(false);
 await tools.execute(4,{action:'heal'});
 await tools.execute(4,{action:'godmode'});
 expect(d.adminHealed).not.toHaveBeenCalled();
 await tools.execute(4,{action:'heal'});
 expect(d.adminHealed).toHaveBeenCalledExactlyOnceWith(4);
});


it('refuses to teleport to oneself with self', async () => {
  const { tools, admin } = setup();
  await expect(tools.execute(admin.id, { action: 'teleportPlayer', playerId: admin.id, characterId: admin.character.id }))
    .resolves.toEqual({ ok: false, reason: 'self' });
});

it('refuses an unknown weather with invalid', async () => {
  const { tools, d, admin } = setup();
  await expect(tools.execute(admin.id, { action: 'weather', scope: 'local', weather: 'nope' as never }))
    .resolves.toEqual({ ok: false, reason: 'invalid' });
  expect(d.weather).not.toHaveBeenCalled();
});
