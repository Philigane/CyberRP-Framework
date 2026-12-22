import type { MpClient } from '@cybermp/client-types';
import { EInputAction, EInputKey, gamePSMDetailedLocomotionStates } from '@cybermp/client-types/enums';
import type { gameObject, PlayerPuppet } from '@cybermp/client-types/game';
import { getWorkspot } from '../../shared/emotes';
import { CAMERA_SKIN } from './entry-scene';
import { assembleWorkspot, componentName } from './workspots';

// Lot 4.1p: off while Immersive Third Person's own idle animations are used.
export const ENABLE_TPP_IDLE_WORKSPOT = false;
const entry = getWorkspot('workspot-155988c1')!;
const clip = 'stand_thorton_mackinaw__2h_on_sides__01';
const keys = [EInputKey.IK_W, EInputKey.IK_A, EInputKey.IK_S, EInputKey.IK_D,
  EInputKey.IK_Z, EInputKey.IK_Q, EInputKey.IK_Space, EInputKey.IK_C,
  EInputKey.IK_Ctrl, EInputKey.IK_Shift];
type Playback = { object: number; actor: gameObject; device?: gameObject; phase: 'spawn' | 'assemble' | 'confirm' | 'play' | 'exit'; deadline: number; restart: number; verify: number; fallback: boolean; requested: boolean };

export function createTppIdle(mp: MpClient, log: (message: string, error?: unknown) => void, emotePlaying: () => boolean, enabled = ENABLE_TPP_IDLE_WORKSPOT) {
  let active: Playback | undefined;
  let resting: number | undefined;
  let blockedUntil = 0;
  let femaleLogged = false;
  const held = new Set<EInputKey>();
  const system = () => mp.game.ScriptGameInstance.GetWorkspotSystem();
  function dispose() {
    const old = active;
    active = undefined;
    if (!old) return;
    try { if (old.requested) system().StopInDevice(old.actor); }
    catch (error) { log('TPP idle stop failed', error); }
    try { mp.local.despawnObject(old.object); }
    catch (error) { log('TPP idle support removal failed', error); }
  }
  function exit(reason: string, immediate = false) {
    resting = undefined;
    blockedUntil = Date.now() + 500;
    if (!active) return;
    if (active.phase !== 'exit') {
      log('TPP idle exit reason=' + reason);
      try { if (active.requested) system().SendFastExitSignal(active.actor, undefined, false, true, false, true); }
      catch (error) { log('TPP idle fast exit failed', error); }
      active.phase = 'exit';
      active.deadline = Date.now() + 500;
    }
    if (immediate || !active.requested) dispose();
  }
  mp.game.onInputKeyEvent((action, key) => {
    if (!keys.includes(key)) return;
    if (action === EInputAction.IACT_Release) held.delete(key);
    if (action === EInputAction.IACT_Press) { held.add(key); exit('key'); }
  });
  function update(actor: gameObject) {
    if (!enabled) return;
    const now = Date.now();
    try {
      if (actor.IsDead() || mp.game.GetMountedVehicle(actor)) { exit('context', true); return; }
      if (active?.phase === 'exit') {
        if (!system().IsActorInWorkspot(actor)) { active.requested = false; dispose(); }
        else if (now >= active.deadline) dispose();
        return;
      }
      const player = actor as unknown as PlayerPuppet;
      const velocity = player.GetVelocity();
      const speed = Math.hypot(velocity.x, velocity.y);
      const stand = Number(player.GetPlayerStateMachineBlackboard().GetInt(mp.game.GetAllBlackboardDefs().PlayerStateMachine.LocomotionDetailed)) === gamePSMDetailedLocomotionStates.Stand;
      if (emotePlaying() || held.size || speed >= 0.1 || (!active && !stand)) {
        exit(emotePlaying() ? 'emote' : held.size ? 'key' : speed >= 0.1 ? 'speed' : 'stance'); return;
      }
      if (!active) {
        if (now < blockedUntil || system().IsActorInWorkspot(actor)) { resting = undefined; return; }
        if (!mp.game.ScriptGameInstance.GetCharacterCustomizationSystem().GetState().IsBodyGenderMale()) {
          if (!femaleLogged) log('TPP idle skipped body=female');
          femaleLogged = true; return;
        }
        resting ??= now;
        if (now - resting < 300) return;
        const p = actor.GetWorldPosition();
        const object = mp.local.spawnObject(mp.game.redResourceReferenceScriptToken.GetHash(CAMERA_SKIN), 0, p.x, p.y, p.z, 0, 0, actor.GetWorldYaw(), false);
        if (!object) { exit('spawn-refused'); return; }
        active = { object, actor, phase: 'spawn', deadline: now + 1300, restart: 0, verify: 0, fallback: false, requested: false };
      }
      const a = active;
      if (a.phase === 'spawn') {
        const id = Object.assign(new mp.game.entEntityID(), { hash: a.object });
        const device = mp.game.ScriptGameInstance.FindEntityByID(id) as gameObject | undefined;
        if (!device) { if (now >= a.deadline) exit('spawn-timeout', true); return; }
        assembleWorkspot(mp, device, entry.workspot);
        a.device = device; a.phase = 'assemble'; a.deadline = now + 150;
      } else if (a.phase === 'assemble' && now >= a.deadline) {
        if (system().IsActorInWorkspot(actor)) { exit('other-workspot', true); return; }
        a.requested = true;
        system().PlayInDeviceSimple(a.device!, actor, true, componentName);
        a.phase = 'confirm'; a.deadline = now + 950;
      } else if (a.phase === 'confirm') {
        if (system().IsActorInWorkspot(actor)) {
          a.phase = 'play'; a.restart = now + entry.seconds * 1000 - 500;
          log('TPP idle enter');
        } else if (now >= a.deadline) exit('play-timeout', true);
      } else if (a.phase === 'play') {
        if (!system().IsActorInWorkspot(actor)) {
          if (a.verify) log('TPP idle loop restart ok=false reason=ended');
          a.fallback = true; a.verify = 0;
          system().PlayInDeviceSimple(a.device!, actor, true, componentName);
          a.phase = 'confirm'; a.deadline = now + 950;
        } else if (a.verify && now >= a.verify) {
          // Surviving the original clip end is observable, but not proof of visual continuity.
          log('TPP idle loop restart ok=true evidence=workspot-survived-clip-end'); a.verify = 0;
        } else if (!a.fallback && now >= a.restart) {
          try {
            system().SendJumpToAnimEnt(actor, clip, false);
            log('TPP idle loop restart ok=pending');
            a.verify = now + 750; a.restart = now + entry.seconds * 1000 - 500;
          } catch (error) {
            a.fallback = true; log('TPP idle loop restart ok=false reason=throw fallback=replay', error);
          }
        }
      }
    } catch (error) { log('TPP idle failed', error); exit('error', true); }
  }
  return { update, stop: () => { if (active) exit('tpp-off', true); resting = undefined; held.clear(); femaleLogged = false; }, isActive: () => !!active?.requested };
}

