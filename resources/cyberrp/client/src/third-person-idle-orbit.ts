import type { MpClient } from '@cybermp/client-types';
import type { ConfigVarInt, gameFPPCameraComponent, gameinputScriptListenerAction } from '@cybermp/client-types/game';
const difference = (a: number, b: number) => ((a - b + 540) % 360) - 180;
export function createIdleOrbit(mp: MpClient, log: (message: string) => void, active: () => boolean) {
  let delta = 0;
  let yaw: number | undefined;
  let previousFpp: number | undefined;
  let source: 'fpp' | 'mouse' | undefined;
  let last = Date.now();
  mp.game.observeBeforeRaw?.('PlayerPuppet', 'OnAction', (_, action: gameinputScriptListenerAction) => {
    if (!active()) return;
    const input = mp.game.gameinputScriptListenerAction;
    if (mp.game.NameToString(input.GetName(action)) !== 'CameraMouseX') return;
    const value = Number(input.GetValue(action));
    let sensitivity = 1;
    try {
      const setting = mp.game.ScriptGameInstance.GetSettingsSystem().GetVar('/controls/fppcameramouse', 'FPP_MouseX') as ConfigVarInt;
      const configured = Number(setting?.GetValue()) / 2.9;
      if (Number.isFinite(configured)) sensitivity = configured;
    } catch { /* Same default sensitivity as noclip. */ }
    if (Number.isFinite(value)) delta -= value / 35 * sensitivity;
  });
  return {
    reset() { delta = 0; yaw = undefined; previousFpp = undefined; source = undefined; last = Date.now(); },
    read(actorYaw: number, fpp: gameFPPCameraComponent) {
      const now = Date.now();
      const elapsed = Math.min(0.1, (now - last) / 1000); last = now;
      if (!active()) {
        delta = 0; previousFpp = undefined; source = undefined;
        // Ease back to the actor heading after release rather than snapping the orbit.
        if (yaw !== undefined) {
          const gap = difference(actorYaw, yaw);
          yaw += Math.sign(gap) * Math.min(Math.abs(gap), elapsed * 180);
          if (Math.abs(gap) < 0.1) yaw = undefined;
        }
        return yaw ?? actorYaw;
      }
      yaw ??= actorYaw;
      let fppYaw: number | undefined;
      try {
        const q = fpp.GetLocalOrientation();
        fppYaw = Math.atan2(2 * (q.r * q.k + q.i * q.j), 1 - 2 * (q.j * q.j + q.k * q.k)) * 180 / Math.PI;
        if (!Number.isFinite(fppYaw)) fppYaw = undefined;
      } catch { /* Inactive FPP component may not expose a usable rotation. */ }
      const change = fppYaw !== undefined && previousFpp !== undefined ? difference(fppYaw, previousFpp) : 0;
      if (delta && !source) {
        source = Math.abs(change) > 0.001 ? 'fpp' : 'mouse';
        log('TPP camera yaw source=' + source);
      }
      yaw += source === 'fpp' ? change : delta;
      delta = 0; previousFpp = fppYaw;
      return yaw;
    },
  };
}
