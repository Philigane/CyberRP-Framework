import type { MpClient } from '@cybermp/client-types';
import type { gameFPPCameraComponent, gameinputScriptListenerAction } from '@cybermp/client-types/game';
import { afterEach, expect, it, vi } from 'vitest';
import { createIdleOrbit } from '../src/third-person-idle-orbit';
function setup() {
  vi.useFakeTimers(); vi.setSystemTime(0);
  let active = true;
  let rotation = 0;
  let onAction: (owner: unknown, action: gameinputScriptListenerAction) => void = () => {};
  const log = vi.fn();
  const mp = { game: { observeBeforeRaw: (_: string, __: string, fn: typeof onAction) => { onAction = fn; },
    NameToString: (s: string) => s, gameinputScriptListenerAction: { GetName: () => 'CameraMouseX', GetValue: () => 35 },
    ScriptGameInstance: { GetSettingsSystem: () => ({ GetVar: () => ({ GetValue: () => 2.9 }) }) } } } as unknown as MpClient;
  const fpp = { GetLocalOrientation: () => ({ i: 0, j: 0, k: Math.sin(rotation / 2), r: Math.cos(rotation / 2) }) } as gameFPPCameraComponent;
  const orbit = createIdleOrbit(mp, log, () => active);
  return { orbit, log, read: () => orbit.read(0, fpp), mouse: () => onAction(null, {} as gameinputScriptListenerAction),
    rotate: () => { rotation = -0.1; }, release: () => { active = false; } };
}
afterEach(() => vi.useRealTimers());
it('prefers a changing FPP rotation over raw mouse deltas', () => {
  const h = setup(); h.read(); h.mouse(); h.rotate();
  expect(h.read()).toBeCloseTo(-0.1 * 180 / Math.PI);
  expect(h.log).toHaveBeenCalledWith('TPP camera yaw source=fpp');
});
it('uses mouse deltas when the FPP rotation is frozen, then returns without a snap', () => {
  const h = setup(); h.read(); h.mouse(); expect(h.read()).toBeCloseTo(-1);
  expect(h.log).toHaveBeenCalledWith('TPP camera yaw source=mouse');
  h.release(); expect(h.read()).toBeCloseTo(-1);
  vi.advanceTimersByTime(100); expect(h.read()).toBeCloseTo(0);
  h.orbit.reset(); expect(h.read()).toBe(0);
});
