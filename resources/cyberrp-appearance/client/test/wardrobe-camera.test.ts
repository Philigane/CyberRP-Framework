import { describe, expect, it, vi } from 'vitest';
import {
  createWardrobeCamera,
  CAMERA_DISTANCE,
  CAMERA_MAX_DISTANCE,
  CAMERA_MIN_DISTANCE,
  cameraFocusForArea,
  cameraPose,
  clampDistance,
  createCameraPose,
  HEAD_DISTANCE,
} from '../src/game/wardrobe-camera';

describe('cameraPose', () => {
  const base = {
    playerX: 100,
    playerY: 200,
    playerZ: 10,
    forwardX: 1,
    forwardY: 0,
    playerYaw: 90,
    yawOffset: 0,
    distance: CAMERA_DISTANCE,
    height: 1.35,
    pitch: 0,
  };

  it('stands in front of V, at the given height, and looks at V', () => {
    const pose = cameraPose(base);
    expect(pose.x).toBeCloseTo(100 + CAMERA_DISTANCE, 5);
    expect(pose.y).toBeCloseTo(200, 5);
    expect(pose.z).toBeCloseTo(10 + 1.35, 5);
    // the camera faces V: the yaw of V plus 180 degrees
    expect(pose.yaw).toBe(270);
  });

  it('turns around V with the rotation', () => {
    const turned = cameraPose({ ...base, yawOffset: 90 });
    // the forward vector (1, 0) turned by 90 degrees becomes (0, 1)
    expect(turned.x).toBeCloseTo(100, 5);
    expect(turned.y).toBeCloseTo(200 + CAMERA_DISTANCE, 5);
    expect(turned.yaw).toBe(360);
  });

  it('moves closer to V when the zoom goes in', () => {
    const close = cameraPose({ ...base, distance: 1 });
    const far = cameraPose({ ...base, distance: 3 });
    expect(close.x).toBeLessThan(far.x);
  });
});

describe('clampDistance', () => {
  it('keeps the zoom between the bounds', () => {
    expect(clampDistance(0)).toBe(CAMERA_MIN_DISTANCE);
    expect(clampDistance(99)).toBe(CAMERA_MAX_DISTANCE);
    expect(clampDistance(2)).toBe(2);
  });
});

describe('camera pose', () => {
  it('keeps the zoom of each framing when the slot changes', () => {
    const pose = createCameraPose();
    pose.zoom(1); // closer on the body
    const body = pose.view().distance;
    pose.setFocus('head');
    expect(pose.view().distance).toBe(HEAD_DISTANCE);
    pose.zoom(1); // closer on the head
    const head = pose.view().distance;
    pose.setFocus('body');
    // the body keeps its own zoom: the head zoom did not overwrite it
    expect(pose.view().distance).toBe(body);
    pose.setFocus('head');
    expect(pose.view().distance).toBe(head);
  });

  it('keeps the turn when the framing changes', () => {
    const pose = createCameraPose();
    pose.rotate(30);
    pose.setFocus('head');
    expect(pose.view().yawOffset).toBe(30);
  });

  it('does not restage the camera when the framing does not change', () => {
    const pose = createCameraPose();
    expect(pose.setFocus('body')).toBe(false);
    expect(pose.setFocus('head')).toBe(true);
    expect(pose.setFocus('head')).toBe(false);
  });

  it('goes back to the default framing when it is reset', () => {
    const pose = createCameraPose();
    pose.rotate(45);
    pose.zoom(2);
    pose.setFocus('head');
    pose.reset();
    expect(pose.view()).toEqual({
      yawOffset: 0,
      distance: CAMERA_DISTANCE,
      focus: 'body',
    });
  });
});

describe('cameraFocusForArea', () => {
  it('frames the head and the face on the head', () => {
    expect(cameraFocusForArea('head')).toBe('head');
    expect(cameraFocusForArea('face')).toBe('head');
  });

  it('frames the rest of the body on the body', () => {
    expect(cameraFocusForArea('legs')).toBe('body');
    expect(cameraFocusForArea('outfit')).toBe('body');
  });

  it('sees the head closer than the body', () => {
    expect(HEAD_DISTANCE).toBeLessThan(CAMERA_DISTANCE);
  });
});

describe('wardrobe camera moves', () => {
  it('turns the subject without moving the camera, then restores its orientation', async () => {
    const events: string[] = [];
    const turns: number[] = [];
    const positions: { x: number; y: number; z: number }[] = [];
    const mp = {
      game: {
        GetPlayer: () => ({
          GetWorldPosition: () => ({ x: 0, y: 0, z: 0 }),
          GetWorldForward: () => ({ x: 0, y: 1 }),
          GetWorldYaw: () => 0,
        }),
        redResourceReferenceScriptToken: { GetHash: () => 1 },
        entEntityID: class {},
        Vector4: class {},
        Quaternion: class {},
        EulerAngles: class {
          static ToQuat() {
            return {};
          }
        },
        ScriptGameInstance: {
          FindEntityByID: (id: { hash: number }) => ({
            FindComponentByName: () => ({
              SetLocalOrientation: () => {},
              SetLocalPosition: (position: {
                x: number;
                y: number;
                z: number;
              }) => positions.push(position),
              Activate: () => void events.push(`activate ${id.hash}`),
              Deactivate: () => void events.push(`deactivate ${id.hash}`),
            }),
          }),
        },
      },
      local: {
        spawnObject: () => 1,
        despawnObject: (h: number) => void events.push(`despawn ${h}`),
      },
    };
    vi.useFakeTimers();
    try {
      const camera = createWardrobeCamera(
        mp as never,
        undefined,
        undefined,
        (_subject, yaw) => turns.push(yaw),
      );
      camera.activate();
      await Promise.resolve();
      camera.rotate(1);
      expect(positions).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(40);
      expect(turns).toEqual([15]);
      camera.pan(10);
      expect(positions).toHaveLength(2);
      expect(positions[1]!.z).toBeCloseTo(0.65);
      expect(events).toEqual(['activate 1']);
      camera.deactivate();
      expect(events.slice(1)).toEqual(['deactivate 1', 'despawn 1']);
      expect(turns[1]).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
