import { describe, expect, it } from 'vitest';
import { distanceToPinMiddle, districtAt, formatDistance, nearestPin, pointInPolygon, quatToThree, toThree } from '../src/components/holo-map/geo';
import type { District } from '../src/components/holo-map/data';

const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
// U shape: the notch between x 3..7 is open from the top (y 4..10).
const concave: [number, number][] = [[0, 0], [10, 0], [10, 10], [7, 10], [7, 4], [3, 4], [3, 10], [0, 10]];

const name = { fr: 'x', en: 'x' };
const districts: District[] = [
  { id: 'watson', parent: null, name, points: [[0, 0], [100, 0], [100, 100], [0, 100]] },
  { id: 'kabuki', parent: 'watson', name, points: [[10, 10], [30, 10], [30, 30], [10, 30]] },
  { id: 'heywood', parent: null, name, points: [[200, 0], [300, 0], [300, 100], [200, 100]] },
];

describe('holo map geometry', () => {
  it('converts game axes to three axes', () => {
    expect(toThree({ x: 1, y: 2, z: 3 })).toEqual([1, 3, -2]);
    expect(quatToThree([1, 2, 3, 4])).toEqual([1, 3, -2, 4]);
  });

  it('tests a point against a polygon', () => {
    expect(pointInPolygon(5, 5, square)).toBe(true);
    expect(pointInPolygon(15, 5, square)).toBe(false);
    expect(pointInPolygon(1, 8, concave)).toBe(true);
    expect(pointInPolygon(1, 8, concave.slice().reverse())).toBe(true);
    expect(pointInPolygon(101, 8, concave)).toBe(false);
    // inside the notch, so outside the shape
    expect(pointInPolygon(5, 8, concave)).toBe(false);
    expect(pointInPolygon(5, 2, concave)).toBe(true);
  });

  it('finds the sub-district and its parent', () => {
    const r = districtAt(20, 20, districts);
    expect(r.sub?.id).toBe('kabuki');
    expect(r.district?.id).toBe('watson');
  });

  it('finds a district without a sub-district', () => {
    const r = districtAt(60, 60, districts);
    expect(r.district?.id).toBe('watson');
    expect(r.sub).toBeUndefined();
    expect(districtAt(250, 50, districts).district?.id).toBe('heywood');
  });

  it('returns nothing outside every district', () => {
    expect(districtAt(-50, -50, districts)).toEqual({});
  });
});

describe('pin hover and distance', () => {
  const hits = [
    { item: 'a', x: 100, y: 100, radius: 15 },
    { item: 'b', x: 110, y: 100, radius: 15 },
  ];

  it('picks the nearest icon under the cursor', () => {
    expect(nearestPin(hits, 104, 100)).toBe('a');
    expect(nearestPin(hits, 108, 100)).toBe('b');
  });

  it('gives null off every icon', () => {
    expect(nearestPin(hits, 200, 200)).toBeNull();
    expect(nearestPin([], 0, 0)).toBeNull();
  });

  it('formats metres, then kilometres with one decimal from 1000 m', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(412.4)).toBe('412 m');
    expect(formatDistance(999.6)).toBe('1.0 km');
    expect(formatDistance(1000)).toBe('1.0 km');
    expect(formatDistance(12345)).toBe('12.3 km');
  });
});

describe('destination pin hit', () => {
  it('measures to the middle of the head drawn above the tip', () => {
    expect(distanceToPinMiddle(100, 200, 46, 100, 177)).toBe(0);
    expect(distanceToPinMiddle(100, 200, 46, 100, 200)).toBe(23);
  });
});
