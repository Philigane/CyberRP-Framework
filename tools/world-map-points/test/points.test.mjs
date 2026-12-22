import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toWorldPoints } from '../lib/points.mjs';

const raw = (path, variant, x, y, z = 10, phase = null) => ({ path, variant, phase, x, y, z });

test('toWorldPoints keeps the id under points_of_interest, the variant and a rounded position', () => {
  const points = toWorldPoints([raw('points_of_interest/service_points/std_arr_rippdoc_01', 'ServicePointRipperdocVariant', -1070.3456, -1272.8049, 7.123)], []);
  assert.deepEqual(points, [{
    id: 'service_points/std_arr_rippdoc_01',
    variant: 'ServicePointRipperdocVariant',
    position: { x: -1070.35, y: -1272.8, z: 7.12 },
  }]);
});

test('toWorldPoints sorts by variant, then id, and keeps one point per id', () => {
  const points = toWorldPoints([
    raw('points_of_interest/service_points/b', 'ServicePointFoodVariant', 1, 1),
    raw('points_of_interest/service_points/a', 'ServicePointFoodVariant', 2, 2),
    raw('points_of_interest/safehouses/v_room', 'ApartmentVariant', 3, 3),
    raw('points_of_interest/service_points/a', 'ServicePointFoodVariant', 2, 2),
  ], []);
  assert.deepEqual(points.map(p => p.id), ['safehouses/v_room', 'service_points/a', 'service_points/b']);
});

test('toWorldPoints leaves out a fast travel point that a terminal already places', () => {
  const terminal = { id: 'wat_kab_dataterm_01', position: { x: 100, y: 200, z: 10 } };
  const points = toWorldPoints([
    raw('points_of_interest/x/near', 'FastTravelVariant', 103, 202, 11),
    raw('points_of_interest/x/far', 'FastTravelVariant', 200, 200, 10),
    raw('points_of_interest/x/shop', 'ServicePointFoodVariant', 100, 200, 10),
  ], [terminal]);
  assert.deepEqual(points.map(p => p.id), ['x/far', 'x/shop']);
});

test('toWorldPoints rejects a point without a variant or a finite position', () => {
  assert.throws(() => toWorldPoints([raw('points_of_interest/x/a', '', 1, 1)], []), /variant/);
  assert.throws(() => toWorldPoints([raw('points_of_interest/x/a', 'ApartmentVariant', Number.NaN, 1)], []), /position/);
  assert.throws(() => toWorldPoints([raw('quests/x/a', 'ApartmentVariant', 1, 1)], []), /points_of_interest/);
});
