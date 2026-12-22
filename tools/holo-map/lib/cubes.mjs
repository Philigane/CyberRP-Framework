// Building cubes of the native 3D map: decoding of the `*_data.xbm` point-cloud textures and the
// quantized `cubes.bin` format shipped to the CyberRP browser. See ../README.md for both layouts.

export const FLOATS_PER_CUBE = 10; // x, y, z, hx, hy, hz, qx, qy, qz, qw (game space, Z up)
export const BYTES_PER_CUBE = 16;

const UNORM16 = 65535;
const SNORM8 = 127;

/**
 * Decodes one R16G16B16A16_UNORM texture of width 3H and height H. Block 0 (columns 0..H-1) is the
 * cube centre, lerp(TransMin, TransMax, v) + the `*_data` component position; block 1 the quaternion
 * xyzw as 2v − 1; block 2 the half-extent as v × CubeSize. A texel of block 0 with alpha 0 is empty.
 * @param {Uint16Array} raw RGBA texels, row-major, width × height × 4 values
 * @param {{ width: number, height: number, TransMin: number[], TransMax: number[], CubeSize: number, position: number[] }} meta
 * @returns {Float32Array} 10 floats per cube
 */
export function decodeTexels(raw, meta) {
  const { width, height, TransMin: min, TransMax: max, CubeSize: cubeSize, position } = meta;
  if (width !== 3 * height) throw new Error(`texture width ${width} is not 3 × height ${height}`);
  if (raw.length !== width * height * 4) throw new Error(`expected ${width * height * 4} values, got ${raw.length}`);
  const out = [];
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < height; col++) {
      const p = (row * width + col) * 4;
      if (raw[p + 3] === 0) continue;
      const r = p + height * 4;
      const s = p + 2 * height * 4;
      const q = [0, 1, 2, 3].map((i) => (raw[r + i] / UNORM16) * 2 - 1);
      const norm = Math.hypot(...q) || 1;
      for (let a = 0; a < 3; a++) out.push(min[a] + (raw[p + a] / UNORM16) * (max[a] - min[a]) + position[a]);
      for (let a = 0; a < 3; a++) out.push((raw[s + a] / UNORM16) * cubeSize);
      for (const v of q) out.push(v / norm);
    }
  }
  return Float32Array.from(out);
}

/** Bounds of the cube centres, game space. */
export function cubeBounds(cubes) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let o = 0; o < cubes.length; o += FLOATS_PER_CUBE) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], cubes[o + a]);
      max[a] = Math.max(max[a], cubes[o + a]);
    }
  }
  return { min, max };
}

/**
 * Packs cubes into 16 bytes each, little-endian: u16×3 centre over bounds, u16×3 half-extent over
 * [0, maxHalf], i8×4 quaternion xyzw × 127.
 * @param {Float32Array} cubes 10 floats per cube
 * @param {{ min: number[], max: number[] }} bounds
 * @returns {{ buffer: Buffer, maxHalf: number }}
 */
export function quantizeCubes(cubes, bounds) {
  const count = cubes.length / FLOATS_PER_CUBE;
  let maxHalf = 0;
  for (let o = 0; o < cubes.length; o += FLOATS_PER_CUBE) maxHalf = Math.max(maxHalf, cubes[o + 3], cubes[o + 4], cubes[o + 5]);
  const buffer = Buffer.alloc(count * BYTES_PER_CUBE);
  const unit = (v, lo, span) => (span > 0 ? Math.min(UNORM16, Math.max(0, Math.round(((v - lo) / span) * UNORM16))) : 0);
  for (let i = 0; i < count; i++) {
    const o = i * FLOATS_PER_CUBE;
    const b = i * BYTES_PER_CUBE;
    for (let a = 0; a < 3; a++) {
      buffer.writeUInt16LE(unit(cubes[o + a], bounds.min[a], bounds.max[a] - bounds.min[a]), b + a * 2);
      buffer.writeUInt16LE(unit(cubes[o + 3 + a], 0, maxHalf), b + 6 + a * 2);
    }
    for (let q = 0; q < 4; q++) {
      buffer.writeInt8(Math.min(SNORM8, Math.max(-SNORM8, Math.round(cubes[o + 6 + q] * SNORM8))), b + 12 + q);
    }
  }
  return { buffer, maxHalf };
}

/**
 * Reverse of quantizeCubes, the formula the browser uses (Task 4):
 * centre = min + u16 / 65535 × (max − min), half = u16 / 65535 × maxHalf, quaternion = i8 / 127.
 * @param {Uint8Array} bytes
 * @returns {Float32Array} 10 floats per cube
 */
export function dequantizeCubes(bytes, bounds, maxHalf) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes.byteLength / BYTES_PER_CUBE;
  const out = new Float32Array(count * FLOATS_PER_CUBE);
  for (let i = 0; i < count; i++) {
    const o = i * FLOATS_PER_CUBE;
    const b = i * BYTES_PER_CUBE;
    for (let a = 0; a < 3; a++) {
      out[o + a] = bounds.min[a] + (view.getUint16(b + a * 2, true) / UNORM16) * (bounds.max[a] - bounds.min[a]);
      out[o + 3 + a] = (view.getUint16(b + 6 + a * 2, true) / UNORM16) * maxHalf;
    }
    for (let q = 0; q < 4; q++) out[o + 6 + q] = view.getInt8(b + 12 + q) / SNORM8;
  }
  return out;
}
