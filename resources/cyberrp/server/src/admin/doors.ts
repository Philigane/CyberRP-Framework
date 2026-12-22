import type { Door } from '../../../shared/doors';
import type { AdminDoorAction, AdminDoorResult } from '../doors/schema';
import type { DoorService } from '../doors/service';

type Position = Door['position'];
const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function createAdminDoors(d: {
  service: DoorService;
  caller(
    id: number,
  ): { accountId: number; characterId: number; position: Position & { dimension: number } } | undefined;
  names(ids: number[]): Promise<Map<number, string>>;
  org(id: number): { name: string; closed: boolean } | undefined;
  log(line: string): void;
}) {
  const aimed = new Map<number, { hash: string; position: Position; characterId: number }>();
  async function execute(id: number, a: AdminDoorAction): Promise<AdminDoorResult> {
    const caller = d.caller(id);
    const refuse = (reason: NonNullable<AdminDoorResult['reason']>): AdminDoorResult => ({ ok: false, reason });
    const hash = 'hash' in a ? a.hash : a.action === 'doors.aimed' ? a.target?.hash : undefined;
    d.log(
      `CyberRP: admin ${caller?.accountId ?? 'denied'} player=${id} ${a.action} ${hash ?? ''}` +
        (a.action === 'doors.assign' ? ` ${a.ownerKind}=${a.ownerId} rank=${a.minRank}` : '') +
        (a.action === 'doors.setState' ? ' ' + a.state : ''),
    );
    if (!caller || caller.position.dimension !== 0) return refuse('notAllowed');
    const { position, characterId } = caller;
    switch (a.action) {
      case 'doors.aimed': {
        aimed.delete(id);
        const target = a.target;
        if (!target) return { ok: true, target: null, self: characterId };
        if (distance(position, target.position) > 10) return refuse('far');
        aimed.set(id, { ...target, characterId });
        return { ok: true, target, assigned: d.service.get(target.hash) ?? null, self: characterId };
      }
      case 'doors.assign': {
        const target = aimed.get(id);
        if (!target || target.hash !== a.hash || target.characterId !== characterId) return refuse('noTarget');
        if (distance(position, target.position) > 10) return refuse('far');
        if (a.ownerKind === 'organization') {
          const org = d.org(a.ownerId);
          if (!org || org.closed) return refuse('orgNotFound');
        } else if (!(await d.names([a.ownerId])).has(a.ownerId)) return refuse('characterNotFound');
        const assigned = await d.service.assign({
          hash: a.hash,
          label: a.label,
          position: target.position,
          owner: { kind: a.ownerKind, id: a.ownerId },
          minRank: a.ownerKind === 'organization' ? a.minRank : 0,
          by: characterId,
        });
        return { ok: true, assigned };
      }
      case 'doors.near': {
        const list = d.service
          .list()
          .map((door) => ({ ...door, distance: distance(position, door.position) }))
          .filter((row) => row.distance <= a.radius)
          .sort((a, b) => a.distance - b.distance);
        const names = await d.names([
          ...new Set(list.filter((r) => r.owner.kind === 'character').map((r) => r.owner.id)),
        ]);
        return {
          ok: true,
          rows: list.map((row) => ({
            ...row,
            ownerName:
              (row.owner.kind === 'character' ? names.get(row.owner.id) : d.org(row.owner.id)?.name) ??
              '#' + row.owner.id,
          })),
        };
      }
      case 'doors.unassign':
      case 'doors.setState': {
        const current = d.service.get(a.hash);
        if (!current) return refuse('notAssigned');
        if (distance(position, current.position) > 200) return refuse('far');
        return {
          ok:
            a.action === 'doors.unassign'
              ? await d.service.unassign(a.hash)
              : await d.service.setState(a.hash, a.state, null),
        };
      }
    }
  }
  return { execute, forget: (id: number) => aimed.delete(id) };
}
