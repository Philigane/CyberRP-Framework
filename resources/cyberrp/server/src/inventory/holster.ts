export const HOLSTER_SLOTS = ['back', 'hipLeft', 'hipRight', 'backLeftTilted', 'backRightTilted', 'backLeftStraight', 'backRightStraight', 'lowerBack'] as const;
export type HolsterSlot = typeof HOLSTER_SLOTS[number];
export type HolsterFamily = 'blade' | 'pistol' | 'rifle';
export const HOLSTER_CHOICES: Record<HolsterFamily, HolsterSlot[]> = {
  pistol: ['hipRight', 'hipLeft', 'lowerBack'],
  rifle: ['backLeftTilted', 'backRightTilted', 'backLeftStraight', 'backRightStraight'],
  blade: ['hipRight', 'hipLeft', 'back'],
};

export const HOLSTER_DEFAULT: Record<HolsterFamily, HolsterSlot> = {
  pistol: 'hipRight', blade: 'hipLeft', rifle: 'backLeftTilted',
};

export function effectiveHolster(family: HolsterFamily, choice: HolsterSlot | null): HolsterSlot {
  return choice !== null && HOLSTER_CHOICES[family].includes(choice) ? choice : HOLSTER_DEFAULT[family];
}

export function holsterChoice(metadata: unknown): HolsterSlot | null {
  if (!metadata || typeof metadata !== 'object' || !('holster' in metadata)) return null;
  return HOLSTER_SLOTS.find(slot => slot === metadata.holster) ?? null;
}

export function holsterSpot(slot: HolsterSlot): 'hipLeft' | 'hipRight' | 'bladeBack' | 'leftBack' | 'rightBack' | 'lowerBack' {
  switch (slot) {
    case 'back': return 'bladeBack';
    case 'backLeftTilted':
    case 'backLeftStraight': return 'leftBack';
    case 'backRightTilted':
    case 'backRightStraight': return 'rightBack';
    default: return slot;
  }
}

// Shared protocol vocabulary; game ItemType mapping lives in client placement.
export const HOLSTER_KINDS = ['katana', 'shortBlade', 'machete', 'club', 'twoHandedClub', 'hammer', 'axe', 'chainsword', 'handgun', 'revolver', 'smg', 'assaultRifle', 'shotgun', 'sniper', 'machineGun'] as const;
export type HolsterKind = typeof HOLSTER_KINDS[number];
export const HOLSTER_KIND_FAMILIES: Record<HolsterKind, HolsterFamily> = {
  katana: 'blade',
  shortBlade: 'blade',
  machete: 'blade',
  club: 'blade',
  twoHandedClub: 'blade',
  hammer: 'blade',
  axe: 'blade',
  chainsword: 'blade',
  handgun: 'pistol',
  revolver: 'pistol',
  smg: 'pistol',
  assaultRifle: 'rifle',
  shotgun: 'rifle',
  sniper: 'rifle',
  machineGun: 'rifle',
};
