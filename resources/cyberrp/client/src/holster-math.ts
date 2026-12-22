import type { HolsterTransform } from './holster-placement';

type Vector = readonly [number, number, number];
type Quaternion = readonly [number, number, number, number];

export function multiply([x, y, z, w]: Quaternion, [i, j, k, r]: Quaternion): Quaternion {
  return [
    w*i + x*r + y*k - z*j,
    w*j - x*k + y*r + z*i,
    w*k + x*j - y*i + z*r,
    w*r - x*i - y*j - z*k,
  ];
}

export function inverse([x, y, z, w]: Quaternion): Quaternion {
  const norm = x*x + y*y + z*z + w*w;
  return [-x/norm, -y/norm, -z/norm, w/norm];
}

export function rotate(q: Quaternion, v: Vector): Vector {
  const [x, y, z] = multiply(multiply(q, [...v, 0]), inverse(q));
  return [x, y, z];
}

export function compose([x, y, z, ...q]: HolsterTransform, [a, b, c, ...r]: HolsterTransform): HolsterTransform {
  const [dx, dy, dz] = rotate(q, [a, b, c]);
  return [x + dx, y + dy, z + dz, ...multiply(q, r)];
}

export function slotLocal(
  [x, y, z, ...q]: HolsterTransform,
  [a, b, c, ...r]: HolsterTransform,
  offset: HolsterTransform,
): HolsterTransform {
  const inv = inverse(q);
  return compose([...rotate(inv, [a - x, b - y, c - z]), ...multiply(inv, r)], offset);
}
