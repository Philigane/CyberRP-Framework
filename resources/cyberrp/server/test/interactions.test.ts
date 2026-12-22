import { expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as { mp?: unknown }).mp ??= { isServer: () => true, events: { on() {}, emit() {} } }; });
import { procedure, type RpcRouter } from '@cybermp/rpc-router/server';
import { MpEnv, type RpcServerContext } from '@cybermp/rpc-server';
import { buildRouter } from '../src/rpc/router';
import type { RpcHandlers } from '../src/rpc/handlers';
import { createInteractionState } from '../src/interactions';
import { interactionPlace } from '../src/rpc/interaction-schema';
import type { Place } from '../../shared/interactions';

const place: Place = { kind: 'bench', x: 1.9, y: 0, z: 0, yaw: 180 };
function setup() {
  const dimensions = new Map([[10, 0], [11, 0], [12, 2]]);
  const publish = vi.fn();
  const state = createInteractionState({ dimension: id => dimensions.get(id),
    position: id => dimensions.has(id) ? { x: 0, y: 0, z: 0 } : undefined,
    viewers: () => [...dimensions.keys()], publish });
  return { state, dimensions, publish };
}
it('checks the 2 m distance and rejects missing players and nonfinite coordinates', () => {
  const { state } = setup();
  expect(state.set(10, place)).toBe(true);
  expect(state.set(10, { ...place, x: 2 })).toBe(true);
  expect(state.set(10, { ...place, x: 2.1 })).toBe(false);
  expect(state.set(10, { ...place, z: 2 })).toBe(false);
  expect(state.set(10, { ...place, x: NaN })).toBe(false);
  expect(state.set(19, place)).toBe(false);
});
it('publishes in dimension, deduplicates and serves late arrivals', () => {
  const { state, dimensions, publish } = setup();
  state.set(10, place);
  expect(publish.mock.calls).toEqual([[10, { playerId: 10, place }], [11, { playerId: 10, place }]]);
  state.set(10, { ...place }); expect(publish).toHaveBeenCalledTimes(2);
  expect(state.list(12)).toEqual([]);
  dimensions.set(13, 0);
  expect(state.list(13)).toEqual([{ playerId: 10, place }]);
});
it.each(['dimension', 'disconnect', 'stop'] as const)('clears and publishes to old viewers on %s', mode => {
  const { state, dimensions, publish } = setup();
  state.set(10, place); publish.mockClear();
  if (mode === 'dimension') dimensions.set(10, 2);
  else if (mode === 'disconnect') dimensions.delete(10);
  else state.stop(10);
  expect(state.list(11)).toEqual([]);
  expect(publish).toHaveBeenCalledWith(11, { playerId: 10, place: null });
  expect(state.isSeated(10)).toBe(false);
});
it('publishes standing smoke only in dimension and clears it on seating', () => {
  const { state, publish } = setup();
  expect(state.smoke(10, true)).toBe(true);
  const walking = { playerId: 10, place: null, smoking: true };
  expect(publish.mock.calls).toEqual([[10, walking], [11, walking]]);
  expect(state.list(11)).toEqual([walking]);
  expect(state.list(12)).toEqual([]);
  state.set(10, place);
  expect(state.list(11)).toEqual([{ playerId: 10, place }]);
  state.set(10, place); expect(state.isSeated(10)).toBe(true);
  expect(state.smoke(10, true)).toBe(true);
  expect(publish).toHaveBeenLastCalledWith(11, { playerId: 10, place, smoking: true });
  expect(state.smoke(10, false)).toBe(true);
  expect(state.list(11)).toEqual([{ playerId: 10, place }]);
  state.set(10, { ...place, kind: 'rail' }); expect(state.isSeated(10)).toBe(false);
  expect(state.smoke(10, true)).toBe(false);
  state.set(10, { ...place, kind: 'wall' });
  expect(state.smoke(10, true)).toBe(false);
  state.set(10, null); state.smoke(10, true); state.smoke(10, false);
  expect(state.list(11)).toEqual([]);
});
it('invalidates stale states before smoking and isolates snapshots from callers', () => {
  const { state, dimensions } = setup();
  const input = { ...place }; state.set(10, input); input.x = 999;
  const snapshot = state.list(11); snapshot[0]!.place!.x = 999;
  expect(state.list(11)[0]?.place?.x).toBe(1.9);
  dimensions.set(10, 2);
  expect(state.smoke(10, true)).toBe(false);
});
it('validates RPC place kinds and finite numbers', () => {
  expect(interactionPlace.safeParse(place).success).toBe(true);
  expect(interactionPlace.safeParse({ ...place, kind: 'car' }).success).toBe(false);
  expect(interactionPlace.safeParse({ ...place, yaw: Infinity }).success).toBe(false);
});
it('routes client set/list through the authenticated player and refuses browser calls', async () => {
  const { state } = setup();
  const router = { procedure: procedure.context<RpcServerContext>() } as RpcRouter<RpcServerContext>;
  const routes = buildRouter(router, {} as RpcHandlers, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, state).interactions;
  const set = routes.set['~crpc'].handler[0]!;
  const list = routes.list['~crpc'].handler[0]!;
  const context = (env: MpEnv) => ({ packet: { source: { env } }, player: { id: 10 }, data: place });
  expect(await set(context(MpEnv.BROWSER) as unknown as Parameters<typeof set>[0], async () => {})).toBe(false);
  expect(state.list(11)).toEqual([]);
  expect(await set(context(MpEnv.CLIENT) as unknown as Parameters<typeof set>[0], async () => {})).toBe(true);
  expect(await list(context(MpEnv.CLIENT) as unknown as Parameters<typeof list>[0], async () => {})).toEqual([{ playerId: 10, place }]);
  expect(await list(context(MpEnv.BROWSER) as unknown as Parameters<typeof list>[0], async () => {})).toEqual([]);
});

it('passes a thrown seated cigarette to the smoke stop hook', () => {
  const smokeStop = vi.fn();
  const state = createInteractionState({
    dimension: () => 0, position: () => ({ x: 0, y: 0, z: 0 }), viewers: () => [], publish: vi.fn(), smokeStop,
  });
  expect(state.smokeStop(4)).toBe(true);
  expect(smokeStop).toHaveBeenCalledExactlyOnceWith(4);
});

it('refuses disabled places but still accepts a leave and standing smoke', () => {
  const state = createInteractionState({ placesEnabled: () => false, dimension: () => 1,
    position: () => place, viewers: () => [], publish: vi.fn() });
  expect(state.set(10, place)).toBe(false);
  expect(state.set(10, null)).toBe(true);
  expect(state.smoke(10, true)).toBe(true);
});
