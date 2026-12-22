import { doorHash, type Door, type DoorState, type DoorView } from '../../../shared/doors';
import type { MemberInfo } from '../vehicles/rules';
import type { DoorRepo } from './repo';
import { canUse } from './rules';

type Player = {
  characterId: number;
  members: MemberInfo[];
  position: Door['position'] & { dimension: number };
};
type Change = { hash: string; state: DoorState; by: number | null };
type Assignment = Omit<Door, 'state'> & { by: number | null };
type Result = { ok: true; state: DoorState } | { ok: false; reason: 'far' | 'unknown' | 'denied' };

export function createDoorService(deps: {
  repo: DoorRepo;
  range: number;
  player(id: number): Player | undefined;
}) {
  const doors = new Map<string, Door>();
  const listeners = new Set<(event?: Change) => void>();
  const notify = (event?: Change) => listeners.forEach((fn) => { fn(event); });
  // Order reads and writes across simultaneous admin, SDK and player requests.
  let pending = Promise.resolve();
  function write<T>(fn: () => Promise<T>) {
    const result = pending.then(fn);
    pending = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  async function change(hash: string, state: DoorState, by: number | null) {
    const current = doors.get(hash);
    if (!current || (state !== 'open' && state !== 'closed')) return false;
    if (current.state === state) return true;
    const next = { ...current, state };
    await deps.repo.save(next);
    doors.set(hash, next);
    notify({ hash, state, by });
    return true;
  }
  return {
    drain: () => pending,
    async load() {
      const rows = await deps.repo.load();
      doors.clear();
      for (const d of rows) doors.set(doorHash.parse(d.hash), d);
    },
    list: () => [...doors.values()],
    get: (hash: string) => doors.get(hash),
    onChange(fn: (event?: Change) => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    assign: ({ by, ...data }: Assignment) =>
      write(async () => {
        const door: Door = { ...data, hash: doorHash.parse(data.hash), state: 'closed' };
        const previous = doors.get(door.hash);
        await deps.repo.save(door, by);
        doors.set(door.hash, door);
        notify(previous?.state === 'open' ? { hash: door.hash, state: door.state, by: null } : undefined);
        return door;
      }),
    unassign: (hash: string) =>
      write(async () => {
        if (!doors.has(hash)) return false;
        await deps.repo.remove(hash);
        doors.delete(hash);
        notify();
        return true;
      }),
    setState: (hash: string, state: DoorState, by: number | null) => write(() => change(hash, state, by)),
    toggle: (id: number, hash: string) =>
      write<Result>(async () => {
        const d = doors.get(hash);
        if (!d) return { ok: false, reason: 'unknown' };
        const p = deps.player(id);
        if (!p || p.position.dimension !== 0 || !canUse(d, p.characterId, p.members))
          return { ok: false, reason: 'denied' };
        const { x, y, z } = p.position;
        if (!(Math.hypot(x - d.position.x, y - d.position.y, z - d.position.z) <= deps.range + 1))
          return { ok: false, reason: 'far' };
        const state = d.state === 'closed' ? 'open' : 'closed';
        await change(hash, state, p.characterId);
        return { ok: true, state };
      }),
    viewFor(id: number): DoorView[] {
      const p = deps.player(id);
      return [...doors.values()].map((d) => ({
        hash: d.hash,
        state: d.state,
        position: d.position,
        allowed: !!p && canUse(d, p.characterId, p.members),
      }));
    },
  };
}
export type DoorService = ReturnType<typeof createDoorService>;
