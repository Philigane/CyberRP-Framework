import type { PeopleQuery, PersonView } from '../../../shared/admin-tools';

const limit = 10;

export interface AdminPeopleDeps {
  /** same permission as adminTools.players */
  allowed(adminId: number): boolean;
  query<T>(sql: string, params: unknown[]): Promise<T[]>;
  online(): { playerId: number; nickname: string; characterId?: number; name?: string; accountId?: number }[];
  orgs(): Promise<{ id: number; name: string; closed: boolean }[]>;
}

/** Looks up characters, online players and organisations by name for the F7 pickers. */
export function createAdminPeople(d: AdminPeopleDeps) {
  async function characters(text: string, online: ReturnType<AdminPeopleDeps['online']>): Promise<PersonView[]> {
    const like = `%${text.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    const rows = await d.query<{ id: number; account_id: number; firstname: string; lastname: string }>(
      `SELECT id, account_id, firstname, lastname FROM characters WHERE deleted_at IS NULL AND CONCAT(firstname, ' ', lastname) LIKE ? ESCAPE '\\\\' LIMIT ${limit}`,
      [like],
    );
    const playing = new Set(online.flatMap((p) => (p.characterId === undefined ? [] : [p.characterId])));
    return rows.map((r) => ({
      kind: 'character', id: Number(r.id), name: `${r.firstname} ${r.lastname}`,
      online: playing.has(Number(r.id)), accountId: Number(r.account_id),
    }));
  }

  function players(needle: string, online: ReturnType<AdminPeopleDeps['online']>): PersonView[] {
    return online
      .filter((p) => p.nickname.toLowerCase().includes(needle) || (p.name ?? '').toLowerCase().includes(needle))
      .slice(0, limit)
      .map((p) => ({
        kind: 'player', id: p.playerId, name: p.name ?? p.nickname, online: true,
        ...(p.accountId === undefined ? {} : { accountId: p.accountId }),
      }));
  }

  async function organizations(needle: string): Promise<PersonView[]> {
    return (await d.orgs())
      .filter((o) => !o.closed && o.name.toLowerCase().includes(needle))
      .slice(0, limit)
      .map((o) => ({ kind: 'organization', id: o.id, name: o.name }));
  }

  return {
    async find(adminId: number, q: PeopleQuery): Promise<PersonView[] | null> {
      if (!d.allowed(adminId)) return null;
      const text = q.query.trim();
      if (!text) return [];
      const needle = text.toLowerCase();
      const online = d.online();
      const found: PersonView[] = [];
      for (const kind of q.kinds) {
        if (kind === 'character') found.push(...(await characters(text, online)));
        else if (kind === 'player') found.push(...players(needle, online));
        else found.push(...(await organizations(needle)));
      }
      return found;
    },
  };
}

export type AdminPeople = ReturnType<typeof createAdminPeople>;
