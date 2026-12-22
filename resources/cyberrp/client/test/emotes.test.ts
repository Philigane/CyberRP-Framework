import type { MpClient } from '@cybermp/client-types';
import { expect, it, vi } from 'vitest';
import { getWorkspot, loopWorkspotPath } from '../../shared/emotes';
import { createEmotePlayer } from '../src/emotes';

function setup() {
  const actor = { IsDead: () => false, GetWorldPosition: () => ({ x: 0, y: 0, z: 0 }), GetWorldYaw: () => 0 };
  const spawnObject = vi.fn(() => 0);
  const mp = {
    network: { getLocalPlayerId: () => 10, getPlayerGameId: () => 200 },
    events: { on: vi.fn() },
    local: { spawnObject, despawnObject: vi.fn() },
    game: {
      GetPlayerObject: () => actor,
      GetMountedVehicle: () => undefined,
      entEntityID: class {},
      redResourceReferenceScriptToken: { GetHash: () => 1 },
      ScriptGameInstance: {
        FindEntityByID: () => actor,
        GetWorkspotSystem: () => ({ IsActorInWorkspot: () => false, StopInDevice: vi.fn(), SendFastExitSignal: vi.fn() }),
      },
    },
  } as unknown as MpClient;
  return { player: createEmotePlayer(mp, vi.fn()), spawnObject };
}

it('refuses the removed reload and surprise reactions', () => {
  const { player, spawnObject } = setup();
  expect(player.select('reload')).toBe(false);
  expect(player.select('surprise')).toBe(false);
  expect(spawnObject).not.toHaveBeenCalled();
});

it('unknown remote emote is ignored', () => {
  const { player, spawnObject } = setup();
  expect(() => player.update({ playerId: 2, emote: 'surprise' })).not.toThrow();
  expect(() => player.update({ playerId: 2, emote: 'workspot-00000000' })).not.toThrow();
  expect(spawnObject).not.toHaveBeenCalled();
});

it('stopping with no emote playing does nothing', () => {
  const { player } = setup();
  expect(player.select(null)).toBe(true);
  expect(player.isPlaying()).toBe(false);
});

it('a looping emote plays its looping copy, a single one the game workspot', async () => {
  vi.useFakeTimers();
  let entered = false;
  const toResref = vi.fn(() => '1');
  const device = { AddComponent: vi.fn(), ReassembleWithComponents: vi.fn() };
  const actor = { IsDead: () => false, GetWorldPosition: () => ({ x: 0, y: 0, z: 0 }), GetWorldYaw: () => 0 };
  const mp = {
    network: { getLocalPlayerId: () => 10, getPlayerGameId: () => 200 },
    events: { on: vi.fn() },
    local: { spawnObject: () => 5, despawnObject: vi.fn() },
    game: {
      GetPlayerObject: () => actor,
      GetMountedVehicle: () => undefined,
      entEntityID: class {},
      WorkspotResourceComponent: class {},
      hashes: { toResref },
      redResourceReferenceScriptToken: { GetHash: () => 1 },
      ScriptGameInstance: {
        FindEntityByID: () => device,
        GetWorkspotSystem: () => ({
          IsActorInWorkspot: () => entered,
          PlayInDeviceSimple: () => { entered = true; },
          StopInDevice: () => { entered = false; },
          SendFastExitSignal: vi.fn(),
        }),
      },
    },
  } as unknown as MpClient;
  const player = createEmotePlayer(mp, vi.fn());
  expect(getWorkspot('dance')?.loops).toBe(true);
  const looping = player.select('dance', true);
  await vi.advanceTimersByTimeAsync(300);
  await expect(looping).resolves.toBe(true);
  expect(toResref).toHaveBeenLastCalledWith(loopWorkspotPath('dance'));
  player.select(null);
  const single = player.select('dance', false);
  await vi.advanceTimersByTimeAsync(300);
  await expect(single).resolves.toBe(true);
  expect(toResref).toHaveBeenLastCalledWith(getWorkspot('dance')!.workspot);
  vi.useRealTimers();
});
it.each(['eat', 'drink'] as const)('plays %s on local and remote actors and releases on stop or natural end', async kind => {
  vi.useFakeTimers();
  try {
    const local = { IsDead: () => false, GetWorldPosition: () => ({ x: 0, y: 0, z: 0 }), GetWorldYaw: () => 0 };
    const remote = { ...local };
    const device = { AddComponent: vi.fn(), ReassembleWithComponents: vi.fn() };
    const entered = new Set<object>();
    const system = {
      IsActorInWorkspot: (actor: object) => entered.has(actor),
      PlayInDeviceSimple: (_device: object, actor: object) => entered.add(actor),
      StopInDevice: (actor: object) => entered.delete(actor),
      SendJumpToTagCommandEnt: vi.fn(),
    };
    const mp = {
      network: { getLocalPlayerId: () => 1, getPlayerGameId: () => 200 },
      events: { on: vi.fn() }, local: { spawnObject: () => 5, despawnObject: vi.fn() },
      game: {
        GetPlayerObject: () => local, GetMountedVehicle: () => undefined, entEntityID: class {},
        WorkspotResourceComponent: class {}, hashes: { toResref: () => '1' },
        redResourceReferenceScriptToken: { GetHash: () => 1 },
        ScriptGameInstance: { FindEntityByID: ({ hash }: { hash: number }) => hash === 200 ? remote : device,
          GetWorkspotSystem: () => system },
      },
    } as unknown as MpClient;
    const a = { hold: vi.fn(), drop: vi.fn() }, b = { hold: vi.fn(), drop: vi.fn() };
    const interaction = vi.fn();
    const enabled = vi.fn(() => true);
    const player = createEmotePlayer(mp, vi.fn(), undefined, id => id === 1 ? a : b, { interaction, enabled });
    const emote = 'cyberrp:' + kind;
    enabled.mockReturnValueOnce(false);
    expect(await player.select(emote)).toBe(false);
    const pending = player.select(emote);
    player.update({ playerId: 2, emote });
    await vi.advanceTimersByTimeAsync(150 + 499);
    expect(await pending).toBe(true);
    expect(a.hold).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    for (const props of [a, b]) {
      if (kind === 'eat') expect(props.hold).toHaveBeenCalledWith('Items.crowd_burger_half_large', 'AttachmentSlots.WeaponRight');
      else expect(props.hold).toHaveBeenCalledWith('Items.crowd_bottle_e_beer', 'AttachmentSlots.WeaponLeft');
    }
    await vi.advanceTimersByTimeAsync(1499);
    expect(system.SendJumpToTagCommandEnt).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    if (kind === 'eat') {
      expect(system.SendJumpToTagCommandEnt).toHaveBeenCalledWith(local, 'bite', true);
      expect(system.SendJumpToTagCommandEnt).toHaveBeenCalledWith(remote, 'bite', true);
    } else expect(system.SendJumpToTagCommandEnt).not.toHaveBeenCalled();
    player.select(null);
    expect(a.drop).toHaveBeenCalledOnce();
    entered.delete(remote);
    await vi.advanceTimersByTimeAsync(250);
    expect(b.drop).toHaveBeenCalledOnce();
    expect(interaction.mock.calls).toEqual([[true], [false]]);
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});
