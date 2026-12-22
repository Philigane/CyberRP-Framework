import type { MpClient } from '@cybermp/client-types';
import type { EInputAction, EInputKey } from '@cybermp/client-types/enums';
import { expect, it, vi } from 'vitest';
import { createThirdPersonControls, USE_ITP_LUA } from '../src/third-person';

function setup() {
  let active = false;
  let input: (action: EInputAction, key: EInputKey) => void = () => {};
  let resourceStop = () => {};
  const camera = {
    isActive: () => active,
    start: vi.fn(async () => {
      active = true;
      return true;
    }),
    stop: vi.fn(async () => {
      active = false;
      return true;
    }),
  };
  const canUse = vi.fn(() => true);
  const log = vi.fn();
  const mp = {
    game: {
      GetPlayerObject: () => ({}),
      onInputKeyEvent: (fn: typeof input) => {
        input = fn;
      },
    },
    events: {
      on: (_: string, fn: () => void) => {
        resourceStop = fn;
      },
    },
  } as unknown as MpClient;
  const controls = createThirdPersonControls(mp, camera, canUse, log, false);
  return {
    controls,
    camera,
    canUse,
    log,
    press: (action: EInputAction, key: EInputKey) => input(action, key),
    resourceStop: () => resourceStop(),
  };
}

it('refuses unknown or disabled server permission without changing the camera', async () => {
  const h = setup();
  expect(await h.controls.toggle()).toBe(false);
  h.controls.setAllowed(false);
  expect(await h.controls.toggle()).toBe(false);
  expect(h.camera.start).not.toHaveBeenCalled();
  expect(h.log).toHaveBeenCalledWith(
    expect.stringContaining('refused: server permission'),
  );
});

it('toggles through the registry handler', async () => {
  const h = setup();
  h.controls.setAllowed(true);
  h.controls.press();
  await Promise.resolve();
  expect(h.camera.start).toHaveBeenCalledOnce();
  h.controls.press();
  await Promise.resolve();
  expect(h.camera.stop).toHaveBeenCalledOnce();
});

it('returns to FPP when permission is revoked, and does not reenter on grant', async () => {
  const h = setup();
  h.controls.setAllowed(true);
  await h.controls.toggle();
  h.controls.setAllowed(false);
  expect(h.camera.stop).toHaveBeenCalledOnce();
  h.controls.setAllowed(true);
  expect(h.camera.start).toHaveBeenCalledOnce();
});

it.each([
  'key',
  'revoked',
  'character exit',
  'resourceStop',
])('cancels pending activation on %s', async (reason) => {
  const h = setup();
  let finish: (value: boolean) => void = () => {};
  h.camera.start.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  h.controls.setAllowed(true);
  const started = h.controls.toggle();
  if (reason === 'key') await h.controls.toggle();
  else if (reason === 'revoked') h.controls.setAllowed(false);
  else if (reason === 'resourceStop') h.resourceStop();
  else await h.controls.stop(reason);
  finish(true);
  expect(await started).toBe(false);
  expect(h.camera.stop).toHaveBeenCalledOnce();
});

it('refuses activation outside gameplay but always allows returning to FPP', async () => {
  const h = setup();
  h.controls.setAllowed(true);
  h.canUse.mockReturnValue(false);
  expect(await h.controls.toggle()).toBe(false);
  h.canUse.mockReturnValue(true);
  await h.controls.toggle();
  h.canUse.mockReturnValue(false);
  await h.controls.toggle();
  expect(h.camera.isActive()).toBe(false);
});

it('can reactivate after the camera itself stopped on death or vehicle entry', async () => {
  const h = setup();
  h.controls.setAllowed(true);
  await h.controls.toggle();
  await h.camera.stop();
  expect(await h.controls.toggle()).toBe(true);
  expect(h.camera.start).toHaveBeenCalledTimes(2);
});
it('forwards guarded camera press and release to Lua without another listener', () => {
  expect(USE_ITP_LUA).toBe(true);
  const camera = {
    isActive: () => false,
    start: vi.fn(async () => true),
    stop: vi.fn(async () => true),
  };
  const listen = vi.fn(),
    emit = vi.fn();
  const mp = {
    game: { GetPlayerObject: () => ({}), onInputKeyEvent: listen },
    events: { on: () => {}, emit },
  } as unknown as MpClient;
  const controls = createThirdPersonControls(mp, camera, () => true, vi.fn());
  controls.setAllowed(true);
  controls.press();
  controls.release();
  expect(listen).not.toHaveBeenCalled();
  expect(emit.mock.calls).toEqual([
    ['cyberrp:camera-toggle', true],
    ['cyberrp:camera-toggle', false],
  ]);
  expect(camera.start).not.toHaveBeenCalled();
});
