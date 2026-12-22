import type { MpClient } from '@cybermp/client-types';
import type { HoloDestination, HoloPin, HoloPose } from '../../../shared/holo-map';
import type { createGps } from './gps';

export const POSE_MS = 100;
export const PINS_MS = 1000;

export interface HoloSyncDeps {
  pose(): HoloPose | undefined;
  pins(excludeId: number | undefined): HoloPin[];
  gps: ReturnType<typeof createGps>;
  send: { pose(p: HoloPose): void; pins(p: HoloPin[]): void; destination(d: HoloDestination): void };
  every(ms: number, fn: () => void): () => void;
}

/** Heading in degrees of a world orientation (pitch and roll ignored on purpose: the map is top-down): forward is +y, 0 = north, 90 = west; in (-180, 180]. */
export function yawFromQuaternion(q: { i: number; j: number; k: number; r: number }): number {
  const forwardX = 2 * (q.i * q.j - q.r * q.k);
  const forwardY = 1 - 2 * (q.i * q.i + q.k * q.k);
  const yaw = (Math.atan2(-forwardX, forwardY) * 180) / Math.PI;
  if (yaw <= -180) return 180;
  return yaw === 0 ? 0 : yaw; // also folds -0 into 0
}

export function readPose(mp: MpClient): HoloPose | undefined {
  const player = mp.game.GetPlayer();
  if (!player) return undefined;
  const at = player.GetWorldPosition();
  return { x: at.x, y: at.y, z: at.z, yaw: yawFromQuaternion(player.GetWorldOrientation()) };
}

export function createHoloSync(deps: HoloSyncDeps) {
  let stops: (() => void)[] = [];
  const sendPose = () => {
    const pose = deps.pose();
    if (pose) deps.send.pose(pose);
  };
  const sendPins = () => {
    deps.gps.refresh();
    deps.send.pins(deps.pins(deps.gps.destinationId()));
    deps.send.destination(deps.gps.current());
  };
  return {
    start(): void {
      if (stops.length) return;
      sendPose();
      sendPins();
      stops = [deps.every(POSE_MS, sendPose), deps.every(PINS_MS, sendPins)];
    },
    stop(): void {
      for (const stop of stops) stop();
      stops = [];
    },
  };
}
