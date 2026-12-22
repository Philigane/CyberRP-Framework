import type { MpClient } from '@cybermp/client-types';
import type { gameObject } from '@cybermp/client-types/game';
import { EInputAction, EInputKey, gamePSMDetailedLocomotionStates } from '@cybermp/client-types/enums';
import { afterEach, expect, it, vi } from 'vitest';
import { createTppIdle, ENABLE_TPP_IDLE_WORKSPOT } from '../src/third-person-idle';
function setup(male = true) {
  vi.useFakeTimers(); vi.setSystemTime(0);
  let input: (a: EInputAction, k: EInputKey) => void = () => {};
  let inSpot = false;
  const actor = { IsDead: () => false, GetWorldPosition: () => ({ x: 0, y: 0, z: 0 }), GetWorldYaw: () => 0,
    GetVelocity: () => ({ x: 0, y: 0 }), GetPlayerStateMachineBlackboard: () => ({ GetInt: () => gamePSMDetailedLocomotionStates.Stand }) } as unknown as gameObject;
  const system = { IsActorInWorkspot: () => inSpot, StopInDevice: vi.fn(() => { inSpot = false; }),
    SendFastExitSignal: vi.fn(), SendJumpToAnimEnt: vi.fn(), PlayInDeviceSimple: vi.fn(() => { inSpot = true; }) };
  const local = { spawnObject: vi.fn(() => 42), despawnObject: vi.fn() };
  const device = { AddComponent: vi.fn(), ReassembleWithComponents: vi.fn() };
  const emote = vi.fn(() => false); const log = vi.fn();
  const mp = { local, game: { onInputKeyEvent: (fn: typeof input) => { input = fn; },
    GetMountedVehicle: () => undefined, GetAllBlackboardDefs: () => ({ PlayerStateMachine: { LocomotionDetailed: 1 } }),
    redResourceReferenceScriptToken: { GetHash: () => 1 }, entEntityID: class {}, WorkspotResourceComponent: class {}, hashes: { toResref: () => 1 },
    ScriptGameInstance: { GetWorkspotSystem: () => system, FindEntityByID: () => device,
      GetCharacterCustomizationSystem: () => ({ GetState: () => ({ IsBodyGenderMale: () => male }) }) } } } as unknown as MpClient;
  const idle = createTppIdle(mp, log, emote, true);
  const step = (ms = 0) => { vi.advanceTimersByTime(ms); idle.update(actor); };
  const enter = () => { step(); step(300); step(150); step(); };
  return { idle, system, local, emote, log, step, enter, setSpot: (v: boolean) => { inSpot = v; }, press: () => input(EInputAction.IACT_Press, EInputKey.IK_Z), release: () => input(EInputAction.IACT_Release, EInputKey.IK_Z) };
}
afterEach(() => vi.useRealTimers());
it('waits for 300 ms at rest and confirms playback with camera movement allowed', () => {
  const h = setup(); h.step(); h.step(299); expect(h.local.spawnObject).not.toHaveBeenCalled();
  h.step(1); h.step(150); h.step(); expect(h.idle.isActive()).toBe(true);
  expect(h.system.PlayInDeviceSimple).toHaveBeenCalledWith(expect.anything(), expect.anything(), true, expect.any(String));
});
it('exits on a movement key, forces release after 500ms, and respects cooldown', () => {
  const h = setup(); h.enter(); h.press();
  expect(h.system.SendFastExitSignal).toHaveBeenCalledWith(expect.anything(), undefined, false, true, false, true);
  h.release(); h.step(499); expect(h.system.StopInDevice).not.toHaveBeenCalled();
  expect(h.local.spawnObject).toHaveBeenCalledTimes(1); h.step(1); expect(h.system.StopInDevice).toHaveBeenCalledOnce();
  h.step(); h.step(300); expect(h.local.spawnObject).toHaveBeenCalledTimes(2);
});
it('restarts half a second before the clip ends and detects an ineffective jump', () => {
  const h = setup(); h.enter(); h.step(4499); expect(h.system.SendJumpToAnimEnt).not.toHaveBeenCalled();
  h.step(1); expect(h.system.SendJumpToAnimEnt).toHaveBeenCalledWith(expect.anything(), 'stand_thorton_mackinaw__2h_on_sides__01', false);
  h.setSpot(false); h.step(500); expect(h.system.PlayInDeviceSimple).toHaveBeenCalledTimes(2);
  expect(h.log).toHaveBeenCalledWith('TPP idle loop restart ok=false reason=ended');
});
it.each([false, true])('cleans up on TPP exit including pending spawn (playing=%s)', (playing) => {
  const h = setup(); if (playing) h.enter(); else { h.step(); h.step(300); }
  h.idle.stop(); expect(h.local.despawnObject).toHaveBeenCalledOnce(); expect(h.idle.isActive()).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
it('skips female rigs and active emotes', () => {
  const h = setup(false); h.enter(); expect(h.local.spawnObject).not.toHaveBeenCalled();
  expect(h.log).toHaveBeenCalledWith('TPP idle skipped body=female');
  const m = setup(); m.emote.mockReturnValue(true); m.enter(); expect(m.local.spawnObject).not.toHaveBeenCalled();
});
it('falls back to replay when the jump throws', () => {
  const h = setup(); h.enter(); h.system.SendJumpToAnimEnt.mockImplementation(() => { throw new Error('unsupported'); });
  h.step(4500); h.setSpot(false); h.step(500); expect(h.system.PlayInDeviceSimple).toHaveBeenCalledTimes(2);
});
it('is off by default while ITP provides the idle', () => {
  expect(ENABLE_TPP_IDLE_WORKSPOT).toBe(false);
  const h = setup(); const idle = createTppIdle({ game: { onInputKeyEvent: () => {} } } as unknown as MpClient, h.log, h.emote);
  idle.update({} as gameObject); expect(h.local.spawnObject).not.toHaveBeenCalled();
});
