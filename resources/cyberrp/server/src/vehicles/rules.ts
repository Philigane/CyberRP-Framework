import type { Chip, Garage, OwnedVehicle, Pose } from '../../../shared/vehicles';

export type MemberInfo = { orgId: number; rank: number; onDuty: boolean; kind: 'company' | 'free' | 'faction' };

export function eligible(member: MemberInfo | undefined, v: Pick<OwnedVehicle, 'owner' | 'minRank'>): member is MemberInfo {
  return v.owner.kind === 'organization' && !!member && member.kind !== 'free'
    && member.orgId === v.owner.id && member.rank >= v.minRank;
}

export function chipValid(chip: Chip | undefined, v: OwnedVehicle, issuedToMember: MemberInfo | undefined): boolean {
  if (!chip || chip.vehicleId !== v.id || chip.revokedAt !== null || chip.lockVersion !== v.lockVersion) return false;
  return v.owner.kind !== 'organization' || (chip.issuedTo !== null && eligible(issuedToMember, v));
}

export function hasAccess(input: {
  v: OwnedVehicle; carriedChips: (Chip | undefined)[]; members: MemberInfo[];
  issuedToMembers: Map<number, MemberInfo | undefined>; grantUntil?: number; now: number;
}, what: 'lock' | 'drive' | 'trunk' | 'garage'): boolean {
  const { v, carriedChips, members, issuedToMembers, grantUntil, now } = input;
  if (what === 'drive' && grantUntil !== undefined && grantUntil > now) return true;
  if (carriedChips.some(chip => chipValid(chip, v,
    chip?.issuedTo != null ? issuedToMembers.get(chip.issuedTo) : undefined))) return true;
  return members.some(member => eligible(member, v) && (member.kind === 'faction' || member.onDuty));
}

export function canUseGarage(g: Garage, characterId: number, members: MemberInfo[]): boolean {
  if (g.kind === 'public') return true;
  const owner = g.owner;
  if (!owner) return false;
  return owner.kind === 'character' ? owner.id === characterId
    : members.some(member => member.orgId === owner.id && member.kind !== 'free');
}

export function canStoreIn(g: Garage, v: OwnedVehicle, occupied: number): 'ok' | 'notOwner' | 'full' {
  if (g.kind === 'public') return 'ok';
  if (!g.owner || g.owner.kind !== v.owner.kind || g.owner.id !== v.owner.id) return 'notOwner';
  return occupied >= g.capacity ? 'full' : 'ok';
}

export function trunkCapacity(category: string | undefined, cfg: Record<string, number>): number {
  return (category !== undefined && Object.hasOwn(cfg, category) ? cfg[category] : undefined) ?? cfg.default ?? 30;
}

export function plausibleMove(from: Pose, to: Pose, elapsedMs: number, maxSpeed = 120): boolean {
  if (from.dimension !== to.dimension || elapsedMs < 0 || maxSpeed < 0
    || ![from.x, from.y, from.z, to.x, to.y, to.z, elapsedMs, maxSpeed].every(Number.isFinite)) return false;
  return Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) <= maxSpeed * elapsedMs / 1000;
}
