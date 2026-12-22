import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toDistricts } from '../lib/districts.mjs';

const names = {
  watson: { parent: null, fr: 'Watson', en: 'Watson' },
  kabuki: { parent: 'watson', fr: 'Kabuki', en: 'Kabuki' },
};

const square = [[0, 0], [10, 0], [10, 10], [0, 10]];

test('toDistricts names districts and keeps the parent of a sub-district', () => {
  const districts = toDistricts(
    [
      { id: 'watson', points: square },
      { id: 'kabuki', points: [[1.04, 2.06], [3, 4], [5, 6]] },
    ],
    names,
  );
  assert.deepEqual(districts, [
    { id: 'watson', parent: null, name: { fr: 'Watson', en: 'Watson' }, points: square },
    { id: 'kabuki', parent: 'watson', name: { fr: 'Kabuki', en: 'Kabuki' }, points: [[1, 2.1], [3, 4], [5, 6]] },
  ]);
});

test('toDistricts throws on a trigger missing from the name table', () => {
  assert.throws(() => toDistricts([{ id: 'ncx', points: square }], names), /ncx/);
});

test('toDistricts throws on a parent missing from the name table', () => {
  assert.throws(
    () => toDistricts([{ id: 'kabuki', points: square }], { kabuki: { parent: 'nowhere', fr: 'K', en: 'K' } }),
    /nowhere/,
  );
});
