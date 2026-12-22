import { expect, it, vi } from 'vitest';
import { createDeathService } from '../src/death/service';

const point = { x: 1, y: 2, z: 3, yaw: 90 };
function fixture() {
  let now = 100;
  let expire = () => {};
  const data = new Map<string, unknown>();
  const meta = {
    get: <T>(key: string) => data.get(key) as T | undefined,
    set: vi.fn((key: string, value: unknown) => {
      data.set(key, value);
    }),
  };
  const deps = {
    meta,
    resume: vi.fn(),
    now: () => now,
    setTimer: vi.fn((fn: () => void) => {
      expire = fn;
      return 7;
    }),
    clearTimer: vi.fn(),
    player: (id: number) => (id === 3 ? { characterId: 9, meta, appearance: true } : undefined),
    config: { timeoutSeconds: 300, abandonHoldSeconds: 3, wakeHealth: 0.25 },
    hospitalPoint: () => point,
    sendState: vi.fn(),
    requestWake: vi.fn(async () => true),
    savePosition: vi.fn(async () => {}),
    emit: vi.fn(),
    log: vi.fn(),
    unstuck: vi.fn(() => true),
  };
  return {
    ...deps,
    s: createDeathService(deps),
    expire: () => expire(),
    advance: (n: number) => {
      now += n;
    },
  };
}
it('keeps the first deadline and confirms timeout before emitting both events', async () => {
  const f = fixture();
  f.s.down(3);
  f.advance(999);
  f.s.down(3);
  expect(f.setTimer).toHaveBeenCalledOnce();
  expect(f.sendState).toHaveBeenLastCalledWith(3, { down: true, endsAt: 300100, abandonHoldMs: 3000 });
  expect(f.emit.mock.calls).toEqual([['down', { characterId: 9, endsAt: 300100 }]]);
  f.expire();
  await vi.waitFor(() => expect(f.s.isDown(9)).toBe(false));
  expect(f.requestWake).toHaveBeenCalledWith(
    3,
    expect.objectContaining({ pose: point, healthFraction: 0.25 }),
  );
  expect(f.savePosition).toHaveBeenCalledWith(3, point);
  expect(f.sendState).toHaveBeenLastCalledWith(3, { down: false });
  expect(f.emit.mock.calls.slice(1)).toEqual([
    ['death', { characterId: 9, reason: 'timeout' }],
    ['playerRespawned', { characterId: 9, playerId: 3 }],
  ]);
});
it('refuses standing actions and sends abandonment to hospital', async () => {
  const f = fixture();
  expect(await f.s.abandon(3)).toBe(false);
  expect(await f.s.revive(9)).toBe(false);
  f.s.adminHealed(3);
  expect(f.emit).not.toHaveBeenCalled();
  f.s.down(3);
  await f.s.abandon(3);
  expect(f.emit).toHaveBeenCalledWith('death', { characterId: 9, reason: 'abandon' });
});
it('serializes competing wake attempts and heals in place', async () => {
  const f = fixture();
  f.s.down(3);
  const result = f.s.revive(9);
  f.expire();
  f.s.adminHealed(3);
  expect(await f.s.abandon(3)).toBe(false);
  expect(await result).toBe(true);
  expect(f.requestWake).toHaveBeenCalledOnce();
  expect(f.requestWake).toHaveBeenCalledWith(3, expect.objectContaining({ pose: null, healthFraction: 1 }));
  expect(f.emit.mock.calls.map((x) => x[0])).toEqual(['down', 'death', 'playerRespawned']);
  expect(f.savePosition).not.toHaveBeenCalled();
});
it('leaves a failed wake down for an admin', async () => {
  const f = fixture();
  f.s.down(3);
  f.requestWake.mockResolvedValue(false);
  expect(await f.s.abandon(3)).toBe(false);
  expect(f.requestWake).toHaveBeenCalledTimes(2);
  expect(f.log).toHaveBeenCalled();
  expect(f.s.isDown(9)).toBe(true);
  f.s.adminHealed(3);
  expect(f.emit).toHaveBeenCalledWith('death', { characterId: 9, reason: 'revived' });
  expect(f.emit).toHaveBeenCalledWith('playerRespawned', { characterId: 9, playerId: 3 });
});
it('drops pending wakes without emitting on disconnect', async () => {
  const f = fixture();
  f.s.down(3);
  const pending = f.s.revive(9, { health: 0.4 });
  await f.s.dropped(3);
  expect(await pending).toBe(false);
  expect(f.clearTimer).toHaveBeenCalledWith(7);
  expect(f.savePosition).not.toHaveBeenCalled();
  expect(f.meta.get('death')).toEqual({ down: true });
  expect(f.emit).toHaveBeenCalledOnce();
});
it('rate limits automatic unstuck and ignores downed players', () => {
  const f = fixture();
  f.s.fallRescue(3);
  f.advance(14999);
  f.s.fallRescue(3);
  expect(f.unstuck).toHaveBeenCalledOnce();
  f.advance(1);
  f.s.fallRescue(3);
  f.s.down(3);
  f.advance(15000);
  f.s.fallRescue(3);
  expect(f.unstuck).toHaveBeenCalledTimes(2);
});

it('keeps timeout pending during a failed admin heal', async () => {
  const f = fixture();
  f.s.down(3);
  const result = f.s.adminHeal(3, async () => false);
  f.expire();
  expect(f.requestWake).not.toHaveBeenCalled();
  expect(await result).toBe(false);
  expect(f.requestWake).toHaveBeenCalledOnce();
});
it('serializes admin healing with timer and abandonment', async () => {
  const f = fixture();
  f.s.down(3);
  const pending = f.s.adminHeal(3, async () => true);
  f.expire();
  expect(await f.s.abandon(3)).toBe(false);
  if (await pending) f.s.adminHealed(3);
  expect(f.requestWake).not.toHaveBeenCalled();
  expect(f.emit.mock.calls.map((x) => x[0])).toEqual(['down', 'death', 'playerRespawned']);
});

it('consumes persisted death once and starts a fresh episode only on down', () => {
  const f = fixture();
  f.s.loaded(3);
  expect(f.meta.set).not.toHaveBeenCalled();
  expect(f.resume).not.toHaveBeenCalled();
  f.meta.set('death', { down: true });
  f.s.loaded(3);
  f.s.loaded(3);
  expect(f.meta.get('death')).toBeUndefined();
  expect(f.resume).toHaveBeenCalledExactlyOnceWith(3, { characterId: 9, appearance: true });
  expect(f.emit).not.toHaveBeenCalled();
  f.advance(400000);
  f.s.down(3);
  expect(f.emit).toHaveBeenCalledWith('down', { characterId: 9, endsAt: 700100 });
});
it('keeps the flag on shutdown or another disconnect during appearance restore', () => {
  const f = fixture();
  f.s.down(3);
  f.s.stop();
  expect(f.meta.get('death')).toEqual({ down: true });
  const next = createDeathService(f);
  next.loaded(3);
  expect(next.isResuming(9)).toBe(true);
  next.dropped(3);
  expect(f.meta.get('death')).toEqual({ down: true });
});
it('rearms a full countdown after two failures without emitting down twice', async () => {
  const f = fixture();
  f.s.down(3);
  f.advance(300000);
  f.requestWake.mockResolvedValue(false);
  f.expire();
  await vi.waitFor(() => expect(f.setTimer).toHaveBeenCalledTimes(2));
  expect(f.sendState).toHaveBeenLastCalledWith(3, { down: true, endsAt: 600100, abandonHoldMs: 3000 });
  expect(f.emit).toHaveBeenCalledOnce();
  f.requestWake.mockResolvedValue(true);
  expect(await f.s.abandon(3)).toBe(true);
});
