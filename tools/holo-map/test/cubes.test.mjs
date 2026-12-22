import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeTexels, dequantizeCubes, quantizeCubes } from '../lib/cubes.mjs';

const unorm = (v) => Math.round(v * 65535);

// One cube in a 3×1 texture (H = 1): texel 0 = position, texel 1 = quaternion, texel 2 = half-extent.
function oneCubeTexture({ pos, quat, half, alpha = 1 }) {
  return new Uint16Array([
    ...pos.map(unorm), unorm(alpha),
    ...quat.map((q) => unorm((q + 1) / 2)),
    ...half.map(unorm), 65535,
  ]);
}

const meta = {
  width: 3,
  height: 1,
  TransMin: [-100, -200, -10],
  TransMax: [100, 200, 90],
  CubeSize: 50,
  position: [1000, -2000, 0],
};

test('decodeTexels decodes centre, quaternion and half-extent of a texel', () => {
  const s = Math.SQRT1_2;
  const raw = oneCubeTexture({ pos: [0.25, 0.5, 1], quat: [0, 0, s, s], half: [0.1, 0.2, 0.5] });
  const cubes = decodeTexels(raw, meta);
  assert.equal(cubes.length, 10);
  const expected = [
    1000 + -100 + 0.25 * 200, // lerp(TransMin, TransMax, v) + component position
    -2000 + -200 + 0.5 * 400,
    0 + -10 + 1 * 100,
    0.1 * 50, // v × CubeSize
    0.2 * 50,
    0.5 * 50,
    0, 0, s, s, // 2v − 1
  ];
  expected.forEach((v, i) => assert.ok(Math.abs(cubes[i] - v) < 1e-2, `float ${i}: ${cubes[i]} != ${v}`));
});

test('decodeTexels skips a texel whose alpha is 0', () => {
  const raw = oneCubeTexture({ pos: [0.5, 0.5, 0.5], quat: [0, 0, 0, 1], half: [0.1, 0.1, 0.1], alpha: 0 });
  assert.equal(decodeTexels(raw, meta).length, 0);
});

test('decodeTexels pairs the blocks texel by texel on a 6×2 texture', () => {
  // H = 2: block columns 0-1, 2-3, 4-5; only row 1 column 1 holds a cube.
  const raw = new Uint16Array(6 * 2 * 4);
  const set = (row, col, rgba) => raw.set(rgba.map(unorm), (row * 6 + col) * 4);
  set(1, 1, [1, 0, 0, 1]);
  set(1, 3, [0.5, 0.5, 0.5, 1]); // quaternion (0, 0, 0, 1)
  set(1, 5, [1, 1, 1, 1]);
  const cubes = decodeTexels(raw, { ...meta, width: 6, height: 2 });
  assert.equal(cubes.length, 10);
  assert.deepEqual([...cubes.slice(0, 6)].map((v) => Math.round(v)), [1100, -2200, -10, 50, 50, 50]);
  assert.ok(Math.abs(cubes[9] - 1) < 1e-3);
});

test('decodeTexels rejects a texture that is not 3H wide', () => {
  assert.throws(() => decodeTexels(new Uint16Array(8), { ...meta, width: 2 }), /3 × height/);
});

test('quantizeCubes round-trips through the shared dequantize formula', () => {
  const cubes = new Float32Array([
    -5000, 3000, -40, 1, 2, 3, 0, 0, 0, 1,
    4000, -6000, 600, 120, 0.5, 30, 0.5, -0.5, 0.5, 0.5,
    123.4, 567.8, 90.1, 7, 8, 9, 0, Math.SQRT1_2, 0, Math.SQRT1_2,
  ]);
  const bounds = { min: [-5000, -6000, -40], max: [4000, 3000, 600] };
  const { buffer, maxHalf } = quantizeCubes(cubes, bounds);
  assert.equal(buffer.length, 3 * 16);
  assert.equal(maxHalf, 120);
  const back = dequantizeCubes(buffer, bounds, maxHalf);
  for (let c = 0; c < 3; c++) {
    for (let a = 0; a < 3; a++) {
      const span = bounds.max[a] - bounds.min[a];
      assert.ok(Math.abs(back[c * 10 + a] - cubes[c * 10 + a]) <= span / 65535, `centre ${c}.${a}`);
      assert.ok(Math.abs(back[c * 10 + 3 + a] - cubes[c * 10 + 3 + a]) <= maxHalf / 65535, `half ${c}.${a}`);
    }
    for (let q = 6; q < 10; q++) {
      assert.ok(Math.abs(back[c * 10 + q] - cubes[c * 10 + q]) <= 1 / 127, `quaternion ${c}.${q}`);
    }
  }
});
