import type { Door } from '../../../shared/doors';
import type { Db } from '../db/db';

export interface DoorRepo {
  load(): Promise<Door[]>;
  save(door: Door, creator?: number | null): Promise<void>;
  remove(hash: string): Promise<void>;
}

export function doorRepo(db: Db): DoorRepo {
  return {
    async load() {
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM doors ORDER BY hash');
      return rows.map((r) => ({
        hash: String(r.hash),
        label: String(r.label),
        state: r.state as Door['state'],
        owner: { kind: r.owner_kind as Door['owner']['kind'], id: Number(r.owner_id) },
        minRank: Number(r.min_rank),
        position: { x: Number(r.x), y: Number(r.y), z: Number(r.z) },
      }));
    },
    async save(d, creator) {
      if (creator === undefined) {
        await db.execute('UPDATE doors SET state = ? WHERE hash = ?', [d.state, d.hash]);
        return;
      }
      await db.execute(
        `INSERT INTO doors (hash,label,owner_kind,owner_id,min_rank,state,x,y,z,created_by)
        VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE label=VALUES(label), owner_kind=VALUES(owner_kind),
        owner_id=VALUES(owner_id), min_rank=VALUES(min_rank), state=VALUES(state), x=VALUES(x), y=VALUES(y),
        z=VALUES(z), created_by=VALUES(created_by), created_at=CURRENT_TIMESTAMP`,
        [
          d.hash,
          d.label,
          d.owner.kind,
          d.owner.id,
          d.minRank,
          d.state,
          d.position.x,
          d.position.y,
          d.position.z,
          creator,
        ],
      );
    },
    async remove(hash) {
      await db.execute('DELETE FROM doors WHERE hash = ?', [hash]);
    },
  };
}
