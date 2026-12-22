import { describe, expect, it } from 'vitest';
import type { HoloDestination, HoloPin, HoloPose } from '../../shared/holo-map';
import { createHoloSync, PINS_MS, POSE_MS, yawFromQuaternion } from '../src/holo-map/sync';

function setup() {
  const sent: string[] = [];
  const timers: { ms: number; fn: () => void; live: boolean }[] = [];
  const gps = {
    refresh: () => { sent.push('refresh'); },
    current: (): HoloDestination => null,
    destinationId: () => 42,
  };
  const excluded: (number | undefined)[] = [];
  const sync = createHoloSync({
    pose: () => ({ x: 1, y: 2, z: 3, yaw: 0 }),
    pins: (excludeId) => { excluded.push(excludeId); return []; },
    gps: gps as never,
    send: {
      pose: (_p: HoloPose) => sent.push('pose'),
      pins: (_p: HoloPin[]) => sent.push('pins'),
      destination: (_d: HoloDestination) => sent.push('destination'),
    },
    every(ms, fn) {
      const timer = { ms, fn, live: true };
      timers.push(timer);
      return () => { timer.live = false; };
    },
  });
  const tick = (ms: number) => { for (const t of timers) if (t.live && t.ms === ms) t.fn(); };
  return { sync, sent, tick, excluded };
}

describe('createHoloSync', () => {
  it('sends pose, pins and destination at once on start', () => {
    const { sync, sent } = setup();
    sync.start();
    expect(sent.filter((s) => s !== 'refresh')).toEqual(['pose', 'pins', 'destination']);
  });

  it('asks for the pins without the destination the gps reports', () => {
    const { sync, excluded } = setup();
    sync.start();
    expect(excluded).toEqual([42]);
  });

  it('sends the pose every POSE_MS and the pins with refresh every PINS_MS', () => {
    const { sync, sent, tick } = setup();
    sync.start();
    sent.length = 0;
    tick(POSE_MS);
    expect(sent).toEqual(['pose']);
    sent.length = 0;
    tick(PINS_MS);
    expect(sent).toEqual(['refresh', 'pins', 'destination']);
  });

  it('sends nothing after stop', () => {
    const { sync, sent, tick } = setup();
    sync.start();
    sync.stop();
    sent.length = 0;
    tick(POSE_MS);
    tick(PINS_MS);
    expect(sent).toEqual([]);
  });
});

describe('yawFromQuaternion', () => {
  const about = (deg: number) => {
    const h = (deg * Math.PI) / 360;
    return { i: 0, j: 0, k: Math.sin(h), r: Math.cos(h) };
  };
  it('is 0 facing +y', () => expect(yawFromQuaternion({ i: 0, j: 0, k: 0, r: 1 })).toBe(0));
  it('is 90 facing -x (counter-clockwise turn)', () => expect(yawFromQuaternion(about(90))).toBeCloseTo(90));
  it('is -90 facing +x', () => expect(yawFromQuaternion(about(-90))).toBeCloseTo(-90));
  it('is 180 facing -y, never -180', () => expect(yawFromQuaternion({ i: 0, j: 0, k: 1, r: 0 })).toBe(180));
});
