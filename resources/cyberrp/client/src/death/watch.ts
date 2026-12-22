import type { DeathSettings } from '../../../server/src/death/schema';

type Sample = {
  loaded: boolean;
  loading: boolean;
  down: boolean;
  ack: boolean;
  vehicle: boolean;
  noclip: boolean;
  moving: boolean;
  z: number;
};
export function createDeathWatch() {
  let retry = 0,
    nextSample = 0,
    nextRescue = 0;
  let start: { at: number; z: number; last: number } | undefined;
  return (now: number, s: Sample, cfg: DeathSettings['fallRescue']) => {
    const ready = s.loaded && !s.loading && !s.ack;
    if (!ready || s.down || s.vehicle || s.noclip || s.moving || !cfg.enabled || !Number.isFinite(s.z)) {
      start = undefined;
      nextSample = 0;
      if (ready && s.down) {
        if (now >= retry) {
          retry = now + 2000;
          return 'down';
        }
      } else retry = 0;
      return;
    }
    retry = 0;
    if (now < nextSample) return;
    nextSample = now + 500;
    if (!start || s.z >= start.last) start = { at: now, z: s.z, last: s.z };
    start.last = s.z;
    const seconds = (now - start.at) / 1000;
    if (
      now >= nextRescue &&
      (s.z < cfg.minZ || (seconds > cfg.fallSeconds && start.z - s.z >= seconds * cfg.minDropPerSecond))
    ) {
      start = undefined;
      nextRescue = now + 15000;
      return 'fall';
    }
  };
}
