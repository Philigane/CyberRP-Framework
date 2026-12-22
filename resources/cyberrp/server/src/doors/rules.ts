import type { Door } from '../../../shared/doors';
import { eligible, type MemberInfo } from '../vehicles/rules';

export function canUse(door: Door, characterId: number, members: MemberInfo[]): boolean {
  return door.owner.kind === 'character'
    ? door.owner.id === characterId
    : members.some((m) => eligible(m, door) && (m.kind === 'faction' || m.onDuty));
}
