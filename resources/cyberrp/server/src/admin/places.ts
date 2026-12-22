import type { RPPlayer, Vector3 } from '@cyberrp/sdk/types';
import {
  placeNameMaxLength,
  type AdminPlace,
  type AdminRefusal,
  type PlacesAction,
  type PlacesResult,
} from '../../../shared/admin-tools';
import type { Db } from '../db/db';
import { isPlayablePosition } from '../mp-position';

export interface PlacesRepo {
  list(): Promise<AdminPlace[]>;
  find(id: number): Promise<Vector3 | undefined>;
  insert(name: string, position: Vector3, author: string, accountId: number): Promise<number>;
  remove(id: number): Promise<boolean>;
}

type Row = Record<string, unknown>;
const position = (r: Row): Vector3 => ({ x: Number(r.x), y: Number(r.y), z: Number(r.z) });

export function placesRepo(db: Db): PlacesRepo {
  return {
    async list() {
      const rows = await db.query<Row>('SELECT id, name, x, y, z, author FROM admin_places ORDER BY name, id');
      return rows.map((r) => ({ id: Number(r.id), name: String(r.name), position: position(r), author: String(r.author) }));
    },
    async find(id) {
      const [row] = await db.query<Row>('SELECT x, y, z FROM admin_places WHERE id = ?', [id]);
      return row && position(row);
    },
    async insert(name, p, author, accountId) {
      const res = await db.execute(
        'INSERT INTO admin_places (name, x, y, z, author, created_by) VALUES (?, ?, ?, ?, ?, ?)',
        [name, p.x, p.y, p.z, author, accountId],
      );
      return res.insertId;
    },
    async remove(id) {
      return (await db.execute('DELETE FROM admin_places WHERE id = ?', [id])).affectedRows > 0;
    },
  };
}

export interface AdminPlacesDeps {
  /** permission `teleport` */
  allowed(adminId: number): RPPlayer | undefined;
  position(player: RPPlayer): Promise<Vector3 | undefined>;
  repo: PlacesRepo;
  log(message: string): void;
}

/** Named places shared by every admin: saved at the admin's own position. */
export function createAdminPlaces(d: AdminPlacesDeps) {
  const refuse = (reason: AdminRefusal): PlacesResult => ({ ok: false, reason });
  const listed = async (): Promise<PlacesResult> => ({ ok: true, places: await d.repo.list() });

  return {
    async places(adminId: number, a: PlacesAction): Promise<PlacesResult> {
      const actor = d.allowed(adminId);
      if (!actor) return refuse('forbidden');
      switch (a.action) {
        case 'list':
          return listed();
        case 'save': {
          const name = a.name.trim();
          if (!name || name.length > placeNameMaxLength) return refuse('invalid');
          const here = await d.position(actor).catch(() => undefined);
          if (!here || !isPlayablePosition(here)) return refuse('gameFailed');
          if (d.allowed(adminId) !== actor) return refuse('forbidden');
          const id = await d.repo.insert(name, { x: here.x, y: here.y, z: here.z }, actor.name, actor.accountId);
          d.log(`CyberRP: lieu admin ${id} « ${name} » enregistré par ${actor.name}`);
          return listed();
        }
        case 'remove':
          if (!(await d.repo.remove(a.id))) return refuse('notFound');
          d.log(`CyberRP: lieu admin ${a.id} supprimé par ${actor.name}`);
          return listed();
      }
    },
    /** Position of a saved place, undefined once removed. */
    find: (id: number) => d.repo.find(id),
  };
}

export type AdminPlaces = ReturnType<typeof createAdminPlaces>;
