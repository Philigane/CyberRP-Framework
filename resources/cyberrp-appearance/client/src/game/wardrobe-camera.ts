import type { MpClient } from '@cybermp/client-types';
import type {
  entEntity,
  gameCameraComponent,
} from '@cybermp/client-types/game';

// The spawn / activate / deactivate / despawn steps are copied from the
// entry scene of the socle (resources/cyberrp/client/src/entry-scene.ts).
// The framing below is tuned in game (Task 9) and can be turned around the
// player (rotation) and zoomed (distance / height) without a new API: the
// existing `activate` / `deactivate` / `isActive` trio is kept as it is.

export const CAMERA_SKIN = 'base\\entities\\cameras\\simple_free_camera.ent';

/** How far in front of V the camera stands, in metres. */
export const CAMERA_DISTANCE = 2.2;
/** Height of the camera above V's feet (about the chest). */
export const CAMERA_HEIGHT = 1.35;
/** Added to the yaw that makes the camera face V (degrees). */
export const CAMERA_YAW_OFFSET = 0;
/** Pitch of the camera, negative looks down (degrees). */
export const CAMERA_PITCH = 0;

/** Closest distance for inspecting face and clothing details. */
export const CAMERA_MIN_DISTANCE = 0.45;
// V stands in a narrow room: further than this the camera leaves it.
export const CAMERA_MAX_DISTANCE = 2.6;
/** One zoom step, in metres. */
export const CAMERA_ZOOM_STEP = 0.25;
/** One rotation step, in degrees. */
export const CAMERA_ROTATE_STEP = 15;
const TURN_INTERVAL_MS = 40;
const TURN_INCREMENT_DEG = 1;

/** Framing of the head and face slots: closer, higher, slightly looking down. */
export const HEAD_DISTANCE = 0.95;
export const HEAD_HEIGHT = 1.55;
export const HEAD_PITCH = -8;

/** Which framing the camera uses. */
export type CameraFocus = 'body' | 'head';

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface CameraPoseInput {
  playerX: number;
  playerY: number;
  playerZ: number;
  /** Horizontal forward vector of the player (unit length). */
  forwardX: number;
  forwardY: number;
  /** Yaw of the player, in degrees. */
  playerYaw: number;
  /** Extra yaw around V, in degrees (positive turns to the right). */
  yawOffset: number;
  distance: number;
  height: number;
  pitch: number;
}

/**
 * Where the camera stands for the given pose: `distance` in front of V, turned
 * by `yawOffset` around V, at `height` above V's feet, looking at V.
 */
export function cameraPose(input: CameraPoseInput): CameraPose {
  const radians = (input.yawOffset * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  // The offset vector turns around V with the rotation.
  const dx = input.forwardX * cos - input.forwardY * sin;
  const dy = input.forwardX * sin + input.forwardY * cos;
  return {
    x: input.playerX + dx * input.distance,
    y: input.playerY + dy * input.distance,
    z: input.playerZ + input.height,
    yaw: input.playerYaw + 180 + input.yawOffset,
    pitch: input.pitch,
  };
}

/** The head and face slots are seen closer than the body. */
export function cameraFocusForArea(area: string): CameraFocus {
  return area === 'head' || area === 'face' ? 'head' : 'body';
}

/** Keeps the zoom between the bounds. */
export function clampDistance(distance: number): number {
  return Math.min(CAMERA_MAX_DISTANCE, Math.max(CAMERA_MIN_DISTANCE, distance));
}

/**
 * The pose of the camera (turn, zoom, framing), without the game: pure logic,
 * so the rules below are tested without a running client.
 *
 * - each framing keeps its own zoom: switching slot (head <-> body) does not
 *   throw away the zoom the player made on the other framing;
 * - the turn is kept when the framing changes;
 * - `reset` puts everything back to the defaults: it is what the closing of
 *   the wardrobe does, so the next session starts on the default framing.
 */
export function createCameraPose() {
  let yawOffset = CAMERA_YAW_OFFSET;
  let elevation = 0;
  let focus: CameraFocus = 'body';
  const distances: Record<CameraFocus, number> = {
    body: CAMERA_DISTANCE,
    head: HEAD_DISTANCE,
  };
  return {
    /** Turns around V, in degrees (positive turns to the right). */
    rotate(delta: number): void {
      yawOffset += delta;
    },
    /** Zooms in (positive) or out (negative), in metres, on the current framing. */
    zoom(delta: number): void {
      distances[focus] = clampDistance(
        distances[focus] - delta * CAMERA_ZOOM_STEP,
      );
    },
    /** `false` when the framing does not change: the camera must not be restaged. */
    setFocus(next: CameraFocus): boolean {
      if (focus === next) return false;
      focus = next;
      return true;
    },
    pan(delta: number): void {
      elevation = Math.max(-0.9, Math.min(0.65, elevation + delta));
    },
    elevation: () => elevation,
    /** Back to the default framing: no turn, body, default zoom. */
    reset(): void {
      yawOffset = CAMERA_YAW_OFFSET;
      elevation = 0;
      focus = 'body';
      distances.body = CAMERA_DISTANCE;
      distances.head = HEAD_DISTANCE;
    },
    /** The current pose, for the tests and the logs. */
    view: (): { yawOffset: number; distance: number; focus: CameraFocus } => ({
      yawOffset,
      distance: distances[focus],
      focus,
    }),
  };
}

export type CameraPoseState = ReturnType<typeof createCameraPose>;

const CAMERA_SPAWN_TIMEOUT_MS = 5000;
const CAMERA_POLL_MS = 100;

type Log = (message: string, error?: unknown) => void;

/** A camera in front of the real V, for the wardrobe (the mirror mannequin never wears clothes). */
export function createWardrobeCamera(
  mp: MpClient,
  log: Log = () => {},
  subject = () => mp.game.GetPlayer(),
  turn = (player: ReturnType<MpClient['game']['GetPlayer']>, yaw: number) => {
    mp.game.ScriptGameInstance.GetTeleportationFacility().Teleport(
      mp.game.GetPlayerObject(),
      player.GetWorldPosition(),
      Object.assign(new mp.game.EulerAngles(), { roll: 0, pitch: 0, yaw }),
    );
  },
) {
  let hash: number | undefined;
  /** Bumped on every change, so a late camera knows it is obsolete. */
  let generation = 0;
  let subjectYaw = 0;
  let facing: { x: number; y: number; yaw: number } | undefined;
  let turnTimer: ReturnType<typeof setTimeout> | undefined;

  function applyTurn() {
    if (!facing) return;
    const player = subject();
    const step =
      Math.round(subjectYaw / TURN_INCREMENT_DEG) * TURN_INCREMENT_DEG;
    const yaw = (facing.yaw + step + 360) % 360;
    try {
      turn(player, yaw);
    } catch (error) {
      log('CyberRP appearance: subject turn failed', error);
    }
  }

  function pointerOnSubject(pointer: { x: number; y: number }) {
    const system = mp.game.ScriptGameInstance.GetCameraSystem();
    const p = subject().GetWorldPosition();
    const right = system.GetActiveCameraRight();
    const x = pointer.x * 2 - 1;
    const y = 1 - pointer.y * 2;
    // Project the bounds of the head, torso and legs separately, so wheel
    // events over the background or alongside a close-up do not zoom.
    return [
      [0.02, 0.8, 0.23],
      [0.8, 1.58, 0.34],
      [1.58, 1.89, 0.15],
    ].some(([bottom, top, width]) => {
      const project = (height: number, side: number) =>
        system.ProjectPoint(
          Object.assign(new mp.game.Vector4(), {
            x: p.x + right.x * side,
            y: p.y + right.y * side,
            z: p.z + height,
            w: 1,
          }),
        );
      const a = project(bottom!, -width!);
      const b = project(top!, width!);
      return (
        x >= Math.min(a.x, b.x) &&
        x <= Math.max(a.x, b.x) &&
        y >= Math.min(a.y, b.y) &&
        y <= Math.max(a.y, b.y)
      );
    });
  }
  let activeCamera: gameCameraComponent | undefined;
  /** The pose of the camera: turn, zoom and framing. */
  const pose = createCameraPose();

  const findEntity = (entityHash: number): entEntity | undefined => {
    const id = Object.assign(new mp.game.entEntityID(), { hash: entityHash });
    return mp.game.ScriptGameInstance.FindEntityByID(id) ?? undefined;
  };
  const component = (entity: entEntity) =>
    entity.FindComponentByName('camera') as gameCameraComponent | undefined;

  /** Every camera spawned and not removed yet; `hash` is the newest one. */
  const live = new Set<number>();

  const retire = (entityHash: number): void => {
    live.delete(entityHash);
    try {
      mp.local.despawnObject(entityHash);
    } catch (error) {
      log('CyberRP appearance: removing an old wardrobe camera failed', error);
    }
  };

  const destroy = (): void => {
    if (hash === undefined) return;
    const current = hash;
    hash = undefined;
    activeCamera = undefined;
    try {
      const entity = findEntity(current);
      if (entity) component(entity)?.Deactivate(0, false);
    } catch (error) {
      log('CyberRP appearance: removing the wardrobe camera failed', error);
    }
    for (const entityHash of [...live]) retire(entityHash);
  };

  const shotAt = () => {
    const player = subject();
    const position = player.GetWorldPosition();
    const forward = player.GetWorldForward();
    facing ??= { x: forward.x, y: forward.y, yaw: player.GetWorldYaw() };
    const view = pose.view();
    return cameraPose({
      playerX: position.x,
      playerY: position.y,
      playerZ: position.z,
      forwardX: facing.x,
      forwardY: facing.y,
      playerYaw: facing.yaw,
      yawOffset: view.yawOffset,
      distance: view.distance,
      height:
        (view.focus === 'head' ? HEAD_HEIGHT : CAMERA_HEIGHT) +
        pose.elevation(),
      pitch: view.focus === 'head' ? HEAD_PITCH : CAMERA_PITCH,
    });
  };
  let anchor: { x: number; y: number; z: number } | undefined;
  function aim(
    camera: gameCameraComponent,
    shot: CameraPose,
    base: { x: number; y: number; z: number },
  ) {
    camera.SetLocalPosition(
      Object.assign(new mp.game.Vector4(), {
        x: shot.x - base.x,
        y: shot.y - base.y,
        z: shot.z - base.z,
        w: 1,
      }),
    );
    camera.SetLocalOrientation(
      mp.game.EulerAngles.ToQuat(
        Object.assign(new mp.game.EulerAngles(), {
          roll: 0,
          pitch: shot.pitch,
          yaw: shot.yaw,
        }),
      ),
    );
  }
  const create = async (gen: number): Promise<void> => {
    const base = shotAt();
    const spawned = mp.local.spawnObject(
      mp.game.redResourceReferenceScriptToken.GetHash(CAMERA_SKIN),
      0,
      base.x,
      base.y,
      base.z,
      0,
      0,
      0,
      false,
    );
    hash = spawned;
    live.add(spawned);

    const started = Date.now();
    let entity = findEntity(spawned);
    while (!entity) {
      if (gen !== generation) return; // closed meanwhile: destroy() handles it
      if (Date.now() - started > CAMERA_SPAWN_TIMEOUT_MS) {
        throw new Error('timed out waiting for the camera entity');
      }
      await new Promise((resolve) => setTimeout(resolve, CAMERA_POLL_MS));
      entity = findEntity(spawned);
    }
    if (gen !== generation) return;
    const camera = component(entity);
    if (!camera) throw new Error('camera component not found on entity');
    aim(camera, shotAt(), base);
    camera.Activate(0, false);
    anchor = base;
    activeCamera = camera;
    for (const old of [...live]) if (old !== spawned) retire(old);
  };

  const restage = (): void => {
    if (activeCamera && anchor) aim(activeCamera, shotAt(), anchor);
  };

  return {
    /** Spawns and activates the camera. Never throws: a failure is logged. */
    activate() {
      if (hash !== undefined) return;
      generation++;
      return create(generation).catch((error) =>
        log('CyberRP appearance: wardrobe camera failed', error),
      );
    },
    deactivate(): void {
      generation++;
      destroy();
      if (turnTimer !== undefined) clearTimeout(turnTimer);
      turnTimer = undefined;
      if (subjectYaw !== 0) {
        subjectYaw = 0;
        applyTurn();
      }
      facing = undefined;
      // The camera is gone: the pose goes back to the defaults, so the next
      // session starts on the default framing (and not on the last zoom).
      pose.reset();
    },
    isActive: () => hash !== undefined,
    pan(delta: number): void {
      pose.pan(delta);
      restage();
    },
    subjectHeading(): number | undefined {
      if (facing) return (facing.yaw + subjectYaw + 360) % 360;
    },
    rotate(delta: number): void {
      if (!activeCamera) return;
      subjectYaw = (subjectYaw + delta * CAMERA_ROTATE_STEP) % 360;
      turnTimer ??= setTimeout(() => {
        turnTimer = undefined;
        if (activeCamera) applyTurn();
      }, TURN_INTERVAL_MS);
    },
    /** Zooms in (positive) or out (negative), in metres. */
    zoom(delta: number, pointer?: { x: number; y: number }): void {
      if (pointer && (!activeCamera || !pointerOnSubject(pointer))) return;
      pose.zoom(delta);
      restage();
    },
    /** Frames the head (head and face slots) or the body again. */
    setFocus(next: CameraFocus): void {
      if (!pose.setFocus(next)) return;
      restage();
    },
    /** Back to the default framing: no turn, body, default zoom. */
    resetView(): void {
      subjectYaw = 0;
      if (activeCamera) applyTurn();
      pose.reset();
      restage();
    },
    /** The current pose, for the tests and the logs. */
    view: () => pose.view(),
  };
}

export type WardrobeCamera = ReturnType<typeof createWardrobeCamera>;
