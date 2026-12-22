import type { HolsterTransform } from './holster-placement';

export type Vector = readonly [number, number, number];
export type Quaternion = readonly [number, number, number, number];

export function normalize(q: Quaternion): Quaternion {
  const length = Math.hypot(...q);
  if (!Number.isFinite(length) || length === 0) throw new Error('invalid quaternion');
  return [q[0] / length, q[1] / length, q[2] / length, q[3] / length];
}

/** Hamilton product, with unit rotations as inputs and output. */
export function multiply(a: Quaternion, b: Quaternion): Quaternion {
  const [x, y, z, w] = normalize(a);
  const [i, j, k, r] = normalize(b);
  return normalize([w*i + x*r + y*k - z*j, w*j - x*k + y*r + z*i,
    w*k + x*j - y*i + z*r, w*r - x*i - y*j - z*k]);
}

/** Conjugate of a normalized quaternion is its rotation inverse. */
export function conjugate(q: Quaternion): Quaternion {
  const [i, j, k, r] = normalize(q);
  return [-i, -j, -k, r];
}
export const inverseQuaternion = conjugate;

export function rotate(q: Quaternion, v: Vector): Vector {
  const [i, j, k, r] = normalize(q);
  const [x, y, z] = v;
  const tx = 2 * (j*z - k*y), ty = 2 * (k*x - i*z), tz = 2 * (i*y - j*x);
  return [x + r*tx + j*tz - k*ty, y + r*ty + k*tx - i*tz, z + r*tz + i*ty - j*tx];
}
const orientation = (t: HolsterTransform): Quaternion => [t[3], t[4], t[5], t[6]];

/** Full precision internally, so large world coordinates cancel before rounding. */
export function compose(a: HolsterTransform, b: HolsterTransform): HolsterTransform {
  const p = rotate(orientation(a), [b[0], b[1], b[2]]);
  return [a[0] + p[0], a[1] + p[1], a[2] + p[2], ...multiply(orientation(a), orientation(b))];
}
export function inverse(t: HolsterTransform): HolsterTransform {
  const q = conjugate(orientation(t));
  return [...rotate(q, [-t[0], -t[1], -t[2]]), ...q];
}
export function rebase(chestSlotWorld: HolsterTransform, targetSlotWorld: HolsterTransform, chestLocal: HolsterTransform): HolsterTransform {
  return compose(compose(inverse(targetSlotWorld), chestSlotWorld), chestLocal)
    .map(value => Number(value.toFixed(4))) as unknown as HolsterTransform;
}

/** Rotation about a local axis, in degrees. */
export function axisQuaternion(axis: 'x' | 'y' | 'z', degrees: number): Quaternion {
  if (!Number.isFinite(degrees)) throw new Error('invalid angle');
  const half = (degrees % 360) * Math.PI / 360;
  const s = Math.sin(half), c = Math.cos(half);
  return [axis === 'x' ? s : 0, axis === 'y' ? s : 0, axis === 'z' ? s : 0, c];
}

/** Post-multiply local X, then Y, then Z rotations onto the current orientation. */
export function rotateLocal(q: Quaternion, degrees: Vector): Quaternion {
  return multiply(multiply(multiply(q, axisQuaternion('x', degrees[0])),
    axisQuaternion('y', degrees[1])), axisQuaternion('z', degrees[2]));
}
