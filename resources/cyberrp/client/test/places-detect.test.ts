import { expect, it } from 'vitest';
import { findPlace, type Ray } from '../src/places/detect';

// A horizontal top and its front face, with empty space beyond the given depth.
function surface(height: number, depth = 0.4): Ray {
  return (from, to) => {
    if (from.z !== to.z && from.y >= 0.5 && from.y <= 0.5 + depth && from.z >= height && to.z <= height) {
      return { hit: true, point: { x: from.x, y: from.y, z: height }, normal: { x: 0, y: 0, z: 1 } };
    }
    if (from.z === to.z && from.y < 0.5 && to.y >= 0.5 && from.z < height) {
      return { hit: true, point: { x: from.x, y: 0.5, z: from.z }, normal: { x: 0, y: -1, z: 0 } };
    }
    return { hit: false };
  };
}
const feet = { x: 0, y: 0, z: 0 };

it.each([0.4, 0.5, 0.6])('finds a bench at height %s with the calibrated support orientation', (height) => {
  expect(findPlace(surface(height), feet, 0)).toEqual({ kind: 'bench', x: 0, y: 0.4, z: height - 0.45, yaw: 180 });
});
it('finds a narrow rail with empty space behind it', () => {
  expect(findPlace(surface(1.1, 0.25), feet, 0)?.kind).toBe('rail');
});
it.each([0.2, 0.8, 1.4])('rejects a surface at unsuitable height %s', height => {
  expect(findPlace(surface(height), feet, 0)).toBeNull();
});
it('rejects a thick planter and empty space', () => {
  expect(findPlace(surface(1.1, 1), feet, 0)).toBeNull();
  expect(findPlace(() => ({ hit: false }), feet, 0)).toBeNull();
});
it('finds a close vertical wall and rejects one at the distance limit', () => {
  const wall: Ray = (from, to) => from.z === to.z
    ? { hit: true, point: { x: 0, y: 0.6, z: from.z }, normal: { x: 0, y: -1, z: 0 } }
    : { hit: false };
  expect(findPlace(wall, feet, 0)).toEqual({ kind: 'wall', x: 0, y: 0.35, z: 0, yaw: 270 });
  expect(findPlace((from) => ({ hit: true, point: { x: 0, y: 0.8, z: from.z }, normal: { x: 0, y: -1, z: 0 } }), feet, 0)).toBeNull();
});
it('uses the game yaw convention for rotated probes', () => {
  const source = surface(0.5);
  const rotated: Ray = (from, to) => {
    const hit = source({ x: from.y, y: -from.x, z: from.z }, { x: to.y, y: -to.x, z: to.z });
    return hit.hit ? { hit: true, point: { x: -hit.point.y, y: hit.point.x, z: hit.point.z },
      normal: { x: -hit.normal.y, y: hit.normal.x, z: hit.normal.z } } : hit;
  };
  const place = findPlace(rotated, feet, 90);
  expect(place?.kind).toBe('bench'); expect(place?.x).toBeCloseTo(-0.4); expect(place?.yaw).toBe(270);
});

it('probes no farther than reach and includes the configured endpoint', () => {
  const samples: number[] = [];
  const miss: Ray = (from, to) => { samples.push(to.y); return { hit: false }; };
  findPlace(miss, feet, 0, 0.45);
  expect(Math.max(...samples)).toBeCloseTo(0.45);
  samples.length = 0;
  findPlace(miss, feet, 0, 1.75);
  expect(Math.max(...samples)).toBeCloseTo(1.75);
});
