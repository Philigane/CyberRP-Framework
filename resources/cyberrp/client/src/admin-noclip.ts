import type { MpClient } from '@cybermp/client-types';
import { EInputAction, EInputKey } from '@cybermp/client-types/enums';
import type { ConfigVarInt, gameinputScriptListenerAction } from '@cybermp/client-types/game';
import { teleportTo } from './spawn';

const bindings = [
  EInputKey.IK_W, EInputKey.IK_A, EInputKey.IK_S, EInputKey.IK_D,
  EInputKey.IK_Z, EInputKey.IK_Q,
  EInputKey.IK_Space, EInputKey.IK_Shift,
];
const restrictions = ['GameplayRestriction.NoMovement', 'GameplayRestriction.NoZooming'] as const;
const protection = ['BaseStatusEffect.Invulnerable'] as const;
const speed = 45;

export function createAdminNoclip(
  mp: MpClient,
  log: (message: string, error?: unknown) => void,
  reportFailure: () => void,
) {
  const held = new Set<EInputKey>();
  let tick: ReturnType<MpClient['setTick']> | undefined;
  let lastTick = 0;
  let altitude: number | undefined;
  let yawDelta = 0;
  const applied = new Set<string>();

  function applyEffects(list: readonly string[]) {
    const player = mp.game.GetPlayer();
    if (!player) throw new Error('V indisponible');
    const effects = mp.game.ScriptGameInstance.GetStatusEffectSystem();
    const entity = player.GetEntityID();
    for (const effect of list) {
      if (effects.HasStatusEffect(entity, effect)) continue;
      effects.ApplyStatusEffect(entity, effect, player.GetRecordID(), entity);
      applied.add(effect);
    }
  }

  function removeEffects(list: readonly string[]) {
    const owned = list.filter((effect) => applied.delete(effect));
    if (!owned.length) return;
    const player = mp.game.GetPlayerObject();
    if (!player) return;
    for (const effect of owned) {
      try {
        mp.game.StatusEffectHelper.RemoveStatusEffect(player, effect, undefined);
      } catch (error) {
        log(`CyberRP: retrait de la restriction ${effect} impossible`, error);
      }
    }
  }

  function stopMovement() {
    if (tick !== undefined) mp.clearTick(tick);
    tick = undefined;
    altitude = undefined;
    yawDelta = 0;
    held.clear();
    removeEffects(restrictions);
  }

  function stop() {
    stopMovement();
    removeEffects(protection);
  }

  mp.game.onInputKeyEvent((action, key) => {
    if (tick === undefined || !bindings.includes(key)) return;
    if (action === EInputAction.IACT_Press) held.add(key);
    if (action === EInputAction.IACT_Release) held.delete(key);
  });
  mp.events.on('resourceStop', stop);
  // A teleport reapplies the puppet's heading. Fold the raw mouse turn into it,
  // as Freeroam does, so each tick carries the camera's horizontal turn forward.
  mp.game.observeBeforeRaw('PlayerPuppet', 'OnAction', (_, action: gameinputScriptListenerAction) => {
    if (tick === undefined) return;
    const input = mp.game.gameinputScriptListenerAction;
    if (mp.game.NameToString(input.GetName(action)) !== 'CameraMouseX') return;
    const value = Number(input.GetValue(action));
    const setting = mp.game.ScriptGameInstance.GetSettingsSystem()
      .GetVar('/controls/fppcameramouse', 'FPP_MouseX') as ConfigVarInt | undefined;
    const sensitivity = Number(setting?.GetValue()) / 2.9;
    if (Number.isFinite(value)) {
      yawDelta -= (value / 35) * (Number.isFinite(sensitivity) ? sensitivity : 1);
    }
  });

  function move() {
    const now = Date.now();
    const distance = Math.min((now - lastTick) / 1000, 0.1) * speed;
    lastTick = now;
    const turn = yawDelta;
    yawDelta = 0;
    try {
      const player = mp.game.GetPlayer();
      if (!player || player.GetMountedVehicle()) {
        altitude = undefined;
        held.clear();
        return;
      }
      const forward = Number(held.has(EInputKey.IK_W) || held.has(EInputKey.IK_Z))
        - Number(held.has(EInputKey.IK_S));
      const right = Number(held.has(EInputKey.IK_D))
        - Number(held.has(EInputKey.IK_A) || held.has(EInputKey.IK_Q));
      const up = Number(held.has(EInputKey.IK_Space)) - Number(held.has(EInputKey.IK_Shift));
      const camera = mp.game.ScriptGameInstance.GetCameraSystem();
      const f = camera.GetActiveCameraForward();
      const r = camera.GetActiveCameraRight();
      const p = player.GetWorldPosition();
      altitude = (altitude ?? p.z) + (f.z * forward + r.z * right + up) * distance;
      teleportTo(mp, {
        x: p.x + (f.x * forward + r.x * right) * distance,
        y: p.y + (f.y * forward + r.y * right) * distance,
        z: altitude,
      }, player.GetWorldYaw() + turn);
    } catch (error) {
      stop();
      reportFailure();
      log('CyberRP: le noclip a été arrêté', error);
    }
  }

  return {
    active:()=>tick!==undefined,
    stop,
    setProtected(enabled: boolean) {
      try {
        if (enabled) applyEffects(protection);
        else removeEffects(protection);
      } catch (error) {
        log('CyberRP: protection de l’invisibilité impossible', error);
        if (enabled) {
          stop();
          reportFailure();
        }
      }
    },
    setEnabled(enabled: boolean) {
      if (!enabled) stopMovement();
      else if (tick === undefined) {
        try {
          applyEffects(restrictions);
          lastTick = Date.now();
          tick = mp.setTick(move);
        } catch (error) {
          stop();
          reportFailure();
          log('CyberRP: activation du noclip impossible', error);
        }
      }
    },
  };
}
