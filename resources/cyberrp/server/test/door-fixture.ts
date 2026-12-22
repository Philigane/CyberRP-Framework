import type { Door } from '../../shared/doors';
import { createDoorService } from '../src/doors/service';

export const hash = '18446744073709551615';
export const input = {
  hash,
  label: 'Clouds',
  owner: { kind: 'character' as const, id: 7 },
  minRank: 0,
  position: { x: 2, y: 0, z: 0 },
  by: 7,
};
export function fixture() {
  const rows = new Map<string, Door>();
  const position = { x: 0, y: 0, z: 0, dimension: 0 };
  const members: import('../src/vehicles/rules').MemberInfo[] = [];
  const player = (id: number) => ({ characterId: id, position, members });
  const service = createDoorService({
    range: 2.5,
    player,
    repo: {
      load: async () => [...rows.values()],
      save: async (d) => {
        rows.set(d.hash, d);
      },
      remove: async (h) => {
        rows.delete(h);
      },
    },
  });
  return { service, rows, position, player };
}
