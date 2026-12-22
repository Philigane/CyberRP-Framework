import { HOLSTER_KINDS, HOLSTER_KIND_FAMILIES, HOLSTER_DEFAULT } from '../src/inventory/holster';
import { expect, it, vi } from 'vitest';
import { createHolsterState } from '../src/holster';
import { holsterReport, holsterState, holsterWeapon, type HolsterReport } from '../src/rpc/holster-schema';

const report: HolsterReport = { weapons: [{ record: 'Items.Rifle', family: 'rifle', slot: 'backLeftTilted',
  meshes: [{ hash: '123', appearance: 'default', mask: '18446744073709551615' }] }], drawn: null };
function harness() {
  const dimensions = new Map([[10, 0], [11, 0], [12, 2]]);
  const publish = vi.fn();
  const holster = createHolsterState({ dimension: id => dimensions.get(id), viewers: () => [...dimensions.keys()], publish });
  return { dimensions, publish, holster };
}
it('publishes changes only to other viewers in the dimension and serves late viewers', () => {
  const { holster, publish, dimensions } = harness();
  expect(holster.set(19, report)).toBe(false);
  expect(holster.set(10, report)).toBe(true);
  expect(publish.mock.calls).toEqual([[11, { playerId: 10, report }]]);
  expect(holster.list(10)).toEqual([]);
  expect(holster.list(12)).toEqual([]);
  dimensions.set(13, 0);
  expect(holster.list(13)).toEqual([{ playerId: 10, report }]);
  publish.mockClear();
  expect(holster.set(10, JSON.parse(JSON.stringify(report)))).toBe(true);
  expect(publish).not.toHaveBeenCalled();
  holster.set(10, { ...report, drawn: 0 });
  expect(publish).toHaveBeenLastCalledWith(13, { playerId: 10, report: { ...report, drawn: 0 } });
  holster.set(10, { weapons: [], drawn: null });
  expect(holster.list(13)).toEqual([]);
  expect(publish).toHaveBeenLastCalledWith(13, { playerId: 10, report: null });
  publish.mockClear(); holster.stop(10);
  expect(publish).not.toHaveBeenCalled();
});
it('clears the old dimension on a move and drops departed owners from lists', () => {
  const { holster, publish, dimensions } = harness();
  holster.set(10, report); dimensions.set(10, 2); holster.set(10, report);
  expect(publish).toHaveBeenCalledWith(11, { playerId: 10, report: null });
  expect(holster.list(12)).toEqual([{ playerId: 10, report }]);
  dimensions.delete(10);
  expect(holster.list(12)).toEqual([]);
  expect(publish).toHaveBeenLastCalledWith(12, { playerId: 10, report: null });
});
it('validates mesh bounds, family slots, report bounds and drawn indices', () => {
  const weapon = report.weapons[0]!;
  expect(holsterReport.safeParse(report).success).toBe(true);
  for (const patch of [{ record: '' }, { record: 'x'.repeat(129) }, { family: 'other' }, { slot: 'hipLeft' },
    { meshes: [] }, { meshes: Array(9).fill(weapon.meshes[0]) },
    ...['0', '000', '-1', 'abc', '1'.repeat(21)].map(hash => ({ meshes: [{ ...weapon.meshes[0], hash }] })),
    { meshes: [{ ...weapon.meshes[0], appearance: 'a'.repeat(65) }] },
    { meshes: [{ ...weapon.meshes[0], mask: '-1' }] }]) {
    expect(holsterWeapon.safeParse({ ...weapon, ...patch }).success).toBe(false);
  }
  for (const input of [{ ...report, drawn: 1 }, { ...report, drawn: -1 }, { ...report, drawn: 0.5 },
    { weapons: [], drawn: 0 }, { weapons: Array(4).fill(weapon), drawn: null }]) {
    expect(holsterReport.safeParse(input).success).toBe(false);
  }
  expect(holsterState.safeParse({ playerId: 0, report }).success).toBe(false);
  expect(holsterState.safeParse({ playerId: 1, report: null }).success).toBe(true);
});

it.each(HOLSTER_KINDS)('validates the family of kind %s and preserves it in reports', kind => {
  const family = HOLSTER_KIND_FAMILIES[kind];
  const weapon = { ...report.weapons[0]!, family, kind, slot: HOLSTER_DEFAULT[family] };
  expect(holsterReport.parse({ weapons: [weapon], drawn: null }).weapons[0]).toEqual(weapon);
  for (const wrongFamily of ['blade', 'pistol', 'rifle'] as const) {
    if (wrongFamily === family) continue;
    expect(holsterWeapon.safeParse({ ...weapon, family: wrongFamily, slot: HOLSTER_DEFAULT[wrongFamily] }).success).toBe(false);
  }
});
it('accepts legacy weapons without a kind and rejects unknown kinds', () => {
  expect(holsterReport.parse(report)).toEqual(report);
  for (const kind of ['unknown', 'toString', '', null, 1]) {
    expect(holsterWeapon.safeParse({ ...report.weapons[0], kind }).success).toBe(false);
  }
});
