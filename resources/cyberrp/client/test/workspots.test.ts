import type { MpClient } from '@cybermp/client-types';
import type { gameObject } from '@cybermp/client-types/game';
import { afterEach, expect, it, vi } from 'vitest';
import { getWorkspot } from '../../shared/emotes';
import { createWorkspotPlayback } from '../src/workspots';

const entry = getWorkspot('dance')!;

function setup(accept: boolean) {
  const actor = {
    GetWorldPosition: () => ({ x: 1, y: 2, z: 3 }),
    GetWorldYaw: () => 45,
  } as unknown as gameObject;
  let entered = false;
  const device = { AddComponent: vi.fn(), ReassembleWithComponents: vi.fn() };
  const workspot = {
    IsActorInWorkspot: () => entered,
    PlayInDeviceSimple: vi.fn(() => { entered = accept; }),
    StopInDevice: vi.fn(() => { entered = false; }),
    SendFastExitSignal: vi.fn(),
    SendForwardSignal: vi.fn(),
    SendJumpToTagCommandEnt: vi.fn(),
  };
  const despawnObject = vi.fn();
  const mp = {
    local: { spawnObject: vi.fn(() => 98), despawnObject },
    game: {
      hashes: { toResref: () => '473839' },
      redResourceReferenceScriptToken: { GetHash: () => 78 },
      WorkspotResourceComponent: class {},
      entEntityID: class {},
      ScriptGameInstance: { FindEntityByID: () => device, GetWorkspotSystem: () => workspot },
    },
  } as unknown as MpClient;
  return {
    mp, actor, playback: createWorkspotPlayback(mp, vi.fn()), device, workspot, despawnObject,
    leave: () => { entered = false; },
  };
}

afterEach(() => vi.useRealTimers());

it('uses the named component from the catalogue and confirms native playback before succeeding', async () => {
  vi.useFakeTimers();
  const { actor, playback, device, workspot, despawnObject } = setup(true);
  const result = playback.start(1, actor, entry, false);
  expect(device.AddComponent).toHaveBeenCalledWith(expect.objectContaining({
    name: 'arcadeMinigamePlayerWorkspot', workspotResource: 473839n,
  }));
  await vi.advanceTimersByTimeAsync(150);
  await expect(result).resolves.toBe(true);
  expect(workspot.PlayInDeviceSimple).toHaveBeenCalledExactlyOnceWith(device, actor, true, 'arcadeMinigamePlayerWorkspot');
  playback.stop(1);
  // StopInDevice alone takes V out at once; a fast exit signal would play the long exit clip.
  expect(workspot.StopInDevice).toHaveBeenCalledExactlyOnceWith(actor);
  expect(workspot.SendFastExitSignal).not.toHaveBeenCalled();
  expect(despawnObject).toHaveBeenCalledExactlyOnceWith(98);
});

it('a throwing StopInDevice still despawns the support', async () => {
  vi.useFakeTimers();
  const { actor, playback, workspot, despawnObject } = setup(true);
  workspot.StopInDevice.mockImplementation(() => { throw new Error('not in a workspot'); });
  const result = playback.start(1, actor, entry, false);
  await vi.advanceTimersByTimeAsync(150);
  await expect(result).resolves.toBe(true);
  expect(() => playback.stop(1)).not.toThrow();
  expect(despawnObject).toHaveBeenCalledExactlyOnceWith(98);
});

it('cleans up the support if the game never enters the workspot', async () => {
  vi.useFakeTimers();
  const { actor, playback, despawnObject } = setup(false);
  const result = playback.start(1, actor, entry, false);
  await vi.advanceTimersByTimeAsync(1100);
  await expect(result).resolves.toBe(false);
  expect(despawnObject).toHaveBeenCalledExactlyOnceWith(98);
});

it('restarts a finished workspot when looping and never restarts after stop', async () => {
  vi.useFakeTimers();
  const { actor, playback, workspot, despawnObject, leave } = setup(true);
  const result = playback.start(1, actor, { ...entry, seconds: 1 }, true);
  await vi.advanceTimersByTimeAsync(150);
  await expect(result).resolves.toBe(true);
  await vi.advanceTimersByTimeAsync(1500);
  expect(playback.isPlaying(1)).toBe(true);
  leave();
  await vi.advanceTimersByTimeAsync(250);
  expect(workspot.PlayInDeviceSimple).toHaveBeenCalledTimes(2);
  playback.stop(1);
  leave();
  await vi.advanceTimersByTimeAsync(2000);
  expect(workspot.PlayInDeviceSimple).toHaveBeenCalledTimes(2);
  expect(despawnObject).toHaveBeenCalledOnce();
});

const place = { kind: 'bench' as const, x: 8, y: 9, z: 10, yaw: 90 };
it('places the support and slides natively, then exits without an immediate stop', async () => {
  vi.useFakeTimers();
  const { mp, actor, playback, workspot, leave, despawnObject } = setup(true);
  const result = playback.start(1, actor, entry, false, false, place);
  await vi.advanceTimersByTimeAsync(150);
  expect(await result).toBe(true);
  expect(mp.local.spawnObject).toHaveBeenCalledWith(78, 0, 8, 9, 10, 0, 0, 90, false);
  expect(workspot.PlayInDeviceSimple).toHaveBeenCalledWith(expect.anything(), actor, false, 'arcadeMinigamePlayerWorkspot', '', '', 1, 1);
  playback.jump(1, 'smoke');
  playback.jump(1, 'exit', true);
  expect(workspot.SendJumpToTagCommandEnt.mock.calls).toEqual([[actor, 'smoke', false], [actor, 'exit', true]]);
  playback.exit(1); playback.exit(1);
  expect(workspot.SendForwardSignal).toHaveBeenCalledExactlyOnceWith(actor);
  expect(despawnObject).not.toHaveBeenCalled();
  leave(); await vi.advanceTimersByTimeAsync(250);
  expect(despawnObject).toHaveBeenCalledOnce();
  expect(workspot.StopInDevice).not.toHaveBeenCalled();
});
it('cancels assembly on early exit and forces an exit after six seconds', async () => {
  vi.useFakeTimers();
  const { actor, playback, workspot, despawnObject } = setup(true);
  const first = playback.start(1, actor, entry, false, false, place);
  playback.exit(1);
  await vi.advanceTimersByTimeAsync(150);
  expect(await first).toBe(false);
  expect(workspot.PlayInDeviceSimple).not.toHaveBeenCalled();
  const second = playback.start(1, actor, entry, false, false, place);
  await vi.advanceTimersByTimeAsync(150); await second;
  playback.exit(1);
  await vi.advanceTimersByTimeAsync(6000);
  expect(workspot.StopInDevice).toHaveBeenCalledOnce();
  expect(despawnObject).toHaveBeenCalledTimes(2);
});
it.each(['dead', 'vehicle'])('immediately stops a place on %s', async reason => {
  vi.useFakeTimers();
  const { mp, actor, playback, workspot } = setup(true);
  const result = playback.start(1, actor, entry, false, false, place);
  await vi.advanceTimersByTimeAsync(150); await result;
  if (reason === 'dead') actor.IsDead = () => true;
  else mp.game.GetMountedVehicle = (() => ({})) as never;
  await vi.advanceTimersByTimeAsync(250);
  expect(workspot.StopInDevice).toHaveBeenCalledExactlyOnceWith(actor);
});

it('monitors a tagged smoking exit without a forward signal or immediate stop', async () => {
  vi.useFakeTimers();
  const { actor, playback, workspot, leave, despawnObject } = setup(true);
  const result = playback.start(1, actor, entry, false, false, place);
  await vi.advanceTimersByTimeAsync(150); await result;
  playback.jump(1, 'exit', true);
  playback.exit(1, 'exit');
  expect(workspot.SendForwardSignal).not.toHaveBeenCalled();
  expect(workspot.StopInDevice).not.toHaveBeenCalled();
  leave(); await vi.advanceTimersByTimeAsync(250);
  expect(despawnObject).toHaveBeenCalledOnce();
  expect(workspot.StopInDevice).not.toHaveBeenCalled();
});

it('plays the copy with NPC skeletons on a remote player, whose puppet is an NPC', async () => {
  // CyberMP shows other players as NPC puppets: the player-only workspot never becomes active on them.
  vi.useFakeTimers();
  const paths: string[] = [];
  for (const isPlayer of [false, true]) {
    const { mp, actor, playback } = setup(true);
    (mp.game.hashes as { toResref: (path: string) => string }).toResref = (path) => { paths.push(path); return '1'; };
    Object.assign(actor, { IsPlayer: () => isPlayer });
    const result = playback.start(1, actor, entry, false);
    await vi.advanceTimersByTimeAsync(150);
    await expect(result).resolves.toBe(true);
    playback.stop(1);
  }
  expect(paths).toEqual(['cyberrp\\remote\\' + entry.workspot.toLowerCase(), entry.workspot]);
});

it('keeps the original workspot on a remote player when no copy was built for it', async () => {
  vi.useFakeTimers();
  const { mp, actor, playback } = setup(true);
  const paths: string[] = [];
  (mp.game.hashes as { toResref: (path: string) => string }).toResref = (path) => { paths.push(path); return '1'; };
  Object.assign(actor, { IsPlayer: () => false });
  const result = playback.start(1, actor, { ...entry, workspot: 'ep1\\workspots\\not_built.workspot' }, false);
  await vi.advanceTimersByTimeAsync(150);
  await expect(result).resolves.toBe(true);
  expect(paths).toEqual(['ep1\\workspots\\not_built.workspot']);
});
