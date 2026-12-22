import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isDrivable, categoryOf, buildVehicles } from './vehicle-rules.mjs';

const current = JSON.parse(readFileSync(new URL('./vehicle-legacy.json', import.meta.url)));
const car = (id, fields = {}) => ({ id: `Vehicle.${id}`, type: 'Car', entityTemplate: 'base/car.ent', ...fields });

test('only cars and bikes with entities are drivable; special/test/quest records are excluded', () => {
  for (const type of ['Av', 'Train', 'Tank', 'Trailer', 'Mech', 'Drone', '']) assert.equal(isDrivable(car('v_car', { type })), false);
  for (const id of ['v_test_car', 'v_debug_car', 'v_dummy_car', 'v_car_quest', 'v_car_q001', 'v_car_trailer', 'v_bike_test5', 'sts_wat_kab_102_objective_car', 'ma_pac_cvi_08_shion', 'v_car_broken']) assert.equal(isDrivable(car(id)), false);
  assert.equal(isDrivable(car('v_car', { entityTemplate: '' })), false);
  assert.equal(isDrivable(car('v_car')), true);
  assert.equal(isDrivable(car('v_bike', { type: 'Bike' })), true);
});

test('service, bikes, utility, sport and offroad classification', () => {
  for (const fields of [{ tags: ['NCPD'] }, { affiliation: 'Factions.NCPD' }, { id: 'Vehicle.v_car_police' }]) assert.equal(categoryOf(car('v_car', fields)), 'service');
  assert.equal(categoryOf(car('v_bike', { type: 'Bike' })), 'bikes');
  for (const id of ['v_truck', 'v_van', 'v_kaukaz', 'v_mahir_supron']) assert.equal(categoryOf(car(id)), 'utility');
  assert.equal(categoryOf(car('v_car', { vehicleClass: 'Utility' })), 'utility');
  assert.equal(categoryOf(car('v_car', { vehicleClass: 'Sport' })), 'sport');
  assert.equal(categoryOf(car('v_car', { vehicleClass: 'Offroad' })), 'offroad');
  assert.equal(categoryOf(car('v_car')), 'street');
});

test('all 39 legacy entries remain identical even absent or explicitly excluded', () => {
  assert.equal(current.length, 39);
  const result = buildVehicles([], current, current.map(v => v.id));
  for (const old of current) assert.deepEqual(result.find(v => v.id === old.id), old);
});

test('duplicate localized names receive readable unique variant suffixes without mutating input', () => {
  const records = ['police', 'gang'].map(variant => car(`v_archer_hella_${variant}`, { displayNameEn: 'Archer Hella', displayNameFr: 'Hella Archer' }));
  const before = structuredClone(records);
  const result = buildVehicles(records, [], []);
  assert.equal(new Set(result.map(v => v.name)).size, 2);
  assert.equal(result.find(v => v.id.endsWith('police')).name, 'Archer Hella (police)');
  assert.equal(new Set(result.map(v => v.nameFr)).size, 2);
  assert.deepEqual(records, before);
});

test('stable category/name ordering and exclusions in either id format', () => {
  const records = [car('v_police', { displayNameEn: 'Police' }), car('v_z', { displayNameEn: 'Zed' }), car('v_a', { displayNameEn: 'Alpha' }), car('v_bike', { type: 'Bike' })];
  const result = buildVehicles(records, [], []);
  assert.deepEqual(result.map(v => v.id), ['v_a', 'v_z', 'v_bike', 'v_police']);
  assert.deepEqual(buildVehicles([...records].reverse(), [], []), result);
  assert.deepEqual(buildVehicles(records, [], []), result);
  assert.equal(buildVehicles(records, [], ['v_z', 'Vehicle.v_a']).length, 2);
});

test('Phantom Liberty vehicles (ep1 templates) stay in the catalog, flagged dlc', () => {
  const records = [car('v_base_car'), car('v_ep1_car', { entityTemplate: 'ep1\\vehicles\\sport\\v_ep1_car.ent' }), car('v_ep1_slash', { entityTemplate: 'ep1/vehicles/v.ent' })];
  const built = buildVehicles(records, current, []).filter(v => !current.some(c => c.id === v.id));
  assert.deepEqual(built.map(v => [v.id, v.dlc ?? false]).sort(), [['v_base_car', false], ['v_ep1_car', true], ['v_ep1_slash', true]]);
});
