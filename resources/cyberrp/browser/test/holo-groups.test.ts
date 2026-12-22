import { expect, it } from 'vitest';
import { groupPins, parseFilters } from '../src/components/holo-map/groups';
it('groups on real targets at low zoom and restores on approach', () => {
  const pins = Array.from({ length: 1000 }, (_, i) => ({
    id: String(i),
    kind: 'other' as const,
    x: i % 50,
    y: 4,
    z: 0,
  }));
  expect(groupPins(pins, 100)).toEqual([{ ...pins[0], count: 1000 }]);
  expect(groupPins(pins, 0)).toHaveLength(1000);
});
it('recovers invalid preferences and ignores unknown filters', () => {
  expect(parseFilters('{')).toEqual([]);
  expect(parseFilters('["quest","bad"]')).toEqual(['quest']);
});
