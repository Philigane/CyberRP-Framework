import { DEFAULT_REACH } from '../../../shared/interaction-settings';
import type { Place, Vec3 } from '../../../shared/interactions';
export type { Place, Vec3 } from '../../../shared/interactions';

export type Ray = (from: Vec3, to: Vec3) => { hit: true; point: Vec3; normal: Vec3 } | { hit: false };
const PROBE_DISTANCES = [0.65, 1, DEFAULT_REACH];
const SEAT_MIN = 0.4, SEAT_MAX = 0.6;
const RAIL_MIN = 0.9, RAIL_MAX = 1.2;
const TOP_NORMAL_Z = 0.94, FACE_NORMAL_Z = 0.5;
const EDGE_STEP = 0.05, EDGE_LIMIT = 0.5, RAIL_MAX_DEPTH = 0.42;
const normalizeYaw = (yaw: number) => (yaw % 360 + 360) % 360;

export function findPlace(ray: Ray, feet: Vec3, yaw: number, reach = DEFAULT_REACH): Place | null {
  if (![feet.x, feet.y, feet.z, yaw].every(Number.isFinite)) return null;
  const radians = yaw * Math.PI / 180;
  const forward = { x: -Math.sin(radians), y: Math.cos(radians) };
  const distances = reach === DEFAULT_REACH ? PROBE_DISTANCES : [...PROBE_DISTANCES.filter(d => d < reach), reach];
  for (const distance of distances) {
    const x = feet.x + forward.x * distance, y = feet.y + forward.y * distance;
    const top = ray({ x, y, z: feet.z + 1.6 }, { x, y, z: feet.z + 0.2 });
    if (!top.hit || top.normal.z < TOP_NORMAL_Z) continue;
    const h = top.point, height = h.z - feet.z;
    const rail = height >= RAIL_MIN && height <= RAIL_MAX;
    if (!rail && (height < SEAT_MIN || height > SEAT_MAX)) continue;
    const face = ray(
      { x: h.x - forward.x * 0.6, y: h.y - forward.y * 0.6, z: h.z - 0.08 },
      { x: h.x + forward.x * 0.1, y: h.y + forward.y * 0.1, z: h.z - 0.08 });
    if (!face.hit || Math.abs(face.normal.z) > FACE_NORMAL_Z) continue;
    const length = Math.hypot(face.normal.x, face.normal.y);
    if (length < 0.1) continue;
    const normal = { x: face.normal.x / length, y: face.normal.y / length };
    let center = h, thick = false;
    if (rail) {
      const edges = [-1, 1].map(sign => {
        for (let step = 1; step <= EDGE_LIMIT / EDGE_STEP; step++) {
          const offset = step * EDGE_STEP;
          const px = h.x + normal.x * offset * sign, py = h.y + normal.y * offset * sign;
          const probe = ray({ x: px, y: py, z: h.z + 0.15 }, { x: px, y: py, z: h.z - 0.15 });
          if (!probe.hit || Math.abs(probe.point.z - h.z) > 0.08) return offset;
        }
        return 0;
      });
      const [front, back] = edges as [number, number];
      if (!front || !back || front + back > RAIL_MAX_DEPTH) continue;
      const shift = (back - front) / 2;
      center = { x: h.x + normal.x * shift, y: h.y + normal.y * shift, z: h.z };
      thick = front + back > 0.2;
    }
    const offset = rail ? (thick ? 0.625 : 0.65) : 0.25;
    return {
      kind: rail ? 'rail' : 'bench', x: center.x + normal.x * offset, y: center.y + normal.y * offset,
      z: center.z - (rail ? 1.1 : 0.45),
      // The support component contributes a half turn to the actor orientation.
      yaw: normalizeYaw(Math.atan2(-normal.x, normal.y) * 180 / Math.PI + (rail ? 180 : 0)),
    };
  }
  const wallDistance = Math.min(0.8, reach);
  const from = { ...feet, z: feet.z + 1.3 };
  const wall = ray(from, { x: from.x + forward.x * wallDistance, y: from.y + forward.y * wallDistance, z: from.z });
  if (!wall.hit || Math.abs(wall.normal.z) > 0.2 || Math.hypot(wall.point.x - feet.x, wall.point.y - feet.y) >= wallDistance) return null;
  // A wall continues above the actor's shoulders; a planter does not.
  const upper = ray({ ...from, z: feet.z + 1.8 },
    { x: from.x + forward.x * wallDistance, y: from.y + forward.y * wallDistance, z: feet.z + 1.8 });
  if (!upper.hit || Math.abs(upper.normal.z) > 0.2 ||
    Math.hypot(upper.point.x - wall.point.x, upper.point.y - wall.point.y) > 0.1) return null;
  const length = Math.hypot(wall.normal.x, wall.normal.y);
  if (length < 0.1) return null;
  const normal = { x: wall.normal.x / length, y: wall.normal.y / length };
  return { kind: 'wall', x: wall.point.x + normal.x * 0.25, y: wall.point.y + normal.y * 0.25,
    z: feet.z, yaw: normalizeYaw(Math.atan2(-normal.x, normal.y) * 180 / Math.PI + 90) };
}
